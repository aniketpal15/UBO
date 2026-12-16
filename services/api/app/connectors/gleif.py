from dataclasses import dataclass
import hashlib
import re

import httpx

from app.core.config import settings

LEI_REGEX = re.compile(r"^[A-Z0-9]{18}[0-9]{2}$")


@dataclass(frozen=True)
class GleifRecord:
    lei: str
    legal_name: str
    jurisdiction: str | None
    registration_status: str
    entity_category: str | None
    direct_parent_lei: str | None = None
    ultimate_parent_lei: str | None = None
    source: str = "GLEIF_API"


def is_valid_lei_format(lei: str | None) -> bool:
    return bool(lei and LEI_REGEX.match(lei.strip().upper()))


def _mock_gleif_record(lei: str | None, legal_name: str | None, jurisdiction_code: str | None) -> GleifRecord:
    seed = (lei or legal_name or "UBO").upper().encode("utf-8")
    digest = hashlib.sha256(seed).hexdigest().upper()
    synthetic_lei = lei.strip().upper() if is_valid_lei_format(lei) else f"549300{digest[:12]}00"
    return GleifRecord(
        lei=synthetic_lei,
        legal_name=(legal_name or f"Entity {synthetic_lei}").strip(),
        jurisdiction=(jurisdiction_code or "GB").upper()[:2],
        registration_status="ISSUED",
        entity_category="GENERAL",
        source="GLEIF_MOCK",
    )


async def lookup_gleif(
    lei: str | None = None,
    legal_name: str | None = None,
    jurisdiction_code: str | None = None,
) -> GleifRecord | None:
    """Resolve LEI metadata via GLEIF v1 REST API with deterministic offline fallback."""
    clean_lei = lei.strip().upper() if lei else None
    if not settings.GLEIF_ALLOW_LIVE:
        return _mock_gleif_record(clean_lei, legal_name, jurisdiction_code)

    base = settings.GLEIF_API_BASE.rstrip("/")
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            if clean_lei and is_valid_lei_format(clean_lei):
                resp = await client.get(f"{base}/lei-records/{clean_lei}")
                if resp.status_code == 200:
                    data = resp.json().get("data", {})
                    attrs = data.get("attributes", {})
                    ent = attrs.get("entity", {})
                    reg = attrs.get("registration", {})
                    return GleifRecord(
                        lei=data.get("id", clean_lei),
                        legal_name=ent.get("legalName", {}).get("name", legal_name or clean_lei),
                        jurisdiction=ent.get("jurisdiction"),
                        registration_status=reg.get("status", "UNKNOWN"),
                        entity_category=ent.get("category"),
                        source="GLEIF_LIVE",
                    )
            elif legal_name:
                resp = await client.get(
                    f"{base}/lei-records",
                    params={"filter[entity.legalName]": legal_name.strip(), "page[size]": 1},
                )
                if resp.status_code == 200:
                    items = resp.json().get("data", [])
                    if items:
                        data = items[0]
                        attrs = data.get("attributes", {})
                        ent = attrs.get("entity", {})
                        reg = attrs.get("registration", {})
                        return GleifRecord(
                            lei=data.get("id", ""),
                            legal_name=ent.get("legalName", {}).get("name", legal_name),
                            jurisdiction=ent.get("jurisdiction"),
                            registration_status=reg.get("status", "UNKNOWN"),
                            entity_category=ent.get("category"),
                            source="GLEIF_LIVE",
                        )
    except httpx.HTTPError:
        pass

    return _mock_gleif_record(clean_lei, legal_name, jurisdiction_code)

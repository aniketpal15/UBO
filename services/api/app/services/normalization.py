import re
import unicodedata
from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from unidecode import unidecode

_LEGAL_SUFFIXES = (
    "limited",
    "ltd",
    "llc",
    "l.l.c",
    "inc",
    "incorporated",
    "corp",
    "corporation",
    "gmbh",
    "ag",
    "sa",
    "s.a",
    "sarl",
    "s.a.r.l",
    "bv",
    "b.v",
    "nv",
    "n.v",
    "plc",
    "lp",
    "llp",
    "co",
    "company",
    "holding",
    "holdings",
    "trust",
    "foundation",
    "stiftung",
    "anstalt",
    "spv",
    "pcc",
    "pte",
)

_SUFFIX_PATTERN = re.compile(
    r"\b(?:" + "|".join(re.escape(s) for s in _LEGAL_SUFFIXES) + r")\b\.?",
    re.IGNORECASE,
)
_PUNCT_WS = re.compile(r"[^a-z0-9\s]+")
_MULTI_WS = re.compile(r"\s+")


def normalize_entity_name(raw_name: str) -> str:
    """Transliterate Unicode scripts to ASCII, lowercase, and strip legal suffixes."""
    nfkd = unicodedata.normalize("NFKD", raw_name or "")
    ascii_text = unidecode(nfkd).lower().replace("'", "").replace("`", "")
    no_suffix = _SUFFIX_PATTERN.sub(" ", ascii_text)
    cleaned = _PUNCT_WS.sub(" ", no_suffix)
    return _MULTI_WS.sub(" ", cleaned).strip()


@dataclass(frozen=True)
class FuzzyEntityMatch:
    entity_id: UUID
    legal_name: str
    normalized_name: str
    jurisdiction_code: str
    lei_code: str | None
    similarity: float


async def find_fuzzy_entity_matches(
    session: AsyncSession,
    raw_name: str,
    threshold: float = 0.35,
    limit: int = 5,
) -> list[FuzzyEntityMatch]:
    """Query PostgreSQL pg_trgm similarity against entities within current RLS tenant."""
    normalized = normalize_entity_name(raw_name)
    if not normalized:
        return []

    stmt = text(
        """
        SELECT
            id,
            legal_name,
            normalized_name,
            jurisdiction_code,
            lei_code,
            GREATEST(
                similarity(normalized_name, :norm_q),
                similarity(legal_name, :raw_q)
            ) AS sim
        FROM entities
        WHERE similarity(normalized_name, :norm_q) >= :threshold
           OR similarity(legal_name, :raw_q) >= :threshold
        ORDER BY sim DESC, updated_at DESC
        LIMIT :lim
        """
    )
    res = await session.execute(
        stmt,
        {
            "norm_q": normalized,
            "raw_q": raw_name.strip(),
            "threshold": threshold,
            "lim": limit,
        },
    )
    rows = res.mappings().all()
    return [
        FuzzyEntityMatch(
            entity_id=row["id"],
            legal_name=row["legal_name"],
            normalized_name=row["normalized_name"],
            jurisdiction_code=row["jurisdiction_code"],
            lei_code=row["lei_code"],
            similarity=round(float(row["sim"]), 4),
        )
        for row in rows
    ]

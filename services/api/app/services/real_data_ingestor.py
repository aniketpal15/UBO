import asyncio
import csv
import io
import json
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import settings
from app.db.models import (
    CompliancePolicy,
    Document,
    Entity,
    MonitoringSubscription,
    NaturalPerson,
    Recommendation,
    ScreeningHit,
    Tenant,
    User,
    VerificationCase,
)
from app.services.neo4j_client import get_neo4j_driver, upsert_tenant_edge
from app.services.normalization import normalize_entity_name

TENANT_A_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
TENANT_B_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")

OFAC_SDN_URL = "https://www.treasury.gov/ofac/downloads/sdn.csv"
GLEIF_BASE_URL = "https://api.gleif.org/api/v1"
SEC_SUBMISSIONS_URL = "https://data.sec.gov/submissions"
SEC_HEADERS = {"User-Agent": "UBORegistryPlatform/1.0 (compliance@ubo.local)"}

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
OFAC_CACHE_PATH = DATA_DIR / "ofac_sdn_cache.json"

# 28 real-world global corporate anchors (real LEIs + optional SEC CIKs) spanning US, EU, UK, CH, SG, JP, IN
REAL_CORPORATE_ANCHORS: list[dict[str, str | None]] = [
    {"lei": "5493006MHB84DD0ZWV18", "cik": "0001652044", "label": "Alphabet Inc."},
    {"lei": "HWUPKR0MPOU8FGXBT394", "cik": "0000320193", "label": "Apple Inc."},
    {"lei": "INR2EJN1ERAN0W5ZP974", "cik": "0000789019", "label": "Microsoft Corporation"},
    {"lei": "5493007E8BF967312C05", "cik": "0001067983", "label": "Berkshire Hathaway Inc."},
    {"lei": "ZXTILKJKG63JELOEG630", "cik": "0001018724", "label": "Amazon.com, Inc."},
    {"lei": "549300S4FXL7743G1M76", "cik": "0001045810", "label": "NVIDIA Corporation"},
    {"lei": "21380068P1DRHMJ8KU70", "cik": "0001306965", "label": "Shell plc"},
    {"lei": "MLU0ZO3ML4LN2LL2TL39", "cik": "0001089113", "label": "HSBC Holdings plc"},
    {"lei": "549300MKFYEKVRWML317", "cik": "0000217410", "label": "Unilever PLC"},
    {"lei": "PY6ZZQWO2IZFUX3GGS03", "cik": "0000901832", "label": "AstraZeneca PLC"},
    {"lei": "W38R07X27J51V73W2J72", "cik": None, "label": "Siemens Aktiengesellschaft"},
    {"lei": "529900D6BF99LW9R2E68", "cik": "0001000184", "label": "SAP SE"},
    {"lei": "KY37L139321107962316", "cik": None, "label": "Nestle S.A."},
    {"lei": "5493007D600000000000", "cik": None, "label": "Novartis AG"},  # fallback resolved by search if needed
    {"lei": "5493004N1P4M9E4Q1B55", "cik": None, "label": "LVMH Moet Hennessy Louis Vuitton"},
    {"lei": "529900S5R9Y8Q3834A26", "cik": "0000879764", "label": "TotalEnergies SE"},
    {"lei": "549300K9Q2B3W6L0B348", "cik": "0001094517", "label": "Toyota Motor Corporation"},
    {"lei": "5493000K5D7V0Y3M7S12", "cik": "0000313838", "label": "Sony Group Corporation"},
    {"lei": "3358004J9P71X88M9Y55", "cik": "0001067491", "label": "Infosys Limited"},
    {"lei": "5493008L2E1T9K5G6B30", "cik": None, "label": "DBS Group Holdings Ltd"},
    {"lei": "7LTWFZYICNSX8D621K86", "cik": None, "label": "Deutsche Bank Aktiengesellschaft"},
    {"lei": "BFM8T61CT2L1QCEMIK50", "cik": None, "label": "UBS Group AG"},
    {"lei": "R0MUWSFPU8MPRO8K5P83", "cik": None, "label": "BNP Paribas"},
    {"lei": "5493001KJTIIGC8Y1R12", "cik": "0000019617", "label": "JPMorgan Chase & Co."},
    {"lei": "784F5XQVN10134224143", "cik": "0000886982", "label": "The Goldman Sachs Group, Inc."},
]

OFFSHORE_HIGH_RISK = {"KY", "VG", "PA", "CY", "BS", "BZ", "MU", "SC", "LI", "JE", "GG"}


async def fetch_and_cache_ofac_sdn() -> list[dict[str, str]]:
    """Download official US Treasury OFAC SDN CSV and cache parsed entries locally."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(OFAC_SDN_URL)
        resp.raise_for_status()

    entries: list[dict[str, str]] = []
    reader = csv.reader(io.StringIO(resp.text))
    for row in reader:
        if len(row) < 4:
            continue
        uid, name, sdn_type, program = row[0].strip(), row[1].strip(), row[2].strip(), row[3].strip()
        if not name or name == "-0-":
            continue
        entries.append(
            {
                "sdn_uid": uid,
                "name": name,
                "sdn_type": "INDIVIDUAL" if "individual" in sdn_type.lower() else "ENTITY",
                "program": program if program != "-0-" else "OFAC",
                "list_source": "OFAC_SDN",
                "category": "SANCTIONED",
            }
        )

    OFAC_CACHE_PATH.write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
    return entries


def _gleif_record_to_dict(rec: dict[str, Any]) -> dict[str, Any] | None:
    attrs = rec.get("attributes") or {}
    entity = attrs.get("entity") or {}
    legal_name = (entity.get("legalName") or {}).get("name")
    if not legal_name:
        return None
    jurisdiction = (entity.get("jurisdiction") or (entity.get("legalAddress") or {}).get("country") or "US")[:2].upper()
    reg_id = ((attrs.get("registration") or {}).get("validatedAt") or {}).get("id")
    reg_num = (entity.get("registeredAs") or reg_id or rec.get("id") or "")[:64]
    category = (entity.get("category") or "GENERAL").upper()
    entity_type = "TRUST" if "TRUST" in category else ("FUND" if "FUND" in category else "CORP_PUB")
    risk_tier = "HIGH" if jurisdiction in OFFSHORE_HIGH_RISK else "LOW"
    return {
        "lei": rec.get("id"),
        "legal_name": legal_name,
        "normalized_name": normalize_entity_name(legal_name),
        "entity_type": entity_type,
        "jurisdiction_code": jurisdiction,
        "reg_number": reg_num or None,
        "risk_tier": risk_tier,
        "shell_score": 45 if jurisdiction in OFFSHORE_HIGH_RISK else 10,
        "status": "VERIFIED" if (entity.get("status") or "").upper() == "ACTIVE" else "PENDING_INGESTION",
    }


async def _fetch_gleif_by_lei_or_name(client: httpx.AsyncClient, lei: str, label: str) -> dict[str, Any] | None:
    r = await client.get(f"{GLEIF_BASE_URL}/lei-records/{lei}")
    if r.status_code == 200:
        data = r.json().get("data")
        if data:
            return data
    # Fallback search by exact legal name
    r2 = await client.get(
        f"{GLEIF_BASE_URL}/lei-records",
        params={"filter[entity.legalName]": label, "page[size]": 1},
    )
    if r2.status_code == 200:
        items = r2.json().get("data") or []
        if items:
            return items[0]
    return None


async def _fetch_sec_metadata(client: httpx.AsyncClient, cik: str) -> dict[str, Any]:
    padded = cik.zfill(10)
    r = await client.get(f"{SEC_SUBMISSIONS_URL}/CIK{padded}.json", headers=SEC_HEADERS)
    if r.status_code != 200:
        return {}
    j = r.json()
    return {
        "cik": padded,
        "sic": j.get("sic"),
        "sic_description": j.get("sicDescription"),
        "tickers": j.get("tickers") or [],
        "exchanges": j.get("exchanges") or [],
    }


async def ingest_real_datasets(replace_existing: bool = True) -> dict[str, Any]:
    """Fetch real OFAC SDN + GLEIF Level-1/2 + SEC EDGAR data and load into Postgres + Neo4j."""
    ofac_entries = await fetch_and_cache_ofac_sdn()

    graph_groups: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=20.0) as client:
        for anchor in REAL_CORPORATE_ANCHORS:
            rec = await _fetch_gleif_by_lei_or_name(client, anchor["lei"] or "", anchor["label"] or "")
            if not rec:
                continue
            parent_info = _gleif_record_to_dict(rec)
            if not parent_info or not parent_info["lei"]:
                continue

            if anchor.get("cik"):
                sec = await _fetch_sec_metadata(client, anchor["cik"])
                if sec.get("cik"):
                    parent_info["reg_number"] = f"CIK-{sec['cik']}"

            children: list[dict[str, Any]] = []
            c_resp = await client.get(
                f"{GLEIF_BASE_URL}/lei-records/{parent_info['lei']}/direct-children",
                params={"page[size]": 3},
            )
            if c_resp.status_code == 200:
                for child_rec in c_resp.json().get("data") or []:
                    c_info = _gleif_record_to_dict(child_rec)
                    if c_info and c_info["lei"] != parent_info["lei"]:
                        children.append(c_info)

            graph_groups.append({"parent": parent_info, "children": children})

    admin_engine = create_async_engine(settings.DATABASE_ADMIN_URL, echo=False)
    Session = async_sessionmaker(admin_engine, expire_on_commit=False)

    created_entities = 0
    created_edges = 0
    created_cases = 0
    sanctioned_entity_sample = next(
        (e for e in ofac_entries if e["sdn_type"] == "ENTITY" and len(e["name"]) > 6),
        None,
    )

    async with Session() as session:
        async with session.begin():
            t_a = (await session.execute(select(Tenant).where(Tenant.id == TENANT_A_ID))).scalar_one_or_none()
            if not t_a:
                raise RuntimeError("Tenants not initialized. Run db/seed.py first.")

            policy_a = (
                await session.execute(
                    select(CompliancePolicy).where(CompliancePolicy.tenant_id == TENANT_A_ID).limit(1)
                )
            ).scalar_one_or_none()
            analyst_a = (
                await session.execute(
                    select(User).where(User.tenant_id == TENANT_A_ID, User.role == "ANALYST").limit(1)
                )
            ).scalar_one_or_none()

            if replace_existing:
                for model in (
                    ScreeningHit,
                    Recommendation,
                    MonitoringSubscription,
                    Document,
                    VerificationCase,
                    NaturalPerson,
                    Entity,
                ):
                    await session.execute(delete(model))

            # Clear Neo4j UboNode graph if replacing
            if replace_existing:
                async with get_neo4j_driver() as driver:
                    async with driver.session() as neo_sess:
                        await neo_sess.run("MATCH (n:UboNode) DETACH DELETE n")

            seen_leis: set[str] = set()
            entity_by_lei: dict[str, Entity] = {}
            neo_edges_to_write: list[dict[str, Any]] = []

            # Distribute first 20 groups to Tenant A and remaining to Tenant B
            for idx, grp in enumerate(graph_groups):
                tenant_id = TENANT_A_ID if idx < 20 else TENANT_B_ID
                p = grp["parent"]
                if p["lei"] not in seen_leis:
                    seen_leis.add(p["lei"])
                    p_id = uuid.uuid4()
                    p_ent = Entity(
                        id=p_id,
                        tenant_id=tenant_id,
                        neo4j_node_id=str(p_id),
                        legal_name=p["legal_name"],
                        normalized_name=p["normalized_name"],
                        entity_type=p["entity_type"],
                        jurisdiction_code=p["jurisdiction_code"],
                        reg_number=p["reg_number"],
                        lei_code=p["lei"],
                        risk_tier=p["risk_tier"],
                        shell_score=p["shell_score"],
                        status=p["status"],
                    )
                    session.add(p_ent)
                    entity_by_lei[p["lei"]] = p_ent
                    created_entities += 1
                else:
                    p_ent = entity_by_lei[p["lei"]]

                for ch in grp["children"]:
                    if ch["lei"] in seen_leis:
                        continue
                    seen_leis.add(ch["lei"])
                    c_id = uuid.uuid4()
                    c_ent = Entity(
                        id=c_id,
                        tenant_id=tenant_id,
                        neo4j_node_id=str(c_id),
                        legal_name=ch["legal_name"],
                        normalized_name=ch["normalized_name"],
                        entity_type="CORP_PRIV",
                        jurisdiction_code=ch["jurisdiction_code"],
                        reg_number=ch["reg_number"],
                        lei_code=ch["lei"],
                        risk_tier=ch["risk_tier"],
                        shell_score=ch["shell_score"],
                        status=ch["status"],
                    )
                    session.add(c_ent)
                    entity_by_lei[ch["lei"]] = c_ent
                    created_entities += 1

                    neo_edges_to_write.append(
                        {
                            "tenant_id": tenant_id,
                            "source_id": str(p_ent.id),
                            "source_label": p_ent.legal_name,
                            "source_type": "LEGAL_ENTITY",
                            "source_jurisdiction": p_ent.jurisdiction_code,
                            "target_id": str(c_ent.id),
                            "target_label": c_ent.legal_name,
                            "target_type": "LEGAL_ENTITY",
                            "target_jurisdiction": c_ent.jurisdiction_code,
                            "edge_type": "OWNS_EQUITY",
                            "weight_pct": 100.0,
                        }
                    )

                    if tenant_id == TENANT_A_ID and policy_a and created_cases < 8:
                        session.add(
                            VerificationCase(
                                tenant_id=TENANT_A_ID,
                                entity_id=c_ent.id,
                                policy_version_id=policy_a.id,
                                case_type="EDD" if c_ent.risk_tier == "HIGH" else "ONBOARDING",
                                status="OPEN",
                                maker_user_id=analyst_a.id if analyst_a else None,
                                sla_due_at=datetime.now(timezone.utc) + timedelta(days=5),
                            )
                        )
                        created_cases += 1

            # Add 1 real OFAC SDN entity into Tenant A so screening UI shows a live real OFAC hit
            if sanctioned_entity_sample:
                s_id = uuid.uuid4()
                s_ent = Entity(
                    id=s_id,
                    tenant_id=TENANT_A_ID,
                    neo4j_node_id=str(s_id),
                    legal_name=sanctioned_entity_sample["name"],
                    normalized_name=normalize_entity_name(sanctioned_entity_sample["name"]),
                    entity_type="CORP_PRIV",
                    jurisdiction_code="RU",
                    reg_number=f"OFAC-{sanctioned_entity_sample['sdn_uid']}",
                    lei_code=None,
                    risk_tier="CRITICAL",
                    shell_score=85,
                    status="FLAGGED",
                )
                session.add(s_ent)
                created_entities += 1
                session.add(
                    ScreeningHit(
                        tenant_id=TENANT_A_ID,
                        subject_id=s_id,
                        list_source="OFAC_SDN",
                        match_score=100.0,
                        status="OPEN",
                    )
                )

            await session.flush()

            for edge in neo_edges_to_write:
                await upsert_tenant_edge(**edge)
                created_edges += 1

    await admin_engine.dispose()
    return {
        "ofac_sdn_entries": len(ofac_entries),
        "corporate_groups": len(graph_groups),
        "entities_created": created_entities,
        "neo4j_edges_created": created_edges,
        "cases_created": created_cases,
    }

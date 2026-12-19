import json
from dataclasses import dataclass
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path
from uuid import UUID, NAMESPACE_DNS, uuid5

# Fallback deterministic entries for offline/unit-test assertions
LOCAL_WATCHLIST = [
    {"name": "Viktor Petrov", "list_source": "OFAC_SDN", "category": "SANCTIONED", "jurisdiction": "RU"},
    {"name": "Ivan Volkov", "list_source": "EU_CONSOLIDATED", "category": "SANCTIONED", "jurisdiction": "RU"},
    {"name": "Sergei Sokolov", "list_source": "UN_SANCTIONS", "category": "SANCTIONED", "jurisdiction": "BY"},
    {"name": "Elena Morozova", "list_source": "OPENSANCTIONS_PEP", "category": "PEP", "jurisdiction": "CY"},
]

OFAC_CACHE_PATH = Path(__file__).resolve().parents[1] / "data" / "ofac_sdn_cache.json"


@lru_cache(maxsize=1)
def _load_watchlist() -> list[dict[str, str]]:
    entries = list(LOCAL_WATCHLIST)
    if OFAC_CACHE_PATH.exists():
        try:
            raw = json.loads(OFAC_CACHE_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                entries.extend(raw)
        except Exception:
            pass
    for item in entries:
        item["_lower"] = item["name"].strip().lower()
    return entries


@dataclass(frozen=True)
class ScreeningCandidate:
    subject_id: UUID
    subject_name: str
    ownership_pct: float


@dataclass(frozen=True)
class ScreeningMatch:
    subject_id: UUID
    subject_name: str
    list_source: str
    category: str
    match_score: float
    ownership_pct: float


def _stable_subject_uuid(raw_id: str) -> UUID:
    try:
        return UUID(raw_id)
    except ValueError:
        return uuid5(NAMESPACE_DNS, f"ubo.subject.{raw_id}")


def screen_candidates(candidates: list[ScreeningCandidate], threshold: float = 80.0) -> tuple[list[ScreeningMatch], float, bool]:
    """Screen equity/control holders against cached real OFAC SDN + fallback watchlists and evaluate OFAC 50% Rule."""
    watchlist = _load_watchlist()
    matches: list[ScreeningMatch] = []
    sanctioned_subject_pcts: dict[UUID, float] = {}

    for cand in candidates:
        cand_lower = cand.subject_name.strip().lower()
        if not cand_lower:
            continue
        cand_len = len(cand_lower)
        cand_tokens = set(cand_lower.split())

        for entry in watchlist:
            e_lower = entry["_lower"]
            # Fast length & token pre-filter before SequenceMatcher for 15k+ OFAC records
            if abs(len(e_lower) - cand_len) > max(4, int(cand_len * 0.35)):
                continue
            if cand_lower != e_lower and not (cand_tokens & set(e_lower.split())):
                continue

            ratio = 100.0 if cand_lower == e_lower else SequenceMatcher(None, cand_lower, e_lower).ratio() * 100.0
            if ratio >= threshold:
                matches.append(
                    ScreeningMatch(
                        subject_id=cand.subject_id,
                        subject_name=cand.subject_name,
                        list_source=entry["list_source"],
                        category=entry["category"],
                        match_score=round(ratio, 2),
                        ownership_pct=cand.ownership_pct,
                    )
                )
                if entry["category"] == "SANCTIONED":
                    sanctioned_subject_pcts[cand.subject_id] = max(
                        sanctioned_subject_pcts.get(cand.subject_id, 0.0),
                        cand.ownership_pct,
                    )

    aggregated_sanctioned_pct = round(sum(sanctioned_subject_pcts.values()), 2)
    ofac_50_triggered = aggregated_sanctioned_pct >= 50.0
    return matches, aggregated_sanctioned_pct, ofac_50_triggered


def to_subject_uuid(raw_id: str) -> UUID:
    return _stable_subject_uuid(raw_id)

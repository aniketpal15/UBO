from dataclasses import dataclass
from difflib import SequenceMatcher
from uuid import UUID, uuid5, NAMESPACE_DNS

# Deterministic local OFAC SDN / EU / UN / PEP watchlist for offline & integration testing
LOCAL_WATCHLIST = [
    {"name": "Viktor Petrov", "list_source": "OFAC_SDN", "category": "SANCTIONED", "jurisdiction": "RU"},
    {"name": "Ivan Volkov", "list_source": "EU_CONSOLIDATED", "category": "SANCTIONED", "jurisdiction": "RU"},
    {"name": "Sergei Sokolov", "list_source": "UN_SANCTIONS", "category": "SANCTIONED", "jurisdiction": "BY"},
    {"name": "Elena Morozova", "list_source": "OPENSANCTIONS_PEP", "category": "PEP", "jurisdiction": "CY"},
]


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
    """Screen equity/control holders against watchlists and evaluate OFAC 50% Rule."""
    matches: list[ScreeningMatch] = []
    sanctioned_subject_pcts: dict[UUID, float] = {}

    for cand in candidates:
        cand_lower = cand.subject_name.strip().lower()
        for entry in LOCAL_WATCHLIST:
            ratio = SequenceMatcher(None, cand_lower, entry["name"].lower()).ratio() * 100.0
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

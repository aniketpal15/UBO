from dataclasses import dataclass


@dataclass(frozen=True)
class GeneratedRecommendation:
    rec_type: str
    confidence: float
    suggested_action: str
    explainable_factors: list[dict]


def generate_hybrid_recommendations(
    *,
    legal_name: str,
    shell_score: int,
    shell_edd_cutoff: int,
    auto_approve_conf: float,
    has_documents: bool,
    circular_sccs: int,
    fuzzy_match_count: int,
    open_screening_hits: int,
    ofac_50_triggered: bool,
) -> list[GeneratedRecommendation]:
    """Produce explainable R1-R5 hybrid compliance recommendations."""
    recs: list[GeneratedRecommendation] = []

    # R1: Disambiguate Entity (if fuzzy duplicates exist)
    if fuzzy_match_count > 0:
        recs.append(
            GeneratedRecommendation(
                rec_type="R1_DISAMBIGUATE_ENTITY",
                confidence=0.84,
                suggested_action=f"Merge or disambiguate {fuzzy_match_count} fuzzy registry match(es) for '{legal_name}'.",
                explainable_factors=[
                    {"factor": "pg_trgm_fuzzy_matches", "value": fuzzy_match_count, "weight": 0.45},
                    {"factor": "name_normalization_overlap", "value": True, "weight": 0.39},
                ],
            )
        )

    # R2: Break Circular Ownership Loop
    if circular_sccs > 0:
        recs.append(
            GeneratedRecommendation(
                rec_type="R2_BREAK_CIRCULAR_LOOP",
                confidence=0.93,
                suggested_action="Verify cross-holding cap tables and confirm SMO/Control-Prong fallback.",
                explainable_factors=[
                    {"factor": "tarjan_circular_sccs", "value": circular_sccs, "weight": 0.70},
                    {"factor": "s4_loop_anomaly", "value": True, "weight": 0.23},
                ],
            )
        )

    # R3: Request Missing Supporting Document
    if not has_documents:
        recs.append(
            GeneratedRecommendation(
                rec_type="R3_REQUEST_MISSING_DOC",
                confidence=0.88,
                suggested_action="Request certified shareholder register / cap table PDF before final sign-off.",
                explainable_factors=[
                    {"factor": "uploaded_documents", "value": 0, "weight": 0.88},
                ],
            )
        )

    # R4: Escalate to Enhanced Due Diligence (EDD)
    if shell_score >= shell_edd_cutoff or open_screening_hits > 0 or ofac_50_triggered:
        conf = min(0.99, round(0.78 + (0.12 if ofac_50_triggered else 0.0) + (0.08 if open_screening_hits > 0 else 0.0), 2))
        recs.append(
            GeneratedRecommendation(
                rec_type="R4_ESCALATE_EDD",
                confidence=conf,
                suggested_action="Escalate entity to MLRO Enhanced Due Diligence (EDD) queue immediately.",
                explainable_factors=[
                    {"factor": "shell_score", "value": shell_score, "cutoff": shell_edd_cutoff, "weight": 0.45},
                    {"factor": "open_screening_hits", "value": open_screening_hits, "weight": 0.30},
                    {"factor": "ofac_50_rule_triggered", "value": ofac_50_triggered, "weight": 0.24},
                ],
            )
        )

    # R5: Auto-Approve High Confidence (only when completely clean)
    if not recs or (shell_score < 25 and open_screening_hits == 0 and not ofac_50_triggered and has_documents):
        conf = max(auto_approve_conf, 0.92)
        recs.append(
            GeneratedRecommendation(
                rec_type="R5_AUTO_APPROVE_HIGH_CONF",
                confidence=round(conf, 2),
                suggested_action="Eligible for fast-track approval under active policy threshold.",
                explainable_factors=[
                    {"factor": "shell_score", "value": shell_score, "weight": 0.50},
                    {"factor": "clean_screening", "value": True, "weight": 0.42},
                ],
            )
        )

    return recs

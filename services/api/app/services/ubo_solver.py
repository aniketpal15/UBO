from dataclasses import dataclass, field
from typing import Literal

import numpy as np

SECRECY_JURISDICTIONS = {
    "VG", "KY", "BZ", "PA", "SC", "BS", "MH", "WS", "VU",
    "LI", "MC", "JE", "GG", "IM", "AE", "LU", "MT", "CY",
}

CONTROL_EDGE_TYPES = {
    "HOLDS_VOTING",
    "CONTROLS_BOARD",
    "TRUST_SETTLOR",
    "TRUST_TRUSTEE",
    "TRUST_BENEFICIARY",
    "MANAGES_SMO",
}

EQUITY_EDGE_TYPES = {"OWNS_EQUITY", "PARENT_OF"}


@dataclass(frozen=True)
class GraphNodeInput:
    id: str
    label: str
    node_type: Literal["NATURAL_PERSON", "LEGAL_ENTITY"] = "LEGAL_ENTITY"
    jurisdiction_code: str | None = None
    entity_type: str | None = None
    is_pep: bool = False
    is_sanctioned: bool = False


@dataclass(frozen=True)
class GraphEdgeInput:
    source_id: str
    target_id: str
    edge_type: str = "OWNS_EQUITY"
    weight_pct: float = 0.0


@dataclass(frozen=True)
class ResolvedUBO:
    node_id: str
    label: str
    effective_ownership_pct: float
    effective_voting_pct: float
    qualifies_as_ubo: bool
    determination_basis: Literal["EQUITY_THRESHOLD", "CONTROL_PRONG", "TRUST_ROLE", "SMO_FALLBACK"]


@dataclass(frozen=True)
class UboSolverResult:
    target_entity_id: str
    ubos: list[ResolvedUBO] = field(default_factory=list)
    circular_sccs_detected: int = 0
    singular_loop_detected: bool = False
    smo_fallback_used: bool = False
    max_depth: int = 0


@dataclass(frozen=True)
class HeuristicFlag:
    code: str
    title: str
    weight: int
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    evidence: str


@dataclass(frozen=True)
class ShellHeuristicReport:
    shell_score: int
    risk_tier: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    triggered_flags: list[HeuristicFlag] = field(default_factory=list)


def _tarjan_sccs(node_ids: list[str], adj: dict[str, list[str]]) -> list[list[str]]:
    """Tarjan's Strongly Connected Components algorithm."""
    index = 0
    indices: dict[str, int] = {}
    lowlink: dict[str, int] = {}
    stack: list[str] = []
    on_stack: set[str] = set()
    sccs: list[list[str]] = []

    def strongconnect(v: str) -> None:
        nonlocal index
        indices[v] = index
        lowlink[v] = index
        index += 1
        stack.append(v)
        on_stack.add(v)

        for w in adj.get(v, []):
            if w not in indices:
                strongconnect(w)
                lowlink[v] = min(lowlink[v], lowlink[w])
            elif w in on_stack:
                lowlink[v] = min(lowlink[v], indices[w])

        if lowlink[v] == indices[v]:
            comp: list[str] = []
            while True:
                w = stack.pop()
                on_stack.remove(w)
                comp.append(w)
                if w == v:
                    break
            sccs.append(comp)

    for nid in node_ids:
        if nid not in indices:
            strongconnect(nid)
    return sccs


def _compute_max_depth(target_id: str, edges: list[GraphEdgeInput]) -> int:
    rev_adj: dict[str, list[str]] = {}
    for e in edges:
        rev_adj.setdefault(e.target_id, []).append(e.source_id)

    best = 0
    visited_path: set[str] = set()

    def dfs(curr: str, depth: int) -> None:
        nonlocal best
        best = max(best, depth)
        for parent in rev_adj.get(curr, []):
            if parent not in visited_path and depth < 16:
                visited_path.add(parent)
                dfs(parent, depth + 1)
                visited_path.remove(parent)

    visited_path.add(target_id)
    dfs(target_id, 0)
    return best


def solve_ubo_graph(
    *,
    target_entity_id: str,
    nodes: list[GraphNodeInput],
    edges: list[GraphEdgeInput],
    threshold_pct: float = 25.0,
) -> UboSolverResult:
    """Resolve effective UBOs via Tarjan SCC + NumPy Leontief inversion (I - W)^(-1) * D."""
    node_map = {n.id: n for n in nodes}
    entity_ids = [n.id for n in nodes if n.node_type == "LEGAL_ENTITY"]
    person_ids = [n.id for n in nodes if n.node_type == "NATURAL_PERSON"]

    if target_entity_id not in node_map:
        entity_ids.append(target_entity_id)
        node_map[target_entity_id] = GraphNodeInput(id=target_entity_id, label=target_entity_id, node_type="LEGAL_ENTITY")

    # Build Tarjan adjacency on entity-to-entity equity edges
    ent_set = set(entity_ids)
    ent_adj: dict[str, list[str]] = {eid: [] for eid in entity_ids}
    self_loops = 0
    for e in edges:
        if e.edge_type in EQUITY_EDGE_TYPES and e.source_id in ent_set and e.target_id in ent_set:
            ent_adj[e.source_id].append(e.target_id)
            if e.source_id == e.target_id:
                self_loops += 1

    sccs = _tarjan_sccs(entity_ids, ent_adj)
    circular_sccs = sum(1 for c in sccs if len(c) > 1) + self_loops

    # Build W (n_ent x n_ent) and D (n_ent x n_person) for Leontief U = (I - W)^(-1) * D
    ent_idx = {eid: i for i, eid in enumerate(entity_ids)}
    per_idx = {pid: j for j, pid in enumerate(person_ids)}
    n_e = len(entity_ids)
    n_p = len(person_ids)

    singular_loop = False
    eff_equity = np.zeros((n_e, n_p), dtype=np.float64)
    eff_voting = np.zeros((n_e, n_p), dtype=np.float64)

    if n_e > 0 and n_p > 0:
        W = np.zeros((n_e, n_e), dtype=np.float64)
        D = np.zeros((n_e, n_p), dtype=np.float64)
        W_v = np.zeros((n_e, n_e), dtype=np.float64)
        D_v = np.zeros((n_e, n_p), dtype=np.float64)

        for e in edges:
            frac = max(0.0, min(1.0, float(e.weight_pct) / 100.0))
            if e.edge_type in EQUITY_EDGE_TYPES and e.target_id in ent_idx:
                ti = ent_idx[e.target_id]
                if e.source_id in ent_idx:
                    W[ti, ent_idx[e.source_id]] += frac
                elif e.source_id in per_idx:
                    D[ti, per_idx[e.source_id]] += frac
            if (e.edge_type in EQUITY_EDGE_TYPES or e.edge_type == "HOLDS_VOTING") and e.target_id in ent_idx:
                ti = ent_idx[e.target_id]
                if e.source_id in ent_idx:
                    W_v[ti, ent_idx[e.source_id]] += frac
                elif e.source_id in per_idx:
                    D_v[ti, per_idx[e.source_id]] += frac

        I_mat = np.eye(n_e, dtype=np.float64)
        M = I_mat - W
        det = float(np.linalg.det(M))
        if abs(det) < 1e-9:
            singular_loop = True
        else:
            try:
                eff_equity = np.linalg.solve(M, D) * 100.0
            except np.linalg.LinAlgError:
                singular_loop = True

        M_v = I_mat - W_v
        if abs(float(np.linalg.det(M_v))) >= 1e-9:
            try:
                eff_voting = np.linalg.solve(M_v, D_v) * 100.0
            except np.linalg.LinAlgError:
                pass
    elif n_e > 0:
        # No natural persons in graph at all — check if entity loop is singular
        W = np.zeros((n_e, n_e), dtype=np.float64)
        for e in edges:
            if e.edge_type in EQUITY_EDGE_TYPES and e.target_id in ent_idx and e.source_id in ent_idx:
                W[ent_idx[e.target_id], ent_idx[e.source_id]] += max(0.0, min(1.0, float(e.weight_pct) / 100.0))
        if abs(float(np.linalg.det(np.eye(n_e) - W))) < 1e-9:
            singular_loop = True

    ubos: list[ResolvedUBO] = []
    target_i = ent_idx[target_entity_id]
    qualified_ids: set[str] = set()

    for pid, pj in per_idx.items():
        eq_pct = round(max(0.0, float(eff_equity[target_i, pj])), 4)
        vt_pct = round(max(0.0, float(eff_voting[target_i, pj])), 4)
        qualifies = eq_pct >= threshold_pct or vt_pct >= threshold_pct
        if eq_pct > 0.0 or vt_pct > 0.0:
            if qualifies:
                qualified_ids.add(pid)
            ubos.append(
                ResolvedUBO(
                    node_id=pid,
                    label=node_map[pid].label,
                    effective_ownership_pct=eq_pct,
                    effective_voting_pct=vt_pct,
                    qualifies_as_ubo=qualifies,
                    determination_basis="EQUITY_THRESHOLD" if eq_pct >= threshold_pct else "CONTROL_PRONG",
                )
            )

    # Control-Prong / Trust / SMO Fallback if no equity UBO qualifies or singular loop detected
    smo_fallback_used = False
    if not qualified_ids or singular_loop:
        for e in edges:
            if e.edge_type in CONTROL_EDGE_TYPES and e.source_id in node_map and node_map[e.source_id].node_type == "NATURAL_PERSON":
                pid = e.source_id
                if pid in qualified_ids:
                    continue
                if e.edge_type.startswith("TRUST_"):
                    basis: Literal["EQUITY_THRESHOLD", "CONTROL_PRONG", "TRUST_ROLE", "SMO_FALLBACK"] = "TRUST_ROLE"
                elif e.edge_type == "MANAGES_SMO":
                    basis = "SMO_FALLBACK"
                    smo_fallback_used = True
                else:
                    basis = "CONTROL_PRONG"
                qualified_ids.add(pid)
                ubos.append(
                    ResolvedUBO(
                        node_id=pid,
                        label=node_map[pid].label,
                        effective_ownership_pct=0.0,
                        effective_voting_pct=round(float(e.weight_pct), 4),
                        qualifies_as_ubo=True,
                        determination_basis=basis,
                    )
                )

    ubos.sort(key=lambda u: (u.qualifies_as_ubo, u.effective_ownership_pct, u.effective_voting_pct), reverse=True)
    return UboSolverResult(
        target_entity_id=target_entity_id,
        ubos=ubos,
        circular_sccs_detected=circular_sccs,
        singular_loop_detected=singular_loop,
        smo_fallback_used=smo_fallback_used,
        max_depth=_compute_max_depth(target_entity_id, edges),
    )


def evaluate_shell_heuristics(
    *,
    target_node: GraphNodeInput,
    nodes: list[GraphNodeInput],
    edges: list[GraphEdgeInput],
    solver_result: UboSolverResult,
    threshold_pct: float = 25.0,
    entity_metadata: dict | None = None,
) -> ShellHeuristicReport:
    """Evaluate all 12 Shell-Company Red-Flag Heuristics (S1-S12)."""
    meta = entity_metadata or {}
    flags: list[HeuristicFlag] = []

    # S1: Secrecy / High-risk jurisdiction in chain
    secrecy_hits = sorted({(n.jurisdiction_code or "").upper() for n in nodes if (n.jurisdiction_code or "").upper() in SECRECY_JURISDICTIONS})
    if secrecy_hits:
        flags.append(HeuristicFlag("S1", "Secrecy Jurisdiction Exposure", 15, "HIGH", f"Jurisdictions: {', '.join(secrecy_hits)}"))

    # S2: Zero employees
    if meta.get("employee_count") == 0:
        flags.append(HeuristicFlag("S2", "Zero Declared Employees", 10, "MEDIUM", "employee_count=0"))

    # S3: Virtual office / shared address
    linked_addr_count = sum(1 for e in edges if e.edge_type == "LINKED_ADDRESS")
    if meta.get("virtual_office") or linked_addr_count >= 2:
        flags.append(HeuristicFlag("S3", "Virtual Office / Shared Registered Address", 10, "MEDIUM", f"linked_addresses={linked_addr_count}"))

    # S4: Circular ownership loop
    if solver_result.circular_sccs_detected > 0 or solver_result.singular_loop_detected:
        flags.append(HeuristicFlag("S4", "Circular Ownership Loop Anomaly", 25, "CRITICAL", f"sccs={solver_result.circular_sccs_detected}, singular={solver_result.singular_loop_detected}"))

    # S5: Deep multi-layering (>= 4 hops)
    if solver_result.max_depth >= 4:
        flags.append(HeuristicFlag("S5", "Excessive Ownership Layering", 10, "MEDIUM", f"max_depth={solver_result.max_depth}"))

    # S6: Nominee directors / shareholders
    nominee_edges = sum(1 for e in edges if e.edge_type == "NOMINEE_FOR")
    if nominee_edges > 0 or int(meta.get("nominee_directors", 0)) > 0:
        flags.append(HeuristicFlag("S6", "Nominee Director / Shareholder Layer", 15, "HIGH", f"nominee_edges={nominee_edges}"))

    # S7: Opaque vehicle type
    if (target_node.entity_type or "") in {"TRUST", "FOUNDATION", "ANSTALT", "SPV_PCC", "SHELL_SUSP"}:
        flags.append(HeuristicFlag("S7", "Opaque Legal Vehicle Structure", 10, "MEDIUM", f"entity_type={target_node.entity_type}"))

    # S8: Missing LEI / registration
    if meta.get("missing_lei"):
        flags.append(HeuristicFlag("S8", "Missing LEI Identifier", 5, "LOW", "lei_code is absent"))

    # S9: Cross-border mismatch
    target_jur = (target_node.jurisdiction_code or "").upper()
    parent_jurs = [(n.jurisdiction_code or "").upper() for n in nodes if n.id != target_node.id and n.jurisdiction_code]
    if target_jur and parent_jurs and sum(1 for j in parent_jurs if j != target_jur) > len(parent_jurs) / 2:
        flags.append(HeuristicFlag("S9", "Cross-Border Parent Jurisdiction Mismatch", 5, "LOW", f"target={target_jur}"))

    # S10: Split-threshold structuring (2+ direct/effective holders in [threshold*0.6, threshold))
    low_band = threshold_pct * 0.6
    near_threshold = [u for u in solver_result.ubos if low_band <= u.effective_ownership_pct < threshold_pct]
    if len(near_threshold) >= 2:
        flags.append(HeuristicFlag("S10", "Split-Threshold Structuring", 20, "HIGH", f"{len(near_threshold)} holders just below {threshold_pct}%"))

    # S11: Zero-revenue anomaly
    if meta.get("annual_revenue") == 0:
        flags.append(HeuristicFlag("S11", "Dormant / Zero-Revenue Shell Signal", 5, "LOW", "annual_revenue=0"))

    # S12: PEP / Sanctioned person in chain
    if any(n.is_pep or n.is_sanctioned for n in nodes):
        flags.append(HeuristicFlag("S12", "PEP or Sanctioned Actor in Chain", 30, "CRITICAL", "PEP/Sanctions flag active"))

    score = min(100, sum(f.weight for f in flags))
    if score >= 75:
        tier: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "CRITICAL"
    elif score >= 50:
        tier = "HIGH"
    elif score >= 25:
        tier = "MEDIUM"
    else:
        tier = "LOW"

    return ShellHeuristicReport(shell_score=score, risk_tier=tier, triggered_flags=flags)

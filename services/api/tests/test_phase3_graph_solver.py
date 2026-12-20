import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app
from app.services.ubo_solver import (
    GraphEdgeInput,
    GraphNodeInput,
    evaluate_shell_heuristics,
    solve_ubo_graph,
)


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post("/v1/auth/login", json={"email": email, "password": settings.SEED_DEFAULT_PASSWORD})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def test_multihop_and_circular_leontief_solver():
    # Case 1: Multi-hop P1 -> 50% -> E1 -> 60% -> Target (30% effective)
    nodes = [
        GraphNodeInput(id="p1", label="Alice Smith", node_type="NATURAL_PERSON", jurisdiction_code="GB"),
        GraphNodeInput(id="e1", label="HoldCo One", node_type="LEGAL_ENTITY", jurisdiction_code="GB"),
        GraphNodeInput(id="t1", label="Target OpCo", node_type="LEGAL_ENTITY", jurisdiction_code="DE"),
    ]
    edges = [
        GraphEdgeInput(source_id="p1", target_id="e1", edge_type="OWNS_EQUITY", weight_pct=50.0),
        GraphEdgeInput(source_id="e1", target_id="t1", edge_type="OWNS_EQUITY", weight_pct=60.0),
    ]
    res = solve_ubo_graph(target_entity_id="t1", nodes=nodes, edges=edges, threshold_pct=25.0)
    assert len(res.ubos) == 1
    assert res.ubos[0].node_id == "p1"
    assert res.ubos[0].effective_ownership_pct == pytest.approx(30.0, abs=0.01)
    assert res.ubos[0].qualifies_as_ubo is True

    # Case 2: Circular cross-holding E1 <-> E2 at 50% each, owned 50% by P1->E1 and 50% by P2->E2
    # Leontief (I - W)^-1 * D: for target E1, P1 = 66.67%, P2 = 33.33%
    c_nodes = [
        GraphNodeInput(id="p1", label="Bob", node_type="NATURAL_PERSON", jurisdiction_code="US"),
        GraphNodeInput(id="p2", label="Carol", node_type="NATURAL_PERSON", jurisdiction_code="US"),
        GraphNodeInput(id="e1", label="Cycle A", node_type="LEGAL_ENTITY", jurisdiction_code="LU"),
        GraphNodeInput(id="e2", label="Cycle B", node_type="LEGAL_ENTITY", jurisdiction_code="LU"),
    ]
    c_edges = [
        GraphEdgeInput(source_id="p1", target_id="e1", edge_type="OWNS_EQUITY", weight_pct=50.0),
        GraphEdgeInput(source_id="p2", target_id="e2", edge_type="OWNS_EQUITY", weight_pct=50.0),
        GraphEdgeInput(source_id="e2", target_id="e1", edge_type="OWNS_EQUITY", weight_pct=50.0),
        GraphEdgeInput(source_id="e1", target_id="e2", edge_type="OWNS_EQUITY", weight_pct=50.0),
    ]
    c_res = solve_ubo_graph(target_entity_id="e1", nodes=c_nodes, edges=c_edges, threshold_pct=25.0)
    by_id = {u.node_id: u for u in c_res.ubos}
    assert by_id["p1"].effective_ownership_pct == pytest.approx(66.67, abs=0.1)
    assert by_id["p2"].effective_ownership_pct == pytest.approx(33.33, abs=0.1)
    assert c_res.circular_sccs_detected >= 1


def test_singular_loop_triggers_s4_and_smo_fallback():
    # 100% closed loop E1 <-> E2 with SMO fallback person
    nodes = [
        GraphNodeInput(id="e1", label="Loop Alpha", node_type="LEGAL_ENTITY", jurisdiction_code="VG"),
        GraphNodeInput(id="e2", label="Loop Beta", node_type="LEGAL_ENTITY", jurisdiction_code="KY"),
        GraphNodeInput(id="smo1", label="Director X", node_type="NATURAL_PERSON", jurisdiction_code="VG"),
    ]
    edges = [
        GraphEdgeInput(source_id="e1", target_id="e2", edge_type="OWNS_EQUITY", weight_pct=100.0),
        GraphEdgeInput(source_id="e2", target_id="e1", edge_type="OWNS_EQUITY", weight_pct=100.0),
        GraphEdgeInput(source_id="smo1", target_id="e1", edge_type="MANAGES_SMO", weight_pct=0.0),
    ]
    res = solve_ubo_graph(target_entity_id="e1", nodes=nodes, edges=edges, threshold_pct=25.0)
    assert res.singular_loop_detected is True
    assert res.smo_fallback_used is True
    assert any(u.node_id == "smo1" and u.determination_basis == "SMO_FALLBACK" for u in res.ubos)

    heuristics = evaluate_shell_heuristics(
        target_node=nodes[0],
        nodes=nodes,
        edges=edges,
        solver_result=res,
        entity_metadata={"employee_count": 0, "virtual_office": True, "nominee_directors": 1},
    )
    codes = {h.code for h in heuristics.triggered_flags}
    assert "S1" in codes  # Secrecy jurisdiction VG/KY
    assert "S4" in codes  # Circular loop anomaly
    assert heuristics.shell_score >= 40


def test_split_threshold_structuring_s10_and_trust_roles():
    nodes = [
        GraphNodeInput(id="p1", label="Split One", node_type="NATURAL_PERSON", jurisdiction_code="DE"),
        GraphNodeInput(id="p2", label="Split Two", node_type="NATURAL_PERSON", jurisdiction_code="DE"),
        GraphNodeInput(id="t1", label="Target GmbH", node_type="LEGAL_ENTITY", jurisdiction_code="DE"),
    ]
    edges = [
        GraphEdgeInput(source_id="p1", target_id="t1", edge_type="OWNS_EQUITY", weight_pct=24.9),
        GraphEdgeInput(source_id="p2", target_id="t1", edge_type="OWNS_EQUITY", weight_pct=24.8),
    ]
    res = solve_ubo_graph(target_entity_id="t1", nodes=nodes, edges=edges, threshold_pct=25.0)
    heuristics = evaluate_shell_heuristics(target_node=nodes[2], nodes=nodes, edges=edges, solver_result=res)
    codes = {h.code for h in heuristics.triggered_flags}
    assert "S10" in codes  # Split-threshold structuring just below 25%


@pytest.mark.asyncio
async def test_neo4j_graph_api_and_tenant_isolation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_a = await _login(client, "analyst@alpha.local")
        token_b = await _login(client, "analyst@beta.local")

        # Create entity under Tenant A
        ent_resp = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"legal_name": "Leontief Holdings AG", "entity_type": "LLC", "jurisdiction_code": "CH"},
        )
        assert ent_resp.status_code == 201
        ent_id = ent_resp.json()["entity"]["id"]

        # Add ownership edge into Neo4j
        edge_resp = await client.post(
            "/v1/graph/edges",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "source_id": "person:alice-ch",
                "source_label": "Alice Weber",
                "source_type": "NATURAL_PERSON",
                "source_jurisdiction": "CH",
                "target_id": ent_id,
                "edge_type": "OWNS_EQUITY",
                "weight_pct": 55.0,
            },
        )
        assert edge_resp.status_code == 201, edge_resp.text

        # Calculate UBO via API (persists shell_score back to PostgreSQL)
        calc_resp = await client.post(
            f"/v1/ubo/calculate/{ent_id}",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert calc_resp.status_code == 200, calc_resp.text
        calc = calc_resp.json()
        assert calc["entity_id"] == ent_id
        assert len(calc["ubos"]) >= 1
        assert calc["ubos"][0]["effective_ownership_pct"] == pytest.approx(55.0, abs=0.01)

        # Fetch graph for Tenant A
        g_resp = await client.get(
            f"/v1/graph/entities/{ent_id}",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert g_resp.status_code == 200
        assert len(g_resp.json()["edges"]) >= 1

        # Tenant B cannot access Tenant A's graph or UBO calculation
        forbidden = await client.get(
            f"/v1/graph/entities/{ent_id}",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert forbidden.status_code == 404

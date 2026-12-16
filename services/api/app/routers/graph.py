from dataclasses import asdict
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.auth.rbac import AuthContext, require_permission
from app.db.models import CompliancePolicy, Entity
from app.db.session import tenant_session
from app.services.neo4j_client import VALID_EDGE_TYPES, fetch_tenant_subgraph, upsert_tenant_edge
from app.services.ubo_solver import (
    GraphEdgeInput,
    GraphNodeInput,
    evaluate_shell_heuristics,
    solve_ubo_graph,
)

router = APIRouter(tags=["graph-ubo"])


class EdgeCreateRequest(BaseModel):
    source_id: str = Field(min_length=1, max_length=128)
    source_label: str = Field(min_length=1, max_length=256)
    source_type: Literal["NATURAL_PERSON", "LEGAL_ENTITY"] = "LEGAL_ENTITY"
    source_jurisdiction: str | None = Field(default=None, min_length=2, max_length=2)
    target_id: UUID
    edge_type: str = "OWNS_EQUITY"
    weight_pct: float = Field(default=0.0, ge=0.0, le=100.0)


@router.post("/v1/graph/edges", status_code=status.HTTP_201_CREATED)
async def create_graph_edge(
    payload: EdgeCreateRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    if payload.edge_type not in VALID_EDGE_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"UBO-3002: Invalid edge_type {payload.edge_type}")

    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(Entity).where(Entity.id == payload.target_id))
        target_entity = res.scalar_one_or_none()
        if not target_entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Target entity not found")

    edge = await upsert_tenant_edge(
        tenant_id=auth.tenant_id,
        source_id=payload.source_id,
        source_label=payload.source_label,
        source_type=payload.source_type,
        source_jurisdiction=payload.source_jurisdiction.upper() if payload.source_jurisdiction else None,
        target_id=str(target_entity.id),
        target_label=target_entity.legal_name,
        target_type="LEGAL_ENTITY",
        target_jurisdiction=target_entity.jurisdiction_code,
        edge_type=payload.edge_type,
        weight_pct=payload.weight_pct,
    )
    return {"edge": edge}


@router.get("/v1/graph/entities/{entity_id}")
async def get_entity_graph(
    entity_id: UUID,
    auth: AuthContext = Depends(require_permission("entities:read")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(Entity).where(Entity.id == entity_id))
        entity = res.scalar_one_or_none()
        if not entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

    nodes, edges = await fetch_tenant_subgraph(auth.tenant_id, str(entity_id))
    return {"entity_id": str(entity_id), "nodes": nodes, "edges": edges}


@router.post("/v1/ubo/calculate/{entity_id}")
async def calculate_entity_ubo(
    entity_id: UUID,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        ent_res = await session.execute(select(Entity).where(Entity.id == entity_id))
        entity = ent_res.scalar_one_or_none()
        if not entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

        pol_res = await session.execute(
            select(CompliancePolicy).order_by(CompliancePolicy.version.desc()).limit(1)
        )
        policy = pol_res.scalar_one_or_none()
        threshold_pct = float(policy.equity_threshold_pct) if policy else 25.0
        edd_cutoff = int(policy.shell_edd_cutoff) if policy else 60

        raw_nodes, raw_edges = await fetch_tenant_subgraph(auth.tenant_id, str(entity_id))
        nodes = [
            GraphNodeInput(
                id=n["id"],
                label=n["label"],
                node_type="NATURAL_PERSON" if n.get("node_type") == "NATURAL_PERSON" else "LEGAL_ENTITY",
                jurisdiction_code=n.get("jurisdiction_code"),
                entity_type=entity.entity_type if n["id"] == str(entity.id) else None,
            )
            for n in raw_nodes
        ]
        if not any(n.id == str(entity.id) for n in nodes):
            nodes.append(
                GraphNodeInput(
                    id=str(entity.id),
                    label=entity.legal_name,
                    node_type="LEGAL_ENTITY",
                    jurisdiction_code=entity.jurisdiction_code,
                    entity_type=entity.entity_type,
                )
            )

        edges = [
            GraphEdgeInput(
                source_id=e["source_id"],
                target_id=e["target_id"],
                edge_type=e["edge_type"],
                weight_pct=float(e.get("weight_pct", 0.0)),
            )
            for e in raw_edges
        ]

        solver_res = solve_ubo_graph(
            target_entity_id=str(entity.id),
            nodes=nodes,
            edges=edges,
            threshold_pct=threshold_pct,
        )
        target_node = next(n for n in nodes if n.id == str(entity.id))
        heuristics = evaluate_shell_heuristics(
            target_node=target_node,
            nodes=nodes,
            edges=edges,
            solver_result=solver_res,
            threshold_pct=threshold_pct,
            entity_metadata={"missing_lei": entity.lei_code is None},
        )

        # Mirror shell_score, risk_tier, and status back to PostgreSQL under RLS
        entity.shell_score = heuristics.shell_score
        entity.risk_tier = heuristics.risk_tier
        entity.status = "EDD_REQUIRED" if heuristics.shell_score >= edd_cutoff else "VERIFIED"
        await session.flush()

    return {
        "entity_id": str(entity_id),
        "threshold_pct": threshold_pct,
        "ubos": [asdict(u) for u in solver_res.ubos],
        "circular_sccs_detected": solver_res.circular_sccs_detected,
        "singular_loop_detected": solver_res.singular_loop_detected,
        "smo_fallback_used": solver_res.smo_fallback_used,
        "max_depth": solver_res.max_depth,
        "shell_score": heuristics.shell_score,
        "risk_tier": heuristics.risk_tier,
        "triggered_flags": [asdict(f) for f in heuristics.triggered_flags],
    }

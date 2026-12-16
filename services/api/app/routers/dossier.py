from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select

from app.auth.rbac import AuthContext, require_permission
from app.db.models import CompliancePolicy, Entity, VerificationCase
from app.db.session import tenant_session
from app.services.audit_service import verify_audit_chain
from app.services.dossier_service import build_dossier_payload, render_dossier_pdf
from app.services.neo4j_client import fetch_tenant_subgraph
from app.services.ubo_solver import (
    GraphEdgeInput,
    GraphNodeInput,
    evaluate_shell_heuristics,
    solve_ubo_graph,
)

router = APIRouter(tags=["dossier"])


@router.get("/v1/entities/{entity_id}/dossier")
async def export_entity_dossier(
    entity_id: UUID,
    format: Literal["json", "pdf"] = Query(default="json"),
    auth: AuthContext = Depends(require_permission("dossier:export")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        entity = (await session.execute(select(Entity).where(Entity.id == entity_id))).scalar_one_or_none()
        if not entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

        pol = (await session.execute(select(CompliancePolicy).order_by(CompliancePolicy.version.desc()).limit(1))).scalar_one_or_none()
        threshold_pct = float(pol.equity_threshold_pct) if pol else 25.0

        raw_nodes, raw_edges = await fetch_tenant_subgraph(auth.tenant_id, str(entity.id))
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
        solver_res = solve_ubo_graph(target_entity_id=str(entity.id), nodes=nodes, edges=edges, threshold_pct=threshold_pct)
        target_node = next(n for n in nodes if n.id == str(entity.id))
        heuristics = evaluate_shell_heuristics(
            target_node=target_node,
            nodes=nodes,
            edges=edges,
            solver_result=solver_res,
            threshold_pct=threshold_pct,
            entity_metadata={"missing_lei": entity.lei_code is None},
        )

        cases_rows = (await session.execute(select(VerificationCase).where(VerificationCase.entity_id == entity.id))).scalars().all()
        cases = [{"id": str(c.id), "case_type": c.case_type, "status": c.status} for c in cases_rows]
        audit_valid, audit_count, _ = await verify_audit_chain(session, auth.tenant_id)

        dossier = build_dossier_payload(
            entity_dict={
                "id": str(entity.id),
                "legal_name": entity.legal_name,
                "entity_type": entity.entity_type,
                "jurisdiction_code": entity.jurisdiction_code,
                "lei_code": entity.lei_code,
                "risk_tier": entity.risk_tier,
                "shell_score": entity.shell_score,
                "status": entity.status,
            },
            policy_version=pol.version if pol else None,
            solver_res=solver_res,
            heuristics=heuristics,
            cases=cases,
            audit_valid=audit_valid,
            audit_count=audit_count,
        )

    if format == "pdf":
        pdf_bytes = render_dossier_pdf(dossier)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="ubo_dossier_{entity_id}.pdf"'},
        )
    return dossier

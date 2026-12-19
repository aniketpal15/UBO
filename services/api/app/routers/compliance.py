from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.auth.rbac import AuthContext, enforce_four_eyes, require_permission
from app.db.models import AuditLog, CompliancePolicy, Document, Entity, Recommendation, ScreeningHit, VerificationCase
from app.db.session import tenant_session
from app.services.audit_service import append_audit_log, verify_audit_chain
from app.services.neo4j_client import fetch_tenant_subgraph
from app.services.normalization import find_fuzzy_entity_matches
from app.services.recommender import generate_hybrid_recommendations
from app.services.screening_service import ScreeningCandidate, screen_candidates, to_subject_uuid
from app.services.ubo_solver import GraphEdgeInput, GraphNodeInput, solve_ubo_graph

router = APIRouter(tags=["compliance"])


class SuppressHitRequest(BaseModel):
    days: int = Field(default=30, ge=1, le=365)
    reason: str = Field(min_length=3, max_length=500)


class RecommendationActionRequest(BaseModel):
    action: Literal["ACCEPT", "DISMISS"]
    dismiss_reason: str | None = Field(default=None, max_length=500)


class CaseCreateRequest(BaseModel):
    entity_id: UUID
    case_type: Literal["ONBOARDING", "DELTA_ALERT", "EDD"] = "ONBOARDING"
    sla_hours: int = Field(default=48, ge=1, le=720)


class CaseDecisionRequest(BaseModel):
    decision_rationale: str = Field(min_length=3, max_length=1000)


@router.post("/v1/screening/run/{entity_id}")
async def run_entity_screening(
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

        raw_nodes, raw_edges = await fetch_tenant_subgraph(auth.tenant_id, str(entity_id))
        nodes = [
            GraphNodeInput(
                id=n["id"],
                label=n["label"],
                node_type="NATURAL_PERSON" if n.get("node_type") == "NATURAL_PERSON" else "LEGAL_ENTITY",
                jurisdiction_code=n.get("jurisdiction_code"),
            )
            for n in raw_nodes
        ]
        edges = [
            GraphEdgeInput(
                source_id=e["source_id"],
                target_id=e["target_id"],
                edge_type=e["edge_type"],
                weight_pct=float(e.get("weight_pct", 0.0)),
            )
            for e in raw_edges
        ]
        solver = solve_ubo_graph(target_entity_id=str(entity.id), nodes=nodes, edges=edges)
        candidates = [
            ScreeningCandidate(
                subject_id=to_subject_uuid(u.node_id),
                subject_name=u.label,
                ownership_pct=u.effective_ownership_pct,
            )
            for u in solver.ubos
        ]
        candidates.append(ScreeningCandidate(subject_id=entity.id, subject_name=entity.legal_name, ownership_pct=0.0))

        matches, agg_pct, ofac_50 = screen_candidates(candidates)
        persisted_hits = []
        for m in matches:
            hit = ScreeningHit(
                id=uuid4(),
                tenant_id=auth.tenant_id,
                subject_id=m.subject_id,
                list_source=m.list_source,
                match_score=m.match_score,
                status="OPEN",
            )
            session.add(hit)
            await session.flush()
            persisted_hits.append(
                {
                    "id": str(hit.id),
                    "subject_id": str(hit.subject_id),
                    "subject_name": m.subject_name,
                    "list_source": hit.list_source,
                    "category": m.category,
                    "match_score": float(hit.match_score),
                    "status": hit.status,
                }
            )

        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="SCREENING_RUN",
            target_type="ENTITY",
            target_id=entity.id,
            payload={"hits": len(persisted_hits), "ofac_50_triggered": ofac_50, "aggregated_sanctioned_pct": agg_pct},
        )

    return {
        "entity_id": str(entity_id),
        "aggregated_sanctioned_pct": agg_pct,
        "ofac_50_triggered": ofac_50,
        "hits": persisted_hits,
    }


@router.post("/v1/screening/hits/{hit_id}/suppress")
async def suppress_screening_hit(
    hit_id: UUID,
    payload: SuppressHitRequest,
    auth: AuthContext = Depends(require_permission("whitelists:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(ScreeningHit).where(ScreeningHit.id == hit_id))
        hit = res.scalar_one_or_none()
        if not hit:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-4001: Screening hit not found")

        hit.status = "SUPPRESSED"
        hit.suppressed_by = auth.user_id
        hit.suppression_expires_at = datetime.now(timezone.utc) + timedelta(days=payload.days)
        await session.flush()

        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="SCREENING_HIT_SUPPRESSED",
            target_type="SCREENING_HIT",
            target_id=hit.id,
            payload={"days": payload.days, "reason": payload.reason},
        )
        return {"id": str(hit.id), "status": hit.status, "suppression_expires_at": hit.suppression_expires_at.isoformat()}


@router.post("/v1/recommendations/generate/{entity_id}")
async def generate_recommendations(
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

        pol_res = await session.execute(select(CompliancePolicy).order_by(CompliancePolicy.version.desc()).limit(1))
        policy = pol_res.scalar_one_or_none()
        edd_cutoff = int(policy.shell_edd_cutoff) if policy else 60
        auto_conf = float(policy.auto_approve_conf) if policy else 0.90

        doc_count = (await session.execute(select(func.count(Document.id)).where(Document.entity_id == entity.id))).scalar_one()
        fuzzy = await find_fuzzy_entity_matches(session, entity.legal_name, threshold=0.5, limit=5)
        fuzzy_others = [m for m in fuzzy if m.entity_id != entity.id]

        raw_nodes, raw_edges = await fetch_tenant_subgraph(auth.tenant_id, str(entity.id))
        nodes = [GraphNodeInput(id=n["id"], label=n["label"], node_type="NATURAL_PERSON" if n.get("node_type") == "NATURAL_PERSON" else "LEGAL_ENTITY") for n in raw_nodes]
        edges = [GraphEdgeInput(source_id=e["source_id"], target_id=e["target_id"], edge_type=e["edge_type"], weight_pct=float(e.get("weight_pct", 0.0))) for e in raw_edges]
        solver = solve_ubo_graph(target_entity_id=str(entity.id), nodes=nodes, edges=edges)
        subject_ids = [to_subject_uuid(u.node_id) for u in solver.ubos] + [entity.id]
        open_hits = (
            await session.execute(
                select(func.count(ScreeningHit.id)).where(
                    ScreeningHit.subject_id.in_(subject_ids),
                    ScreeningHit.status == "OPEN",
                )
            )
        ).scalar_one()

        generated = generate_hybrid_recommendations(
            legal_name=entity.legal_name,
            shell_score=entity.shell_score,
            shell_edd_cutoff=edd_cutoff,
            auto_approve_conf=auto_conf,
            has_documents=doc_count > 0,
            circular_sccs=solver.circular_sccs_detected,
            fuzzy_match_count=len(fuzzy_others),
            open_screening_hits=int(open_hits),
            ofac_50_triggered=int(open_hits) > 0 and sum(u.effective_ownership_pct for u in solver.ubos) >= 50.0,
        )

        out = []
        for g in generated:
            rec = Recommendation(
                id=uuid4(),
                tenant_id=auth.tenant_id,
                entity_id=entity.id,
                rec_type=g.rec_type,
                confidence=g.confidence,
                suggested_action=g.suggested_action,
                explainable_factors=g.explainable_factors,
            )
            session.add(rec)
            await session.flush()
            out.append(
                {
                    "id": str(rec.id),
                    "rec_type": rec.rec_type,
                    "confidence": float(rec.confidence),
                    "suggested_action": rec.suggested_action,
                    "explainable_factors": rec.explainable_factors,
                    "analyst_action": rec.analyst_action,
                }
            )
        return {"entity_id": str(entity_id), "recommendations": out}


@router.post("/v1/recommendations/{rec_id}/action")
async def act_on_recommendation(
    rec_id: UUID,
    payload: RecommendationActionRequest,
    auth: AuthContext = Depends(require_permission("recs:feedback")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(Recommendation).where(Recommendation.id == rec_id))
        rec = res.scalar_one_or_none()
        if not rec:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-4002: Recommendation not found")

        rec.analyst_action = payload.action
        rec.dismiss_reason = payload.dismiss_reason
        await session.flush()

        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action=f"RECOMMENDATION_{payload.action}",
            target_type="RECOMMENDATION",
            target_id=rec.id,
            payload={"rec_type": rec.rec_type, "dismiss_reason": payload.dismiss_reason},
        )
        return {"id": str(rec.id), "analyst_action": rec.analyst_action, "dismiss_reason": rec.dismiss_reason}


@router.get("/v1/cases")
async def list_cases(
    limit: int = 50,
    auth: AuthContext = Depends(require_permission("entities:read")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        rows = (
            await session.execute(
                select(VerificationCase).order_by(VerificationCase.sla_due_at.desc(), VerificationCase.id.desc()).limit(min(limit, 200))
            )
        ).scalars().all()
        return [
            {
                "id": str(c.id),
                "entity_id": str(c.entity_id),
                "case_type": c.case_type,
                "status": c.status,
                "maker_user_id": str(c.maker_user_id) if c.maker_user_id else None,
                "checker_user_id": str(c.checker_user_id) if c.checker_user_id else None,
                "decision_rationale": c.decision_rationale,
                "sla_due_at": c.sla_due_at.isoformat() if c.sla_due_at else None,
                "created_at": c.sla_due_at.isoformat() if c.sla_due_at else None,
            }
            for c in rows
        ]


@router.post("/v1/cases", status_code=status.HTTP_201_CREATED)
async def create_case(
    payload: CaseCreateRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        ent = (await session.execute(select(Entity).where(Entity.id == payload.entity_id))).scalar_one_or_none()
        if not ent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

        pol = (await session.execute(select(CompliancePolicy).order_by(CompliancePolicy.version.desc()).limit(1))).scalar_one_or_none()
        if not pol:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="UBO-4003: No active compliance policy")

        case = VerificationCase(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            entity_id=ent.id,
            policy_version_id=pol.id,
            case_type=payload.case_type,
            status="OPEN",
            sla_due_at=datetime.now(timezone.utc) + timedelta(hours=payload.sla_hours),
        )
        session.add(case)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="CASE_OPENED",
            target_type="VERIFICATION_CASE",
            target_id=case.id,
            payload={"entity_id": str(ent.id), "case_type": case.case_type},
        )
        return {"id": str(case.id), "status": case.status, "case_type": case.case_type}


@router.post("/v1/cases/{case_id}/propose")
async def propose_case_decision(
    case_id: UUID,
    payload: CaseDecisionRequest,
    auth: AuthContext = Depends(require_permission("cases:propose")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        case = (await session.execute(select(VerificationCase).where(VerificationCase.id == case_id))).scalar_one_or_none()
        if not case:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-4004: Case not found")
        case.status = "MAKER_PROPOSED"
        case.maker_user_id = auth.user_id
        case.decision_rationale = payload.decision_rationale
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="CASE_MAKER_PROPOSED",
            target_type="VERIFICATION_CASE",
            target_id=case.id,
            payload={"rationale": payload.decision_rationale},
        )
        return {"id": str(case.id), "status": case.status, "maker_user_id": str(case.maker_user_id)}


@router.post("/v1/cases/{case_id}/approve")
async def approve_case_decision(
    case_id: UUID,
    payload: CaseDecisionRequest,
    auth: AuthContext = Depends(require_permission("cases:approve")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        case = (await session.execute(select(VerificationCase).where(VerificationCase.id == case_id))).scalar_one_or_none()
        if not case:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-4004: Case not found")
        enforce_four_eyes(case.maker_user_id, auth.user_id)
        case.status = "APPROVED"
        case.checker_user_id = auth.user_id
        case.decision_rationale = payload.decision_rationale
        case.closed_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="CASE_APPROVED",
            target_type="VERIFICATION_CASE",
            target_id=case.id,
            payload={"maker_user_id": str(case.maker_user_id), "rationale": payload.decision_rationale},
        )
        return {"id": str(case.id), "status": case.status, "checker_user_id": str(case.checker_user_id)}


@router.post("/v1/cases/{case_id}/reject")
async def reject_case_decision(
    case_id: UUID,
    payload: CaseDecisionRequest,
    auth: AuthContext = Depends(require_permission("cases:reject")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        case = (await session.execute(select(VerificationCase).where(VerificationCase.id == case_id))).scalar_one_or_none()
        if not case:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-4004: Case not found")
        enforce_four_eyes(case.maker_user_id, auth.user_id)
        case.status = "REJECTED"
        case.checker_user_id = auth.user_id
        case.decision_rationale = payload.decision_rationale
        case.closed_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="CASE_REJECTED",
            target_type="VERIFICATION_CASE",
            target_id=case.id,
            payload={"rationale": payload.decision_rationale},
        )
        return {"id": str(case.id), "status": case.status}


@router.get("/v1/audit/logs")
async def list_audit_logs(
    limit: int = 50,
    auth: AuthContext = Depends(require_permission("audit:read")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(min(limit, 200)))
        rows = res.scalars().all()
        return [
            {
                "id": r.id,
                "action": r.action,
                "target_type": r.target_type,
                "target_id": str(r.target_id),
                "payload": r.payload,
                "prev_hash": r.prev_hash,
                "entry_hash": r.entry_hash,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]


@router.get("/v1/audit/verify")
async def verify_audit_logs(auth: AuthContext = Depends(require_permission("audit:read"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        valid, count, broken_id = await verify_audit_chain(session, auth.tenant_id)
        return {"chain_valid": valid, "entries_checked": count, "broken_entry_id": broken_id}

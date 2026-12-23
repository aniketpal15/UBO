from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.auth.rbac import AuthContext, require_permission
from app.auth.security import hash_password
from app.db.models import CompliancePolicy, Tenant, User, UserSession
from app.db.session import set_rls_tenant, super_admin_session
from app.routers.tenant_admin import (
    TeamInviteRequest,
    _onboarding_request_out,
    _team_member_detail_payload,
    _team_member_payload,
)
from app.services.audit_service import append_audit_log

router = APIRouter(prefix="/v1/super-admin", tags=["super-admin"])

REGULATORY_PRESETS = [
    {
        "code": "FATF_GLOBAL",
        "name": "FATF Recommendations 24 & 25 (Global Baseline)",
        "equity_threshold_pct": 25.0,
        "high_risk_threshold_pct": 10.0,
        "shell_edd_cutoff": 60,
        "enable_smo_fallback": True,
    },
    {
        "code": "EU_AMLD6",
        "name": "EU AMLD6 / AMLR Continuous Transparency",
        "equity_threshold_pct": 25.0,
        "high_risk_threshold_pct": 10.0,
        "shell_edd_cutoff": 55,
        "enable_smo_fallback": True,
    },
    {
        "code": "US_FINCEN_CTA",
        "name": "US FinCEN Corporate Transparency Act (CTA)",
        "equity_threshold_pct": 25.0,
        "high_risk_threshold_pct": 25.0,
        "shell_edd_cutoff": 60,
        "enable_smo_fallback": True,
    },
    {
        "code": "UK_ECCTA",
        "name": "UK ECCTA / Companies House PSC Regime",
        "equity_threshold_pct": 25.0,
        "high_risk_threshold_pct": 10.0,
        "shell_edd_cutoff": 55,
        "enable_smo_fallback": True,
    },
]


class TenantCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9-]+$")
    tier: Literal["STARTER", "GROWTH", "ENTERPRISE"] = "GROWTH"
    residency_region: Literal["EU", "US", "UK"] = "EU"
    policy_preset: Literal["FATF_GLOBAL", "EU_AMLD6", "US_FINCEN_CTA", "UK_ECCTA"] = "FATF_GLOBAL"
    monthly_api_quota: int = Field(default=25000, ge=100, le=10_000_000)


class TenantUpdateRequest(BaseModel):
    tier: Literal["STARTER", "GROWTH", "ENTERPRISE"] | None = None
    status: Literal["ACTIVE", "SUSPENDED", "OFFBOARDED"] | None = None
    policy_preset: Literal["FATF_GLOBAL", "EU_AMLD6", "US_FINCEN_CTA", "UK_ECCTA"] | None = None
    monthly_api_quota: int | None = Field(default=None, ge=100, le=10_000_000)


class SuperAdminTeamInviteRequest(TeamInviteRequest):
    tenant_id: UUID


def _tenant_out(t: Tenant) -> dict:
    return {
        "id": str(t.id),
        "name": t.name,
        "slug": t.slug,
        "tier": t.tier,
        "status": t.status,
        "residency_region": t.residency_region,
        "policy_preset": t.policy_preset,
        "monthly_api_quota": t.monthly_api_quota,
        "created_at": t.created_at.isoformat(),
    }


def _super_admin_team_member_out(
    member: User,
    tenant: Tenant,
    created_by: User | None,
    deactivated_by: User | None,
    approved_by: User | None = None,
) -> dict:
    return {
        **_team_member_payload(member, created_by, deactivated_by, approved_by),
        "tenant_id": str(tenant.id),
        "tenant_name": tenant.name,
        "tenant_slug": tenant.slug,
    }


async def _super_admin_team_member_detail(
    session: AsyncSession,
    member: User,
    tenant: Tenant,
) -> dict:
    created_by = await session.get(User, member.created_by) if member.created_by else None
    approved_by = await session.get(User, member.approved_by) if member.approved_by else None
    deactivated_by = await session.get(User, member.deactivated_by) if member.deactivated_by else None
    return {
        **await _team_member_detail_payload(
            session, member, created_by, deactivated_by, tenant.id, approved_by
        ),
        "tenant_id": str(tenant.id),
        "tenant_name": tenant.name,
        "tenant_slug": tenant.slug,
    }


@router.get("/team")
async def list_all_team_members(
    _: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        creator = aliased(User)
        approver = aliased(User)
        deactivator = aliased(User)
        rows = (
            await session.execute(
                select(User, Tenant, creator, approver, deactivator)
                .join(Tenant, User.tenant_id == Tenant.id)
                .outerjoin(creator, User.created_by == creator.id)
                .outerjoin(approver, User.approved_by == approver.id)
                .outerjoin(deactivator, User.deactivated_by == deactivator.id)
                .where(User.role.notin_(("API_KEY", "SUPER_ADMIN")), User.status.in_(("ACTIVE", "SUSPENDED")))
                .order_by(Tenant.name.asc(), User.email.asc())
            )
        ).all()
        return [
            _super_admin_team_member_out(member, tenant, created_by, deactivated_by, approved_by)
            for member, tenant, created_by, approved_by, deactivated_by in rows
        ]


@router.post("/team", status_code=status.HTTP_201_CREATED)
async def create_any_team_member(
    payload: SuperAdminTeamInviteRequest,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        tenant = (
            await session.execute(select(Tenant).where(Tenant.id == payload.tenant_id))
        ).scalar_one_or_none()
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)

        email = payload.email.strip().lower()
        existing = (
            await session.execute(
                select(User.id).where(
                    User.tenant_id == tenant.id,
                    User.email.ilike(email),
                )
            )
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Team member already exists")

        member = User(
            id=uuid4(),
            tenant_id=tenant.id,
            email=email,
            full_name=payload.full_name.strip(),
            password_hash=hash_password(payload.password),
            role=payload.role,
            mfa_enabled=False,
            is_active=True,
            created_by=auth.user_id,
        )
        session.add(member)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=tenant.id,
            actor_id=auth.user_id,
            action="TEAM_MEMBER_ADDED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        created_by = await session.get(User, auth.user_id)
        return _super_admin_team_member_out(member, tenant, created_by, None)


@router.get("/team/{member_id}")
async def get_any_team_member(
    member_id: UUID,
    _: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        row = (
            await session.execute(
                select(User, Tenant)
                .join(Tenant, User.tenant_id == Tenant.id)
                .where(User.id == member_id, User.role.notin_(("API_KEY", "SUPER_ADMIN")))
            )
        ).one_or_none()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        member, tenant = row
        await set_rls_tenant(session, tenant.id)
        return await _super_admin_team_member_detail(session, member, tenant)


@router.post("/team/{member_id}/deactivate")
async def deactivate_any_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    if member_id == auth.user_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account")

    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(
                    User.id == member_id,
                    User.tenant_id.is_not(None),
                    User.role.notin_(("API_KEY", "SUPER_ADMIN")),
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)

        if member.is_active:
            now = datetime.now(timezone.utc)
            member.is_active = False
            member.deactivated_at = now
            member.deactivated_by = auth.user_id
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.user_id == member_id,
                    UserSession.tenant_id == tenant.id,
                    UserSession.logout_at.is_(None),
                )
                .values(logout_at=now, ended_reason="DEACTIVATED")
            )
            await append_audit_log(
                session,
                tenant_id=tenant.id,
                actor_id=auth.user_id,
                action="TEAM_MEMBER_DEACTIVATED",
                target_type="USER",
                target_id=member.id,
                payload={"email": member.email, "role": member.role},
            )
        return await _super_admin_team_member_detail(session, member, tenant)


@router.post("/team/{member_id}/reactivate")
async def reactivate_any_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(
                    User.id == member_id,
                    User.tenant_id.is_not(None),
                    User.role.notin_(("API_KEY", "SUPER_ADMIN")),
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)

        if not member.is_active:
            member.is_active = True
            await append_audit_log(
                session,
                tenant_id=tenant.id,
                actor_id=auth.user_id,
                action="TEAM_MEMBER_REACTIVATED",
                target_type="USER",
                target_id=member.id,
                payload={"email": member.email, "role": member.role},
            )
        return await _super_admin_team_member_detail(session, member, tenant)


@router.get("/presets")
async def list_presets(_: AuthContext = Depends(require_permission("presets:publish"))):
    return REGULATORY_PRESETS


@router.get("/tenants")
async def list_tenants(_: AuthContext = Depends(require_permission("tenants:manage"))):
    async with super_admin_session() as session:
        rows = (await session.execute(select(Tenant).order_by(Tenant.created_at.asc()))).scalars().all()
        return [_tenant_out(t) for t in rows]


@router.post("/tenants", status_code=status.HTTP_201_CREATED)
async def create_tenant(
    payload: TenantCreateRequest,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        existing = (await session.execute(select(Tenant).where(Tenant.slug == payload.slug))).scalar_one_or_none()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="UBO-5001: Tenant slug already exists")

        t = Tenant(
            id=uuid4(),
            name=payload.name.strip(),
            slug=payload.slug.strip(),
            tier=payload.tier,
            status="ACTIVE",
            residency_region=payload.residency_region,
            policy_preset=payload.policy_preset,
            monthly_api_quota=payload.monthly_api_quota,
        )
        session.add(t)
        await session.flush()

        preset = next(p for p in REGULATORY_PRESETS if p["code"] == payload.policy_preset)
        pol = CompliancePolicy(
            id=uuid4(),
            tenant_id=t.id,
            version=1,
            equity_threshold_pct=preset["equity_threshold_pct"],
            high_risk_threshold_pct=preset["high_risk_threshold_pct"],
            shell_edd_cutoff=preset["shell_edd_cutoff"],
            auto_approve_conf=0.90,
            enable_smo_fallback=preset["enable_smo_fallback"],
            heuristic_weights={},
            created_by=auth.user_id,
        )
        session.add(pol)
        await session.flush()
        return _tenant_out(t)


@router.get("/onboarding-requests")
async def list_all_onboarding_requests(
    _: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        rows = (
            await session.execute(
                select(User, Tenant)
                .join(Tenant, User.tenant_id == Tenant.id)
                .where(User.status == "PENDING_APPROVAL")
                .order_by(User.created_at.desc())
            )
        ).all()
        return [_onboarding_request_out(u, t.name, t.slug) for u, t in rows]


@router.post("/onboarding-requests/{user_id}/approve")
async def approve_any_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id.is_not(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        if member.role in ("SUPER_ADMIN", "TENANT_ADMIN"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot approve privileged role via onboarding")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)
        member.status = "ACTIVE"
        member.is_active = True
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=tenant.id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_APPROVED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member, tenant.name, tenant.slug)


@router.post("/onboarding-requests/{user_id}/reject")
async def reject_any_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id.is_not(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)
        member.status = "REJECTED"
        member.is_active = False
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=tenant.id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_REJECTED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member, tenant.name, tenant.slug)


@router.patch("/tenants/{tenant_id}")
async def update_tenant(
    tenant_id: UUID,
    payload: TenantUpdateRequest,
    _: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        t = (await session.execute(select(Tenant).where(Tenant.id == tenant_id))).scalar_one_or_none()
        if not t:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-5002: Tenant not found")
        if payload.tier is not None:
            t.tier = payload.tier
        if payload.status is not None:
            t.status = payload.status
        if payload.policy_preset is not None:
            t.policy_preset = payload.policy_preset
        if payload.monthly_api_quota is not None:
            t.monthly_api_quota = payload.monthly_api_quota
        await session.flush()
        return _tenant_out(t)


@router.get("/onboarding-requests")
async def list_all_onboarding_requests(
    _: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        rows = (
            await session.execute(
                select(User, Tenant)
                .join(Tenant, User.tenant_id == Tenant.id)
                .where(User.status == "PENDING_APPROVAL")
                .order_by(User.created_at.desc())
            )
        ).all()
        return [_onboarding_request_out(u, t.name, t.slug) for u, t in rows]


@router.post("/onboarding-requests/{user_id}/approve")
async def approve_any_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id.is_not(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        if member.role in ("SUPER_ADMIN", "TENANT_ADMIN"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot approve privileged role via onboarding")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)
        member.status = "ACTIVE"
        member.is_active = True
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=tenant.id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_APPROVED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member, tenant.name, tenant.slug)


@router.post("/onboarding-requests/{user_id}/reject")
async def reject_any_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("tenants:manage")),
):
    async with super_admin_session() as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id.is_not(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        tenant = await session.get(Tenant, member.tenant_id)
        if tenant is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await set_rls_tenant(session, tenant.id)
        member.status = "REJECTED"
        member.is_active = False
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=tenant.id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_REJECTED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member, tenant.name, tenant.slug)

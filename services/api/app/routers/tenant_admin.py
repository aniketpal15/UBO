import secrets
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.auth.rbac import AuthContext, require_permission
from app.auth.security import hash_password
from app.auth.validation import EMAIL_PATTERN, validate_bcrypt_password
from app.db.models import AuditLog, CompliancePolicy, User, UserSession
from app.db.session import tenant_session
from app.services.audit_service import append_audit_log

router = APIRouter(prefix="/v1/admin", tags=["tenant-admin"])


class TeamInviteRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160, pattern=EMAIL_PATTERN)
    full_name: str = Field(min_length=2, max_length=120)
    role: Literal["TENANT_ADMIN", "MLRO", "ANALYST", "AUDITOR", "VIEWER"]
    password: str = Field(min_length=10, max_length=128)

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        return validate_bcrypt_password(value)


class PolicyCreateRequest(BaseModel):
    equity_threshold_pct: float = Field(default=25.0, ge=1.0, le=100.0)
    high_risk_threshold_pct: float = Field(default=10.0, ge=1.0, le=100.0)
    shell_edd_cutoff: int = Field(default=60, ge=10, le=100)
    auto_approve_conf: float = Field(default=0.90, ge=0.50, le=1.00)
    enable_smo_fallback: bool = True
    heuristic_weights: dict = Field(default_factory=dict)


class ApiKeyCreateRequest(BaseModel):
    label: str = Field(min_length=2, max_length=80)


def _team_member_payload(
    member: User,
    created_by: User | None,
    deactivated_by: User | None,
    approved_by: User | None = None,
) -> dict:
    def actor_payload(actor: User | None) -> dict | None:
        if actor is None:
            return None
        return {
            "id": str(actor.id),
            "full_name": actor.full_name,
            "email": actor.email,
        }

    return {
        "id": str(member.id),
        "email": member.email,
        "full_name": member.full_name,
        "role": member.role,
        "mfa_enabled": member.mfa_enabled,
        "is_active": member.is_active,
        "created_at": member.created_at.isoformat() if member.created_at else None,
        "created_by": actor_payload(created_by),
        "approved_at": member.approved_at.isoformat() if member.approved_at else None,
        "approved_by": actor_payload(approved_by),
        "deactivated_at": member.deactivated_at.isoformat() if member.deactivated_at else None,
        "deactivated_by": actor_payload(deactivated_by),
    }


async def _team_member_detail_payload(
    session: AsyncSession,
    member: User,
    created_by: User | None,
    deactivated_by: User | None,
    tenant_id: UUID,
    approved_by: User | None = None,
) -> dict:
    sessions = (
        await session.execute(
            select(UserSession)
            .where(UserSession.user_id == member.id, UserSession.tenant_id == tenant_id)
            .order_by(UserSession.login_at.desc())
        )
    ).scalars().all()
    actor = aliased(User)
    audit_rows = (
        await session.execute(
            select(AuditLog, actor)
            .outerjoin(actor, AuditLog.actor_id == actor.id)
            .where(
                AuditLog.tenant_id == tenant_id,
                AuditLog.target_type == "USER",
                AuditLog.target_id == member.id,
                AuditLog.action.in_(
                    ("TEAM_MEMBER_ADDED", "TEAM_MEMBER_DEACTIVATED", "TEAM_MEMBER_REACTIVATED")
                ),
            )
        )
    ).all()

    action_types = {
        "TEAM_MEMBER_ADDED": "ACCOUNT_CREATED",
        "TEAM_MEMBER_DEACTIVATED": "ACCOUNT_DEACTIVATED",
        "TEAM_MEMBER_REACTIVATED": "ACCOUNT_REACTIVATED",
    }
    events = [
        {
            "id": f"audit-{entry.id}",
            "type": action_types[entry.action],
            "occurred_at": entry.created_at.isoformat(),
            "actor": {
                "id": str(event_actor.id),
                "full_name": event_actor.full_name,
                "email": event_actor.email,
            }
            if event_actor
            else None,
        }
        for entry, event_actor in audit_rows
    ]
    for user_session in sessions:
        events.append(
            {
                "id": f"session-{user_session.id}-login",
                "type": "LOGGED_IN",
                "occurred_at": user_session.login_at.isoformat(),
                "actor": None,
            }
        )
        if user_session.logout_at and user_session.ended_reason != "DEACTIVATED":
            events.append(
                {
                    "id": f"session-{user_session.id}-logout",
                    "type": "LOGGED_OUT",
                    "occurred_at": user_session.logout_at.isoformat(),
                    "actor": None,
                }
            )
    events.sort(key=lambda event: event["occurred_at"], reverse=True)

    return {
        **_team_member_payload(member, created_by, deactivated_by, approved_by),
        "sessions": [
            {
                "id": str(user_session.id),
                "login_at": user_session.login_at.isoformat(),
                "logout_at": user_session.logout_at.isoformat() if user_session.logout_at else None,
                "ended_reason": user_session.ended_reason,
            }
            for user_session in sessions
        ],
        "events": events,
    }


@router.get("/team")
async def list_team(auth: AuthContext = Depends(require_permission("team:manage"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        creator = aliased(User)
        approver = aliased(User)
        deactivator = aliased(User)
        rows = (
            await session.execute(
                select(User, creator, approver, deactivator)
                .outerjoin(creator, User.created_by == creator.id)
                .outerjoin(approver, User.approved_by == approver.id)
                .outerjoin(deactivator, User.deactivated_by == deactivator.id)
                .where(User.role != "API_KEY", User.status.in_(("ACTIVE", "SUSPENDED")))
                .order_by(User.email.asc())
            )
        ).all()
        return [
            _team_member_payload(member, created_by, deactivated_by, approved_by)
            for member, created_by, approved_by, deactivated_by in rows
        ]


@router.post("/team", status_code=status.HTTP_201_CREATED)
async def invite_team_member(
    payload: TeamInviteRequest,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    if payload.role == "TENANT_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Super Admin can create a Tenant Admin",
        )
    async with tenant_session(auth.tenant_id) as session:
        u = User(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            email=payload.email.strip().lower(),
            full_name=payload.full_name.strip(),
            password_hash=hash_password(payload.password),
            role=payload.role,
            mfa_enabled=False,
            is_active=True,
            created_by=auth.user_id,
        )
        session.add(u)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="TEAM_MEMBER_ADDED",
            target_type="USER",
            target_id=u.id,
            payload={"email": u.email, "role": u.role},
        )
        creator = await session.get(User, auth.user_id)
        return _team_member_payload(u, creator, None)


@router.get("/team/{member_id}")
async def get_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        creator = aliased(User)
        approver = aliased(User)
        deactivator = aliased(User)
        row = (
            await session.execute(
                select(User, creator, approver, deactivator)
                .outerjoin(creator, User.created_by == creator.id)
                .outerjoin(approver, User.approved_by == approver.id)
                .outerjoin(deactivator, User.deactivated_by == deactivator.id)
                .where(
                    User.id == member_id,
                    User.tenant_id == auth.tenant_id,
                    User.role != "API_KEY",
                )
            )
        ).one_or_none()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        member, created_by, approved_by, deactivated_by = row
        return await _team_member_detail_payload(
            session, member, created_by, deactivated_by, auth.tenant_id, approved_by
        )


@router.post("/team/{member_id}/deactivate")
async def deactivate_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    if member_id == auth.user_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account")

    async with tenant_session(auth.tenant_id) as session:
        await session.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:tenant_id))"),
            {"tenant_id": str(auth.tenant_id)},
        )
        member = (
            await session.execute(
                select(User)
                .where(
                    User.id == member_id,
                    User.tenant_id == auth.tenant_id,
                    User.role != "API_KEY",
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        if member.role == "TENANT_ADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Super Admin can deactivate a Tenant Admin",
            )

        if member.is_active:
            now = datetime.now(timezone.utc)
            member.is_active = False
            member.deactivated_at = now
            member.deactivated_by = auth.user_id
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.user_id == member_id,
                    UserSession.tenant_id == auth.tenant_id,
                    UserSession.logout_at.is_(None),
                )
                .values(logout_at=now, ended_reason="DEACTIVATED")
            )
            await append_audit_log(
                session,
                tenant_id=auth.tenant_id,
                actor_id=auth.user_id,
                action="TEAM_MEMBER_DEACTIVATED",
                target_type="USER",
                target_id=member.id,
                payload={"email": member.email, "role": member.role},
            )

        creator = await session.get(User, member.created_by) if member.created_by else None
        approver = await session.get(User, member.approved_by) if member.approved_by else None
        deactivator = await session.get(User, member.deactivated_by) if member.deactivated_by else None
        return await _team_member_detail_payload(
            session, member, creator, deactivator, auth.tenant_id, approver
        )


@router.post("/team/{member_id}/reactivate")
async def reactivate_team_member(
    member_id: UUID,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    async with tenant_session(auth.tenant_id) as session:
        await session.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:tenant_id))"),
            {"tenant_id": str(auth.tenant_id)},
        )
        member = (
            await session.execute(
                select(User)
                .where(
                    User.id == member_id,
                    User.tenant_id == auth.tenant_id,
                    User.role != "API_KEY",
                )
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team member not found")
        if member.role == "TENANT_ADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only a Super Admin can reactivate a Tenant Admin",
            )

        if not member.is_active:
            member.is_active = True
            await append_audit_log(
                session,
                tenant_id=auth.tenant_id,
                actor_id=auth.user_id,
                action="TEAM_MEMBER_REACTIVATED",
                target_type="USER",
                target_id=member.id,
                payload={"email": member.email, "role": member.role},
            )

        creator = await session.get(User, member.created_by) if member.created_by else None
        approver = await session.get(User, member.approved_by) if member.approved_by else None
        deactivator = await session.get(User, member.deactivated_by) if member.deactivated_by else None
        return await _team_member_detail_payload(
            session, member, creator, deactivator, auth.tenant_id, approver
        )


@router.get("/policies")
async def list_policies(auth: AuthContext = Depends(require_permission("rules:manage"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        rows = (
            await session.execute(select(CompliancePolicy).order_by(CompliancePolicy.version.desc()))
        ).scalars().all()
        return [
            {
                "id": str(p.id),
                "version": p.version,
                "equity_threshold_pct": float(p.equity_threshold_pct),
                "high_risk_threshold_pct": float(p.high_risk_threshold_pct),
                "shell_edd_cutoff": p.shell_edd_cutoff,
                "auto_approve_conf": float(p.auto_approve_conf),
                "enable_smo_fallback": p.enable_smo_fallback,
                "created_at": p.created_at.isoformat(),
            }
            for p in rows
        ]


@router.post("/policies", status_code=status.HTTP_201_CREATED)
async def publish_policy_version(
    payload: PolicyCreateRequest,
    auth: AuthContext = Depends(require_permission("rules:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        max_ver = (await session.execute(select(func.coalesce(func.max(CompliancePolicy.version), 0)))).scalar_one()
        pol = CompliancePolicy(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            version=int(max_ver) + 1,
            equity_threshold_pct=payload.equity_threshold_pct,
            high_risk_threshold_pct=payload.high_risk_threshold_pct,
            shell_edd_cutoff=payload.shell_edd_cutoff,
            auto_approve_conf=payload.auto_approve_conf,
            enable_smo_fallback=payload.enable_smo_fallback,
            heuristic_weights=payload.heuristic_weights,
            created_by=auth.user_id,
        )
        session.add(pol)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="POLICY_PUBLISHED",
            target_type="COMPLIANCE_POLICY",
            target_id=pol.id,
            payload={"version": pol.version, "equity_threshold_pct": payload.equity_threshold_pct},
        )
        return {
            "id": str(pol.id),
            "version": pol.version,
            "equity_threshold_pct": float(pol.equity_threshold_pct),
            "high_risk_threshold_pct": float(pol.high_risk_threshold_pct),
            "shell_edd_cutoff": pol.shell_edd_cutoff,
            "auto_approve_conf": float(pol.auto_approve_conf),
            "enable_smo_fallback": pol.enable_smo_fallback,
        }


@router.get("/api-keys")
async def list_api_keys(auth: AuthContext = Depends(require_permission("apikeys:manage"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        keys = (
            await session.execute(select(User).where(User.role == "API_KEY"))
        ).scalars().all()
        return [
            {"id": str(k.id), "label": k.full_name, "identifier": k.email, "is_active": k.is_active}
            for k in keys
        ]


@router.post("/api-keys", status_code=status.HTTP_201_CREATED)
async def create_api_key(
    payload: ApiKeyCreateRequest,
    auth: AuthContext = Depends(require_permission("apikeys:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    raw_key = f"ubo_live_{secrets.token_urlsafe(24)}"
    key_id = uuid4()
    async with tenant_session(auth.tenant_id) as session:
        api_user = User(
            id=key_id,
            tenant_id=auth.tenant_id,
            email=f"apikey+{key_id}@ubo.local",
            full_name=payload.label.strip(),
            password_hash=hash_password(raw_key),
            role="API_KEY",
            mfa_enabled=False,
            is_active=True,
        )
        session.add(api_user)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="API_KEY_ISSUED",
            target_type="USER",
            target_id=key_id,
            payload={"label": payload.label.strip()},
        )
        return {"id": str(key_id), "label": api_user.full_name, "raw_api_key": raw_key, "is_active": True}


@router.delete("/api-keys/{key_id}")
async def revoke_api_key(
    key_id: UUID,
    auth: AuthContext = Depends(require_permission("apikeys:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        api_user = (
            await session.execute(select(User).where(User.id == key_id, User.role == "API_KEY"))
        ).scalar_one_or_none()
        if not api_user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-5003: API key not found")
        api_user.is_active = False
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="API_KEY_REVOKED",
            target_type="USER",
            target_id=key_id,
            payload={"label": api_user.full_name},
        )
        return {"id": str(key_id), "is_active": False}


def _onboarding_request_out(user: User, tenant_name: str | None = None, tenant_slug: str | None = None) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "requested_role": user.role,
        "status": user.status,
        "note": user.onboarding_note,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "tenant_id": str(user.tenant_id) if user.tenant_id else None,
        "tenant_name": tenant_name,
        "tenant_slug": tenant_slug,
    }


@router.get("/onboarding-requests")
async def list_onboarding_requests(
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        rows = (
            await session.execute(
                select(User)
                .where(
                    User.tenant_id == auth.tenant_id,
                    User.status == "PENDING_APPROVAL",
                )
                .order_by(User.created_at.desc())
            )
        ).scalars().all()
        return [_onboarding_request_out(u) for u in rows]


@router.post("/onboarding-requests/{user_id}/approve")
async def approve_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id == auth.tenant_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        if member.role in ("SUPER_ADMIN", "TENANT_ADMIN"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot approve privileged role via onboarding")
        member.status = "ACTIVE"
        member.is_active = True
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_APPROVED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member)


@router.post("/onboarding-requests/{user_id}/reject")
async def reject_onboarding_request(
    user_id: UUID,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        member = (
            await session.execute(
                select(User)
                .where(User.id == user_id, User.tenant_id == auth.tenant_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Onboarding request not found")
        member.status = "REJECTED"
        member.is_active = False
        member.approved_by = auth.user_id
        member.approved_at = datetime.now(timezone.utc)
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="USER_ONBOARDING_REJECTED",
            target_type="USER",
            target_id=member.id,
            payload={"email": member.email, "role": member.role},
        )
        return _onboarding_request_out(member)

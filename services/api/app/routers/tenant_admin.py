import secrets
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from app.auth.rbac import AuthContext, require_permission
from app.auth.security import hash_password
from app.db.models import CompliancePolicy, User
from app.db.session import tenant_session
from app.services.audit_service import append_audit_log

router = APIRouter(prefix="/v1/admin", tags=["tenant-admin"])


class TeamInviteRequest(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    full_name: str = Field(min_length=2, max_length=120)
    role: Literal["TENANT_ADMIN", "MLRO", "ANALYST", "AUDITOR", "VIEWER"]
    password: str = Field(min_length=10, max_length=128)


class PolicyCreateRequest(BaseModel):
    equity_threshold_pct: float = Field(default=25.0, ge=1.0, le=100.0)
    high_risk_threshold_pct: float = Field(default=10.0, ge=1.0, le=100.0)
    shell_edd_cutoff: int = Field(default=60, ge=10, le=100)
    auto_approve_conf: float = Field(default=0.90, ge=0.50, le=1.00)
    enable_smo_fallback: bool = True
    heuristic_weights: dict = Field(default_factory=dict)


class ApiKeyCreateRequest(BaseModel):
    label: str = Field(min_length=2, max_length=80)


@router.get("/team")
async def list_team(auth: AuthContext = Depends(require_permission("team:manage"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        users = (
            await session.execute(
                select(User).where(User.role != "API_KEY").order_by(User.email.asc())
            )
        ).scalars().all()
        return [
            {
                "id": str(u.id),
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "mfa_enabled": u.mfa_enabled,
                "is_active": u.is_active,
            }
            for u in users
        ]


@router.post("/team", status_code=status.HTTP_201_CREATED)
async def invite_team_member(
    payload: TeamInviteRequest,
    auth: AuthContext = Depends(require_permission("team:manage")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        u = User(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            email=payload.email.strip().lower(),
            full_name=payload.full_name.strip(),
            password_hash=hash_password(payload.password),
            role=payload.role,
            mfa_enabled=True,
            is_active=True,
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
        return {"id": str(u.id), "email": u.email, "full_name": u.full_name, "role": u.role}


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

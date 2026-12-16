from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.auth.rbac import AuthContext, require_permission
from app.db.models import CompliancePolicy, Tenant
from app.db.session import super_admin_session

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

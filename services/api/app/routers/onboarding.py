from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, text

from app.auth.security import hash_password
from app.auth.validation import EMAIL_PATTERN, validate_bcrypt_password
from app.db.models import Tenant, User
from app.db.session import AsyncSessionLocal, set_rls_tenant
from app.services.audit_service import append_audit_log

router = APIRouter(prefix="/v1/onboarding", tags=["onboarding"])

ALLOWED_ONBOARDING_ROLES = ("ANALYST", "MLRO", "AUDITOR", "VIEWER")

ROLE_DESCRIPTIONS = {
    "ANALYST": "Verify entities, upload cap tables, propose UBO & EDD decisions",
    "MLRO": "Approve or reject 4-Eyes EDD cases, unmask PII, manage whitelists",
    "AUDITOR": "Read entities & cases, inspect and export SHA-256 audit logs",
    "VIEWER": "Read-only access to tracked entities and verification cases",
}


class OnboardingRequestPayload(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160, pattern=EMAIL_PATTERN)
    password: str = Field(min_length=10, max_length=128)
    requested_role: str = Field(min_length=2, max_length=32)
    note: str | None = Field(default=None, max_length=400)
    tenant_id: UUID | None = None

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        return validate_bcrypt_password(value)


@router.get("/options")
async def get_onboarding_options():
    """Return allowed non-admin roles and active workspaces for public onboarding."""
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            tenants = (
                await session.execute(
                    select(Tenant)
                    .where(Tenant.status == "ACTIVE")
                    .order_by(Tenant.created_at.asc())
                )
            ).scalars().all()
    return {
        "roles": [
            {"code": role, "description": ROLE_DESCRIPTIONS[role]}
            for role in ALLOWED_ONBOARDING_ROLES
        ],
        "tenants": [
            {"id": str(t.id), "name": t.name, "slug": t.slug}
            for t in tenants
        ],
    }


@router.post("/request", status_code=status.HTTP_201_CREATED)
async def submit_onboarding_request(payload: OnboardingRequestPayload):
    """Create a PENDING_APPROVAL non-admin user; login stays blocked until Admin/Super-Admin approval."""
    requested_role = payload.requested_role.strip().upper()
    if requested_role not in ALLOWED_ONBOARDING_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "UBO-1007",
                "message": "Only non-admin roles (ANALYST, MLRO, AUDITOR, VIEWER) may be requested.",
            },
        )

    email = payload.email.strip().lower()
    full_name = payload.full_name.strip()
    note = payload.note.strip() if payload.note and payload.note.strip() else None

    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))

            existing_user = (
                await session.execute(select(User.id).where(User.email.ilike(email)))
            ).scalar_one_or_none()
            if existing_user is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "UBO-5004", "message": "An account with this email already exists."},
                )

            tenant = None
            if payload.tenant_id is not None:
                tenant = (
                    await session.execute(
                        select(Tenant).where(Tenant.id == payload.tenant_id, Tenant.status == "ACTIVE")
                    )
                ).scalar_one_or_none()
            else:
                tenant = (
                    await session.execute(
                        select(Tenant)
                        .where(Tenant.status == "ACTIVE")
                        .order_by(Tenant.created_at.asc())
                    )
                ).scalars().first()

            if tenant is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "UBO-5002", "message": "No active organization workspace found."},
                )

            await set_rls_tenant(session, tenant.id)

            user_id = uuid4()
            new_user = User(
                id=user_id,
                tenant_id=tenant.id,
                email=email,
                full_name=full_name,
                password_hash=hash_password(payload.password),
                role=requested_role,
                status="PENDING_APPROVAL",
                onboarding_note=note,
                mfa_enabled=False,
                is_active=False,
                created_at=datetime.now(timezone.utc),
            )
            session.add(new_user)
            await session.flush()

            await append_audit_log(
                session,
                tenant_id=tenant.id,
                actor_id=user_id,
                action="USER_ONBOARDING_REQUESTED",
                target_type="USER",
                target_id=user_id,
                payload={
                    "email": email,
                    "full_name": full_name,
                    "requested_role": requested_role,
                    "note": note,
                },
            )

    return {
        "id": str(user_id),
        "email": email,
        "full_name": full_name,
        "requested_role": requested_role,
        "status": "PENDING_APPROVAL",
        "tenant_name": tenant.name,
        "message": (
            f"Your onboarding request for the {requested_role} role has been submitted. "
            "Once an Admin or Super-Admin approves your account, you will be able to log in."
        ),
    }

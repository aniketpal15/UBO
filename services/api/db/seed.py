import asyncio
import re
from uuid import UUID

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.auth.security import hash_password
from app.auth.validation import validate_bcrypt_password
from app.core.config import settings
from app.db.models import CompliancePolicy, Tenant, User

_SLUG_PATTERN = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


async def _find_user(session: AsyncSession, email: str) -> User | None:
    users = (
        await session.execute(
            select(User).where(func.lower(User.email) == email).limit(2)
        )
    ).scalars().all()
    if len(users) > 1:
        raise RuntimeError(f"Multiple accounts found for configured bootstrap email: {email}")
    return users[0] if users else None


def _password_hash(password: str, setting_name: str) -> str:
    if not password:
        raise RuntimeError(f"Set {setting_name} before creating its bootstrap account")
    return hash_password(validate_bcrypt_password(password))


def _validate_existing_bootstrap_identity(
    user: User,
    *,
    expected_role: str,
    expected_tenant_id: UUID | None,
    setting_name: str,
) -> None:
    if user.role != expected_role or user.tenant_id != expected_tenant_id:
        raise RuntimeError(
            f"{setting_name} matches an account with an unexpected role or tenant; "
            "refusing to promote or move it"
        )


async def seed() -> None:
    super_admin_email = settings.BOOTSTRAP_SUPER_ADMIN_EMAIL.strip().lower()
    tenant_admin_email = settings.BOOTSTRAP_TENANT_ADMIN_EMAIL.strip().lower()
    tenant_name = settings.BOOTSTRAP_TENANT_NAME.strip()
    tenant_slug = settings.BOOTSTRAP_TENANT_SLUG.strip().lower()

    if not super_admin_email or not tenant_name or not _SLUG_PATTERN.fullmatch(tenant_slug):
        raise RuntimeError(
            "Set BOOTSTRAP_SUPER_ADMIN_EMAIL, BOOTSTRAP_TENANT_NAME, and a valid "
            "BOOTSTRAP_TENANT_SLUG before seeding"
        )
    if settings.BOOTSTRAP_TENANT_ADMIN_PASSWORD and not tenant_admin_email:
        raise RuntimeError("Set BOOTSTRAP_TENANT_ADMIN_EMAIL before its password")
    if tenant_admin_email == super_admin_email:
        raise RuntimeError("Super Admin and Tenant Admin must use different email addresses")

    engine = create_async_engine(settings.DATABASE_ADMIN_URL, echo=False)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    try:
        async with session_factory() as session, session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            tenant = (
                await session.execute(select(Tenant).where(Tenant.slug == tenant_slug))
            ).scalar_one_or_none()
            if tenant is None:
                tenant = Tenant(name=tenant_name, slug=tenant_slug)
                session.add(tenant)
                await session.flush()
            elif tenant.name != tenant_name:
                raise RuntimeError("Configured tenant name does not match the existing tenant slug")

            await session.execute(
                text("SELECT set_config('app.current_tenant_id', :tid, true)"),
                {"tid": str(tenant.id)},
            )

            super_admin = await _find_user(session, super_admin_email)
            if super_admin is None:
                super_admin = User(
                    email=super_admin_email,
                    full_name="Super Admin",
                    password_hash=_password_hash(
                        settings.BOOTSTRAP_SUPER_ADMIN_PASSWORD,
                        "BOOTSTRAP_SUPER_ADMIN_PASSWORD",
                    ),
                    role="SUPER_ADMIN",
                    tenant_id=None,
                    mfa_enabled=False,
                    is_active=True,
                )
                session.add(super_admin)
                await session.flush()
            else:
                _validate_existing_bootstrap_identity(
                    super_admin,
                    expected_role="SUPER_ADMIN",
                    expected_tenant_id=None,
                    setting_name="BOOTSTRAP_SUPER_ADMIN_EMAIL",
                )

            tenant_admin_created = False
            if tenant_admin_email:
                tenant_admin = await _find_user(session, tenant_admin_email)
                if tenant_admin is None and settings.BOOTSTRAP_TENANT_ADMIN_PASSWORD:
                    tenant_admin = User(
                        tenant_id=tenant.id,
                        email=tenant_admin_email,
                        full_name="Tenant Admin",
                        password_hash=_password_hash(
                            settings.BOOTSTRAP_TENANT_ADMIN_PASSWORD,
                            "BOOTSTRAP_TENANT_ADMIN_PASSWORD",
                        ),
                        role="TENANT_ADMIN",
                        mfa_enabled=False,
                        is_active=True,
                        created_by=super_admin.id,
                    )
                    session.add(tenant_admin)
                    tenant_admin_created = True
                elif tenant_admin is not None:
                    _validate_existing_bootstrap_identity(
                        tenant_admin,
                        expected_role="TENANT_ADMIN",
                        expected_tenant_id=tenant.id,
                        setting_name="BOOTSTRAP_TENANT_ADMIN_EMAIL",
                    )

            policy_exists = (
                await session.execute(
                    select(CompliancePolicy.id)
                    .where(CompliancePolicy.tenant_id == tenant.id)
                    .limit(1)
                )
            ).scalar_one_or_none()
            if policy_exists is None:
                session.add(
                    CompliancePolicy(
                        tenant_id=tenant.id,
                        version=1,
                        created_by=super_admin.id,
                    )
                )

        status = "created" if tenant_admin_created else "retained or awaiting its password"
        print(f"Bootstrap complete: one tenant, one Super Admin, Tenant Admin {status}.")
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())

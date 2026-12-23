from contextlib import asynccontextmanager
from typing import AsyncGenerator
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def set_rls_tenant(session: AsyncSession, tenant_id: UUID | str | None) -> None:
    """Bind app.current_tenant_id on the active Postgres transaction for RLS."""
    val = str(tenant_id) if tenant_id else ""
    await session.execute(
        text("SELECT set_config('app.current_tenant_id', :tid, true)"),
        {"tid": val},
    )


@asynccontextmanager
async def tenant_session(tenant_id: UUID | str | None = None) -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await set_rls_tenant(session, tenant_id)
            yield session


@asynccontextmanager
async def super_admin_session() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            yield session


async def ensure_user_approval_schema() -> None:
    """Idempotently add approval workflow columns and constraints to users."""
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            await session.execute(
                text(
                    """
                    ALTER TABLE users
                    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE',
                    ADD COLUMN IF NOT EXISTS onboarding_note TEXT,
                    ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES users(id),
                    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ
                    """
                )
            )
            await session.execute(
                text(
                    """
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint WHERE conname = 'ck_users_status'
                        ) THEN
                            ALTER TABLE users
                            ADD CONSTRAINT ck_users_status
                            CHECK (status IN ('PENDING_APPROVAL','ACTIVE','REJECTED','SUSPENDED'));
                        END IF;
                    END $$;
                    """
                )
            )

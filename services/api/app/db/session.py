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

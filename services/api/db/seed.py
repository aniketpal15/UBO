import asyncio
import uuid
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.auth.security import hash_password
from app.auth.validation import validate_bcrypt_password
from app.core.config import settings
from app.db.models import CompliancePolicy, Entity, Tenant, User

TENANT_A_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
TENANT_B_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")


async def seed() -> None:
    admin_engine = create_async_engine(settings.DATABASE_ADMIN_URL, echo=False)
    Session = async_sessionmaker(admin_engine, expire_on_commit=False)

    async with Session() as session:
        async with session.begin():
            existing = await session.execute(select(Tenant).where(Tenant.id == TENANT_A_ID))
            if existing.scalar_one_or_none():
                print("Seed already present.")
                return

            session.add_all([
                Tenant(id=TENANT_A_ID, name="Alpha Bank AG", slug="alpha-bank", tier="ENTERPRISE", residency_region="EU"),
                Tenant(id=TENANT_B_ID, name="Beta FinTech Ltd", slug="beta-fintech", tier="GROWTH", residency_region="UK"),
            ])
            await session.flush()

            seed_password = settings.SEED_DEFAULT_PASSWORD
            if not seed_password:
                raise RuntimeError("Set SEED_DEFAULT_PASSWORD before creating demo accounts")
            pw = hash_password(validate_bcrypt_password(seed_password))
            users = [
                User(tenant_id=None, email="superadmin@ubo.local", full_name="Platform Super Admin", password_hash=pw, role="SUPER_ADMIN", mfa_enabled=False),
                User(tenant_id=TENANT_A_ID, email="admin@alpha.local", full_name="Alpha Tenant Admin", password_hash=pw, role="TENANT_ADMIN", mfa_enabled=False),
                User(tenant_id=TENANT_A_ID, email="mlro@alpha.local", full_name="Alpha MLRO", password_hash=pw, role="MLRO", mfa_enabled=False),
                User(tenant_id=TENANT_A_ID, email="analyst@alpha.local", full_name="Alpha Analyst", password_hash=pw, role="ANALYST", mfa_enabled=False),
                User(tenant_id=TENANT_A_ID, email="auditor@alpha.local", full_name="Alpha Auditor", password_hash=pw, role="AUDITOR", mfa_enabled=False),
                User(tenant_id=TENANT_A_ID, email="viewer@alpha.local", full_name="Alpha Viewer", password_hash=pw, role="VIEWER", mfa_enabled=False),
                User(tenant_id=TENANT_B_ID, email="analyst@beta.local", full_name="Beta Analyst", password_hash=pw, role="ANALYST", mfa_enabled=False),
            ]
            session.add_all(users)
            await session.flush()

            admin_alpha = users[1]
            session.add(CompliancePolicy(tenant_id=TENANT_A_ID, version=1, created_by=admin_alpha.id))
            session.add_all([
                Entity(
                    tenant_id=TENANT_A_ID,
                    neo4j_node_id="le_alpha_01",
                    legal_name="Nordic Maritime Holdings S.A.",
                    normalized_name="NORDIC MARITIME HOLDINGS",
                    entity_type="CORP_PRIV",
                    jurisdiction_code="LU",
                    reg_number="B218940",
                    risk_tier="MEDIUM",
                ),
                Entity(
                    tenant_id=TENANT_B_ID,
                    neo4j_node_id="le_beta_01",
                    legal_name="Thames Payments Limited",
                    normalized_name="THAMES PAYMENTS",
                    entity_type="CORP_PRIV",
                    jurisdiction_code="GB",
                    reg_number="12948211",
                    risk_tier="LOW",
                ),
            ])
            print("Seeded 2 tenants, 6 RBAC users, policy v1, and 2 isolated entities.")

    await admin_engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())

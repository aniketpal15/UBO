"""Allow revocable sessions for tenantless platform accounts.

Revision ID: 0005_global_sessions
Revises: 0004_team_sessions
Create Date: 2026-12-21
"""
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005_global_sessions"
down_revision = "0004_team_sessions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "user_sessions",
        "tenant_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True,
    )


def downgrade() -> None:
    op.execute("DELETE FROM user_sessions WHERE tenant_id IS NULL")
    op.alter_column(
        "user_sessions",
        "tenant_id",
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False,
    )

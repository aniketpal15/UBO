"""Disable MFA for accounts without a provisioned TOTP secret.

Revision ID: 0006_unprovisioned_mfa
Revises: 0005_global_sessions
Create Date: 2026-12-22
"""
import sqlalchemy as sa
from alembic import op

revision = "0006_unprovisioned_mfa"
down_revision = "0005_global_sessions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE users SET mfa_enabled = FALSE WHERE mfa_enabled AND totp_secret IS NULL")
    op.alter_column(
        "users",
        "mfa_enabled",
        existing_type=sa.Boolean(),
        server_default=sa.text("false"),
    )


def downgrade() -> None:
    raise RuntimeError("Cannot safely restore MFA without provisioned TOTP secrets")

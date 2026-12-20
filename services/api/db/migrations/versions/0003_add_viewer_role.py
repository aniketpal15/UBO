"""Add VIEWER role to users.role check constraint.

Revision ID: 0003_add_viewer_role
Revises: 0002_fix_users_rls_policy
Create Date: 2026-12-20
"""
from alembic import op

revision = "0003_add_viewer_role"
down_revision = "0002_fix_users_rls_policy"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_users_role", "users", type_="check")
    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('SUPER_ADMIN','TENANT_ADMIN','MLRO','ANALYST','AUDITOR','VIEWER','API_KEY')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_users_role", "users", type_="check")
    op.create_check_constraint(
        "ck_users_role",
        "users",
        "role IN ('SUPER_ADMIN','TENANT_ADMIN','MLRO','ANALYST','AUDITOR','API_KEY')",
    )

"""Use explicit CASE in users RLS policy to avoid casting SUPER_ADMIN to uuid.

Revision ID: 0002_fix_users_rls_policy
Revises: 0001_initial_schema_rls
Create Date: 2026-12-13
"""
from alembic import op

revision = "0002_fix_users_rls_policy"
down_revision = "0001_initial_schema_rls"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("DROP POLICY IF EXISTS tenant_isolation_users ON users;")
    op.execute(
        "CREATE POLICY tenant_isolation_users ON users "
        "USING (CASE "
        "WHEN current_setting('app.is_super_admin', true) = 'true' THEN true "
        "ELSE tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid "
        "END);"
    )


def downgrade() -> None:
    op.execute("DROP POLICY IF EXISTS tenant_isolation_users ON users;")
    op.execute(
        "CREATE POLICY tenant_isolation_users ON users "
        "USING (current_setting('app.current_tenant_id', true) = 'SUPER_ADMIN' "
        "OR tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);"
    )

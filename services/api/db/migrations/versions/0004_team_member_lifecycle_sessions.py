"""Track team-member lifecycle metadata and login sessions.

Revision ID: 0004_team_sessions
Revises: 0003_add_viewer_role
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_team_sessions"
down_revision = "0003_add_viewer_role"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("created_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "users",
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column("users", sa.Column("deactivated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "users",
        sa.Column("deactivated_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key("fk_users_created_by_users", "users", "users", ["created_by"], ["id"])
    op.create_foreign_key("fk_users_deactivated_by_users", "users", "users", ["deactivated_by"], ["id"])

    op.execute(
        """
        UPDATE users AS u
        SET created_at = member_creation.created_at,
            created_by = member_creation.actor_id
        FROM (
            SELECT DISTINCT ON (target_id) target_id, actor_id, created_at
            FROM audit_logs
            WHERE action = 'TEAM_MEMBER_ADDED' AND target_type = 'USER'
            ORDER BY target_id, created_at ASC
        ) AS member_creation
        WHERE u.id = member_creation.target_id
        """
    )
    op.alter_column("users", "created_at", server_default=sa.text("now()"))

    op.create_table(
        "user_sessions",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("login_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("logout_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_reason", sa.Text(), nullable=True),
    )
    op.create_index(
        "ix_user_sessions_tenant_user_login",
        "user_sessions",
        ["tenant_id", "user_id", "login_at"],
    )
    op.execute("ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE user_sessions FORCE ROW LEVEL SECURITY;")
    op.execute(
        "CREATE POLICY tenant_isolation_user_sessions ON user_sessions "
        "USING (current_setting('app.is_super_admin', true) = 'true' "
        "OR tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid) "
        "WITH CHECK (current_setting('app.is_super_admin', true) = 'true' "
        "OR tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);"
    )
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON user_sessions TO ubo_app;")


def downgrade() -> None:
    op.drop_table("user_sessions")
    op.drop_constraint("fk_users_created_by_users", "users", type_="foreignkey")
    op.drop_constraint("fk_users_deactivated_by_users", "users", type_="foreignkey")
    op.drop_column("users", "created_at")
    op.drop_column("users", "created_by")
    op.drop_column("users", "deactivated_at")
    op.drop_column("users", "deactivated_by")

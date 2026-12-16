"""Initial 11 core tables, pg_trgm index, and strict PostgreSQL RLS policies.

Revision ID: 0001_initial_schema_rls
Revises: None
Create Date: 2026-12-13
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial_schema_rls"
down_revision = None
branch_labels = None
depends_on = None

TENANT_SCOPED_TABLES = [
    "compliance_policies",
    "entities",
    "natural_persons",
    "verification_cases",
    "documents",
    "recommendations",
    "screening_hits",
    "monitoring_subscriptions",
    "audit_logs",
]


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")

    op.create_table(
        "tenants",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False, unique=True),
        sa.Column("tier", sa.Text(), nullable=False, server_default="STARTER"),
        sa.Column("status", sa.Text(), nullable=False, server_default="ACTIVE"),
        sa.Column("residency_region", sa.Text(), nullable=False, server_default="EU"),
        sa.Column("policy_preset", sa.Text(), nullable=False, server_default="FATF_GLOBAL"),
        sa.Column("monthly_api_quota", sa.Integer(), nullable=False, server_default="10000"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint("tier IN ('STARTER','GROWTH','ENTERPRISE')", name="ck_tenants_tier"),
        sa.CheckConstraint("status IN ('ACTIVE','SUSPENDED','OFFBOARDED')", name="ck_tenants_status"),
        sa.CheckConstraint("residency_region IN ('EU','US','UK')", name="ck_tenants_region"),
    )

    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=True),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("totp_secret", sa.Text(), nullable=True),
        sa.Column("sso_subject", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("tenant_id", "email", name="uq_users_tenant_email"),
        sa.CheckConstraint("role IN ('SUPER_ADMIN','TENANT_ADMIN','MLRO','ANALYST','AUDITOR','API_KEY')", name="ck_users_role"),
    )

    op.create_table(
        "compliance_policies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("equity_threshold_pct", sa.Numeric(5, 2), nullable=False, server_default="25.00"),
        sa.Column("high_risk_threshold_pct", sa.Numeric(5, 2), nullable=False, server_default="10.00"),
        sa.Column("shell_edd_cutoff", sa.Integer(), nullable=False, server_default="60"),
        sa.Column("auto_approve_conf", sa.Numeric(3, 2), nullable=False, server_default="0.90"),
        sa.Column("enable_smo_fallback", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("heuristic_weights", postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("tenant_id", "version", name="uq_policy_tenant_version"),
    )

    op.create_table(
        "entities",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("neo4j_node_id", sa.Text(), nullable=False),
        sa.Column("legal_name", sa.Text(), nullable=False),
        sa.Column("normalized_name", sa.Text(), nullable=False),
        sa.Column("entity_type", sa.Text(), nullable=False),
        sa.Column("jurisdiction_code", sa.String(2), nullable=False),
        sa.Column("reg_number", sa.Text(), nullable=True),
        sa.Column("lei_code", sa.String(20), nullable=True),
        sa.Column("risk_tier", sa.Text(), nullable=False, server_default="MEDIUM"),
        sa.Column("shell_score", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.Text(), nullable=False, server_default="PENDING_INGESTION"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint("risk_tier IN ('LOW','MEDIUM','HIGH','CRITICAL')", name="ck_entities_risk"),
    )
    op.execute("CREATE INDEX idx_entities_legal_name_trgm ON entities USING gin (legal_name gin_trgm_ops);")

    op.create_table(
        "natural_persons",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("neo4j_node_id", sa.Text(), nullable=False),
        sa.Column("full_name_enc", sa.LargeBinary(), nullable=False),
        sa.Column("dob_enc", sa.LargeBinary(), nullable=True),
        sa.Column("nationality_code", sa.String(2), nullable=True),
        sa.Column("id_doc_hash", sa.String(64), nullable=True),
        sa.Column("is_pep", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_sanctioned", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )

    op.create_table(
        "verification_cases",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("entities.id"), nullable=False),
        sa.Column("policy_version_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("compliance_policies.id"), nullable=False),
        sa.Column("case_type", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default="OPEN"),
        sa.Column("maker_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("checker_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("decision_rationale", sa.Text(), nullable=True),
        sa.Column("sla_due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("case_type IN ('ONBOARDING','DELTA_ALERT','EDD')", name="ck_cases_type"),
        sa.CheckConstraint("status IN ('OPEN','MAKER_PROPOSED','APPROVED','REJECTED')", name="ck_cases_status"),
    )

    op.create_table(
        "documents",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("entities.id"), nullable=False),
        sa.Column("doc_type", sa.Text(), nullable=False),
        sa.Column("s3_object_key", sa.Text(), nullable=False),
        sa.Column("sha256_checksum", sa.String(64), nullable=False),
        sa.Column("ocr_status", sa.Text(), nullable=False, server_default="QUEUED"),
        sa.Column("extracted_json", postgresql.JSONB(), nullable=True),
        sa.Column("min_confidence", sa.Numeric(3, 2), nullable=True),
    )

    op.create_table(
        "recommendations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("entities.id"), nullable=False),
        sa.Column("rec_type", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Numeric(3, 2), nullable=False),
        sa.Column("suggested_action", sa.Text(), nullable=False),
        sa.Column("explainable_factors", postgresql.JSONB(), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("analyst_action", sa.Text(), nullable=True),
        sa.Column("dismiss_reason", sa.Text(), nullable=True),
    )

    op.create_table(
        "screening_hits",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("subject_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("list_source", sa.Text(), nullable=False),
        sa.Column("match_score", sa.Numeric(5, 2), nullable=False),
        sa.Column("status", sa.Text(), nullable=False, server_default="OPEN"),
        sa.Column("suppressed_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("suppression_expires_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "monitoring_subscriptions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tenants.id"), nullable=False),
        sa.Column("entity_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("entities.id"), nullable=False),
        sa.Column("webhook_url", sa.Text(), nullable=False),
        sa.Column("hmac_secret_enc", sa.LargeBinary(), nullable=False),
        sa.Column("sensitivity", sa.Text(), nullable=False, server_default="STANDARD"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("last_delivery_status", sa.Integer(), nullable=True),
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("tenant_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("action", sa.Text(), nullable=False),
        sa.Column("target_type", sa.Text(), nullable=False),
        sa.Column("target_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("prev_hash", sa.String(64), nullable=False),
        sa.Column("entry_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )

    # Enable & force Row-Level Security on all tenant-scoped tables
    for tbl in TENANT_SCOPED_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
        op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
        op.execute(
            f"CREATE POLICY tenant_isolation_{tbl} ON {tbl} "
            f"USING (tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid) "
            f"WITH CHECK (tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);"
        )

    # Users table allows NULL tenant_id for SUPER_ADMIN or exact tenant_id match
    op.execute("ALTER TABLE users ENABLE ROW LEVEL SECURITY;")
    op.execute("ALTER TABLE users FORCE ROW LEVEL SECURITY;")
    op.execute(
        "CREATE POLICY tenant_isolation_users ON users "
        "USING (current_setting('app.current_tenant_id', true) = 'SUPER_ADMIN' "
        "OR tenant_id = nullif(current_setting('app.current_tenant_id', true), '')::uuid);"
    )

    # Ensure ubo_app role can query/insert/update/delete on all tables & sequences
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ubo_app;")
    op.execute("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ubo_app;")


def downgrade() -> None:
    for tbl in reversed(TENANT_SCOPED_TABLES):
        op.drop_table(tbl)
    op.drop_table("users")
    op.drop_table("tenants")

from uuid import UUID, uuid4

import pytest

from app.db.models import User
from db.seed import _validate_existing_bootstrap_identity


def _account(role: str, tenant_id: UUID | None) -> User:
    return User(
        email="bootstrap@example.com",
        full_name="Bootstrap account",
        password_hash="unused",
        role=role,
        tenant_id=tenant_id,
        is_active=False,
    )


def test_existing_global_super_admin_is_retained_without_reactivation():
    account = _account("SUPER_ADMIN", None)

    _validate_existing_bootstrap_identity(
        account,
        expected_role="SUPER_ADMIN",
        expected_tenant_id=None,
        setting_name="BOOTSTRAP_SUPER_ADMIN_EMAIL",
    )

    assert account.is_active is False


def test_bootstrap_refuses_to_promote_existing_tenant_account():
    account = _account("ANALYST", uuid4())

    with pytest.raises(RuntimeError, match="refusing to promote or move it"):
        _validate_existing_bootstrap_identity(
            account,
            expected_role="SUPER_ADMIN",
            expected_tenant_id=None,
            setting_name="BOOTSTRAP_SUPER_ADMIN_EMAIL",
        )


def test_bootstrap_refuses_to_move_tenant_admin_between_tenants():
    configured_tenant_id = uuid4()
    account = _account("TENANT_ADMIN", uuid4())

    with pytest.raises(RuntimeError, match="refusing to promote or move it"):
        _validate_existing_bootstrap_identity(
            account,
            expected_role="TENANT_ADMIN",
            expected_tenant_id=configured_tenant_id,
            setting_name="BOOTSTRAP_TENANT_ADMIN_EMAIL",
        )

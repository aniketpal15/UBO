import uuid

import pyotp
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.crypto import encrypt_pii
from app.core.config import settings
from app.db.models import User
from app.db.session import super_admin_session
from app.main import app
from app.routers.auth import _load_totp_secret


def test_totp_secret_is_encrypted_and_bound_to_user_id():
    user_id = uuid.uuid4()
    secret = pyotp.random_base32()
    encrypted_secret = encrypt_pii(secret, aad=f"totp:{user_id}")
    user = User(id=user_id, totp_secret=encrypted_secret)

    assert encrypted_secret != secret
    assert _load_totp_secret(user) == secret

    user.id = uuid.uuid4()
    with pytest.raises(ValueError):
        _load_totp_secret(user)


@pytest.mark.asyncio
async def test_mfa_enrollment_encrypts_secret_and_gates_login():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin_login = await client.post(
            "/v1/auth/login",
            json={"email": "superadmin@ubo.local", "password": settings.SEED_DEFAULT_PASSWORD},
        )
        assert admin_login.status_code == 200, admin_login.text
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        tenants_response = await client.get("/v1/super-admin/tenants", headers=admin_headers)
        assert tenants_response.status_code == 200, tenants_response.text
        tenants = tenants_response.json()
        assert tenants
        tenant_id = tenants[0]["id"]

        email = f"mfa-enrollment-{uuid.uuid4().hex}@example.test"
        created = await client.post(
            "/v1/super-admin/team",
            headers=admin_headers,
            json={
                "tenant_id": tenant_id,
                "email": email,
                "full_name": "MFA Enrollment Test",
                "role": "ANALYST",
                "password": "MfaMemberPass!2026",
            },
        )
        assert created.status_code == 201, created.text

        member_login = await client.post(
            "/v1/auth/login",
            json={"email": email, "password": "MfaMemberPass!2026"},
        )
        assert member_login.status_code == 200, member_login.text
        member_headers = {"Authorization": f"Bearer {member_login.json()['access_token']}"}

        wrong_password = await client.post(
            "/v1/auth/mfa/setup",
            headers=member_headers,
            json={"current_password": "wrong-password"},
        )
        assert wrong_password.status_code == 401

        setup = await client.post(
            "/v1/auth/mfa/setup",
            headers=member_headers,
            json={"current_password": "MfaMemberPass!2026"},
        )
        assert setup.status_code == 200, setup.text
        secret = setup.json()["secret"]
        assert setup.json()["provisioning_uri"].startswith("otpauth://totp/")

        async with super_admin_session() as db_session:
            user = (
                await db_session.execute(select(User).where(User.email == email))
            ).scalar_one()
            assert user.totp_secret.startswith("v1:")
            assert user.totp_secret != secret

        confirmed = await client.post(
            "/v1/auth/mfa/confirm",
            headers=member_headers,
            json={"code": pyotp.TOTP(secret).now()},
        )
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()["mfa_enabled"] is True

        missing_code = await client.post(
            "/v1/auth/login",
            json={"email": email, "password": "MfaMemberPass!2026"},
        )
        assert missing_code.status_code == 401
        mfa_login = await client.post(
            "/v1/auth/login",
            json={
                "email": email,
                "password": "MfaMemberPass!2026",
                "totp_code": pyotp.TOTP(secret).now(),
            },
        )
        assert mfa_login.status_code == 200, mfa_login.text

        disabled = await client.post(
            "/v1/auth/mfa/disable",
            headers=member_headers,
            json={
                "current_password": "MfaMemberPass!2026",
                "code": pyotp.TOTP(secret).now(),
            },
        )
        assert disabled.status_code == 200, disabled.text
        password_only_login = await client.post(
            "/v1/auth/login",
            json={"email": email, "password": "MfaMemberPass!2026"},
        )
        assert password_only_login.status_code == 200, password_only_login.text

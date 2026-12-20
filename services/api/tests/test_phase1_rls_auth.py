import uuid
import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.auth.rbac import ROLE_PERMISSIONS, enforce_four_eyes
from app.auth.security import decode_token, hash_password, verify_password
from app.db.models import Entity
from app.db.session import tenant_session
from app.main import app
from db.seed import TENANT_A_ID, TENANT_B_ID


@pytest.mark.asyncio
async def test_rls_strict_tenant_isolation():
    """QA-01: Tenant B session querying Tenant A entity must return 0 rows."""
    async with tenant_session(TENANT_A_ID) as s_a:
        res_a = (await s_a.execute(select(Entity))).scalars().all()
        assert len(res_a) >= 1
        assert all(e.tenant_id == TENANT_A_ID for e in res_a)

    async with tenant_session(TENANT_B_ID) as s_b:
        res_b = (await s_b.execute(select(Entity))).scalars().all()
        assert len(res_b) >= 1
        assert all(e.tenant_id == TENANT_B_ID for e in res_b)
        assert not any(e.tenant_id == TENANT_A_ID for e in res_b)

    async with tenant_session(None) as s_empty:
        res_empty = (await s_empty.execute(select(Entity))).scalars().all()
        assert res_empty == []


@pytest.mark.asyncio
async def test_auth_login_refresh_and_me():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.post("/v1/auth/login", json={"email": "analyst@alpha.local", "password": "UboDevPass!2026"})
        assert r.status_code == 200
        data = r.json()
        assert data["role"] == "ANALYST"
        assert data["tenant_id"] == str(TENANT_A_ID)
        assert decode_token(data["access_token"])["sid"]

        me = await client.get("/v1/auth/me", headers={"Authorization": f"Bearer {data['access_token']}"})
        assert me.status_code == 200
        assert me.json()["email"] == "analyst@alpha.local"

        ref = await client.post("/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
        assert ref.status_code == 200
        assert ref.json()["access_token"]


@pytest.mark.asyncio
async def test_super_admin_session_is_revoked_on_logout_and_admin_routes_require_auth():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        login = await client.post(
            "/v1/auth/login",
            json={"email": "superadmin@ubo.local", "password": "UboDevPass!2026"},
        )
        assert login.status_code == 200, login.text
        data = login.json()
        assert data["access_token"]
        assert decode_token(data["access_token"])["sid"]

        unauthenticated = await client.get("/v1/super-admin/tenants")
        assert unauthenticated.status_code == 401
        unauthenticated_team = await client.get("/v1/admin/team")
        assert unauthenticated_team.status_code == 401

        headers = {"Authorization": f"Bearer {data['access_token']}"}
        logout = await client.post("/v1/auth/logout", headers=headers)
        assert logout.status_code == 200

        revoked_access = await client.get("/v1/super-admin/tenants", headers=headers)
        assert revoked_access.status_code == 401
        revoked_refresh = await client.post(
            "/v1/auth/refresh",
            json={"refresh_token": data["refresh_token"]},
        )
        assert revoked_refresh.status_code == 401

        analyst_login = await client.post(
            "/v1/auth/login",
            json={"email": "analyst@alpha.local", "password": "UboDevPass!2026"},
        )
        analyst_headers = {
            "Authorization": f"Bearer {analyst_login.json()['access_token']}"
        }
        forbidden_team = await client.get("/v1/admin/team", headers=analyst_headers)
        assert forbidden_team.status_code == 403


def test_passwords_use_salted_bcrypt_and_reject_truncation():
    password = "Correct-Horse-Battery-Staple-2026"
    first_hash = hash_password(password)
    second_hash = hash_password(password)

    assert first_hash.startswith("$2b$12$")
    assert first_hash != second_hash
    assert verify_password(password, first_hash)
    assert not verify_password("incorrect", first_hash)
    with pytest.raises(ValueError):
        hash_password("x" * 73)


def test_rbac_matrix_and_four_eyes_guard():
    assert "cases:approve" in ROLE_PERMISSIONS["MLRO"]
    assert "cases:approve" not in ROLE_PERMISSIONS["ANALYST"]
    assert "tenants:manage" in ROLE_PERMISSIONS["SUPER_ADMIN"]

    maker_id = uuid.uuid4()
    checker_id = uuid.uuid4()
    enforce_four_eyes(maker_id, checker_id)  # Different users pass

    with pytest.raises(HTTPException) as exc:
        enforce_four_eyes(maker_id, maker_id)
    assert exc.value.status_code == 403
    assert exc.value.detail["code"] == "UBO-1003"

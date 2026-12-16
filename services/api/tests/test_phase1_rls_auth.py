import uuid
import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.auth.rbac import ROLE_PERMISSIONS, enforce_four_eyes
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

        me = await client.get("/v1/auth/me", headers={"Authorization": f"Bearer {data['access_token']}"})
        assert me.status_code == 200
        assert me.json()["email"] == "analyst@alpha.local"

        ref = await client.post("/v1/auth/refresh", json={"refresh_token": data["refresh_token"]})
        assert ref.status_code == 200
        assert ref.json()["access_token"]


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

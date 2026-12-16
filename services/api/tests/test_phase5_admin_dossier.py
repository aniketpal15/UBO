import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post("/v1/auth/login", json={"email": email, "password": "UboDevPass!2026"})
    assert resp.status_code == 200
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_tier1_super_admin_tenants_quotas_and_presets():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_super = await _login(client, "superadmin@ubo.local")
        token_tadmin = await _login(client, "admin@alpha.local")

        # Tenant Admin cannot access Super-Admin endpoints
        deny = await client.get("/v1/super-admin/tenants", headers={"Authorization": f"Bearer {token_tadmin}"})
        assert deny.status_code == 403

        # Super-Admin lists tenants
        lst = await client.get("/v1/super-admin/tenants", headers={"Authorization": f"Bearer {token_super}"})
        assert lst.status_code == 200, lst.text
        tenants = lst.json()
        assert len(tenants) >= 2

        # Super-Admin fetches regulatory presets
        presets = await client.get("/v1/super-admin/presets", headers={"Authorization": f"Bearer {token_super}"})
        assert presets.status_code == 200
        preset_keys = {p["code"] for p in presets.json()}
        assert {"FATF_GLOBAL", "EU_AMLD6", "US_FINCEN_CTA", "UK_ECCTA"}.issubset(preset_keys)

        # Super-Admin updates Alpha Bank quota
        alpha_id = next(t["id"] for t in tenants if t["slug"] == "alpha-bank")
        patch = await client.patch(
            f"/v1/super-admin/tenants/{alpha_id}",
            headers={"Authorization": f"Bearer {token_super}"},
            json={"monthly_api_quota": 50000, "policy_preset": "EU_AMLD6"},
        )
        assert patch.status_code == 200
        assert patch.json()["monthly_api_quota"] == 50000
        assert patch.json()["policy_preset"] == "EU_AMLD6"


@pytest.mark.asyncio
async def test_tier2_tenant_admin_team_policy_studio_and_api_keys():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_tadmin = await _login(client, "admin@alpha.local")
        token_analyst = await _login(client, "analyst@alpha.local")

        # Analyst cannot manage policies
        deny_pol = await client.post(
            "/v1/admin/policies",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"equity_threshold_pct": 10.0, "high_risk_threshold_pct": 5.0, "shell_edd_cutoff": 50},
        )
        assert deny_pol.status_code == 403

        # Tenant Admin lists team (only Alpha Bank users)
        team = await client.get("/v1/admin/team", headers={"Authorization": f"Bearer {token_tadmin}"})
        assert team.status_code == 200
        emails = {u["email"] for u in team.json()}
        assert "analyst@alpha.local" in emails
        assert "analyst@beta.local" not in emails

        # Tenant Admin publishes a new immutable policy version
        pol_resp = await client.post(
            "/v1/admin/policies",
            headers={"Authorization": f"Bearer {token_tadmin}"},
            json={
                "equity_threshold_pct": 10.0,
                "high_risk_threshold_pct": 5.0,
                "shell_edd_cutoff": 50,
                "auto_approve_conf": 0.92,
                "enable_smo_fallback": True,
            },
        )
        assert pol_resp.status_code == 201, pol_resp.text
        assert pol_resp.json()["version"] >= 2
        assert pol_resp.json()["equity_threshold_pct"] == 10.0

        # Tenant Admin issues and revokes an API key
        key_resp = await client.post(
            "/v1/admin/api-keys",
            headers={"Authorization": f"Bearer {token_tadmin}"},
            json={"label": "Core Banking Sync Key"},
        )
        assert key_resp.status_code == 201, key_resp.text
        key_data = key_resp.json()
        assert key_data["raw_api_key"].startswith("ubo_live_")
        key_id = key_data["id"]

        rev = await client.delete(
            f"/v1/admin/api-keys/{key_id}",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert rev.status_code == 200
        assert rev.json()["is_active"] is False


@pytest.mark.asyncio
async def test_regulatory_dossier_json_and_pdf_export():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_analyst = await _login(client, "analyst@alpha.local")
        token_beta = await _login(client, "analyst@beta.local")

        ent_resp = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"legal_name": "Helios Maritime SA", "entity_type": "CORP", "jurisdiction_code": "LU"},
        )
        assert ent_resp.status_code == 201
        ent_id = ent_resp.json()["entity"]["id"]

        # JSON Dossier
        json_dos = await client.get(
            f"/v1/entities/{ent_id}/dossier",
            params={"format": "json"},
            headers={"Authorization": f"Bearer {token_analyst}"},
        )
        assert json_dos.status_code == 200, json_dos.text
        d_body = json_dos.json()
        assert d_body["entity"]["id"] == ent_id
        assert "dossier_sha256" in d_body
        assert "audit_chain" in d_body

        # PDF Dossier
        pdf_dos = await client.get(
            f"/v1/entities/{ent_id}/dossier",
            params={"format": "pdf"},
            headers={"Authorization": f"Bearer {token_analyst}"},
        )
        assert pdf_dos.status_code == 200, pdf_dos.text
        assert pdf_dos.headers["content-type"] == "application/pdf"
        assert pdf_dos.content.startswith(b"%PDF-")

        # RLS: Tenant B cannot export Tenant A's dossier
        rls_dos = await client.get(
            f"/v1/entities/{ent_id}/dossier",
            headers={"Authorization": f"Bearer {token_beta}"},
        )
        assert rls_dos.status_code == 404

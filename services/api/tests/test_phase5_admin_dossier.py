from uuid import uuid4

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
async def test_super_admin_manages_global_team_and_tenant_admin_accounts():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_super = await _login(client, "superadmin@ubo.local")
        token_tadmin = await _login(client, "admin@alpha.local")
        super_headers = {"Authorization": f"Bearer {token_super}"}
        tenant_admin_headers = {"Authorization": f"Bearer {token_tadmin}"}

        tenants = await client.get("/v1/super-admin/tenants", headers=super_headers)
        alpha = next(tenant for tenant in tenants.json() if tenant["slug"] == "alpha-bank")
        other_tenant = next(tenant for tenant in tenants.json() if tenant["id"] != alpha["id"])

        global_team = await client.get("/v1/super-admin/team", headers=super_headers)
        assert global_team.status_code == 200, global_team.text
        assert any(
            member["email"] == "analyst@beta.local"
            and member["tenant_id"] == other_tenant["id"]
            for member in global_team.json()
        )

        member_email = f"super-created-admin-{uuid4().hex}@alpha.local"
        created = await client.post(
            "/v1/super-admin/team",
            headers=super_headers,
            json={
                "tenant_id": alpha["id"],
                "email": member_email,
                "full_name": "Super Created Tenant Admin",
                "role": "TENANT_ADMIN",
                "password": "NewMemberPass!2026",
            },
        )
        assert created.status_code == 201, created.text
        member = created.json()
        assert member["tenant_id"] == alpha["id"]
        assert member["created_by"]["email"] == "superadmin@ubo.local"

        tenant_admin_team = await client.get("/v1/admin/team", headers=tenant_admin_headers)
        assert any(row["id"] == member["id"] for row in tenant_admin_team.json())
        assert (
            await client.post(
                f"/v1/admin/team/{member['id']}/deactivate",
                headers=tenant_admin_headers,
            )
        ).status_code == 403
        assert (
            await client.post(
                f"/v1/admin/team/{member['id']}/reactivate",
                headers=tenant_admin_headers,
            )
        ).status_code == 403

        details = await client.get(
            f"/v1/super-admin/team/{member['id']}",
            headers=super_headers,
        )
        assert details.status_code == 200, details.text
        assert any(event["type"] == "ACCOUNT_CREATED" for event in details.json()["events"])

        deactivated = await client.post(
            f"/v1/super-admin/team/{member['id']}/deactivate",
            headers=super_headers,
        )
        assert deactivated.status_code == 200, deactivated.text
        assert deactivated.json()["is_active"] is False
        assert deactivated.json()["deactivated_by"]["email"] == "superadmin@ubo.local"

        reactivated = await client.post(
            f"/v1/super-admin/team/{member['id']}/reactivate",
            headers=super_headers,
        )
        assert reactivated.status_code == 200, reactivated.text
        assert reactivated.json()["is_active"] is True
        assert any(
            event["type"] == "ACCOUNT_REACTIVATED"
            and event["actor"]["email"] == "superadmin@ubo.local"
            for event in reactivated.json()["events"]
        )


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
        own_member = next(u for u in team.json() if u["email"] == "admin@alpha.local")
        self_deactivation = await client.post(
            f"/v1/admin/team/{own_member['id']}/deactivate",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert self_deactivation.status_code == 400

        invalid_member = await client.post(
            "/v1/admin/team",
            headers={"Authorization": f"Bearer {token_tadmin}"},
            json={
                "email": "aniketpal86311@lol",
                "full_name": "Invalid Email User",
                "role": "TENANT_ADMIN",
                "password": "NewMemberPass!2026",
            },
        )
        assert invalid_member.status_code == 422

        forbidden_admin_creation = await client.post(
            "/v1/admin/team",
            headers={"Authorization": f"Bearer {token_tadmin}"},
            json={
                "email": f"tenant-admin-{uuid4().hex}@alpha.local",
                "full_name": "Unauthorized Tenant Admin",
                "role": "TENANT_ADMIN",
                "password": "NewMemberPass!2026",
            },
        )
        assert forbidden_admin_creation.status_code == 403

        member_email = f"new-analyst-{uuid4().hex}@alpha.local"
        created_member = await client.post(
            "/v1/admin/team",
            headers={"Authorization": f"Bearer {token_tadmin}"},
            json={
                "email": member_email,
                "full_name": "New Analyst",
                "role": "ANALYST",
                "password": "NewMemberPass!2026",
            },
        )
        assert created_member.status_code == 201, created_member.text
        member_data = created_member.json()
        assert member_data["created_at"]
        assert member_data["created_by"]["email"] == "admin@alpha.local"
        denied_detail = await client.get(
            f"/v1/admin/team/{member_data['id']}",
            headers={"Authorization": f"Bearer {token_analyst}"},
        )
        assert denied_detail.status_code == 403
        member_login = await client.post(
            "/v1/auth/login",
            json={
                "email": member_email,
                "password": "NewMemberPass!2026",
                "totp_code": "000000",
            },
        )
        assert member_login.status_code == 200, member_login.text
        assert member_login.json()["role"] == "ANALYST"
        member_headers = {"Authorization": f"Bearer {member_login.json()['access_token']}"}

        member_detail = await client.get(
            f"/v1/admin/team/{member_data['id']}",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert member_detail.status_code == 200, member_detail.text
        assert member_detail.json()["sessions"][0]["login_at"]

        member_logout = await client.post("/v1/auth/logout", headers=member_headers)
        assert member_logout.status_code == 200, member_logout.text
        member_detail = await client.get(
            f"/v1/admin/team/{member_data['id']}",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert member_detail.json()["sessions"][0]["logout_at"]

        second_login = await client.post(
            "/v1/auth/login",
            json={
                "email": member_email,
                "password": "NewMemberPass!2026",
                "totp_code": "000000",
            },
        )
        assert second_login.status_code == 200
        member_headers = {"Authorization": f"Bearer {second_login.json()['access_token']}"}
        deactivated = await client.post(
            f"/v1/admin/team/{member_data['id']}/deactivate",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert deactivated.status_code == 200, deactivated.text
        assert deactivated.json()["is_active"] is False
        assert deactivated.json()["deactivated_by"]["email"] == "admin@alpha.local"
        member_detail = await client.get(
            f"/v1/admin/team/{member_data['id']}",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert any(
            session["ended_reason"] == "DEACTIVATED"
            for session in member_detail.json()["sessions"]
        )
        event_types = {event["type"] for event in member_detail.json()["events"]}
        assert {"ACCOUNT_CREATED", "ACCOUNT_DEACTIVATED"}.issubset(event_types)

        revoked_session = await client.get("/v1/auth/me", headers=member_headers)
        assert revoked_session.status_code == 401
        blocked_login = await client.post(
            "/v1/auth/login",
            json={
                "email": member_email,
                "password": "NewMemberPass!2026",
                "totp_code": "000000",
            },
        )
        assert blocked_login.status_code == 401
        reactivated = await client.post(
            f"/v1/admin/team/{member_data['id']}/reactivate",
            headers={"Authorization": f"Bearer {token_tadmin}"},
        )
        assert reactivated.status_code == 200, reactivated.text
        assert reactivated.json()["is_active"] is True
        assert reactivated.json()["deactivated_by"]["email"] == "admin@alpha.local"
        assert any(event["type"] == "ACCOUNT_REACTIVATED" for event in reactivated.json()["events"])
        allowed_again = await client.post(
            "/v1/auth/login",
            json={
                "email": member_email,
                "password": "NewMemberPass!2026",
                "totp_code": "000000",
            },
        )
        assert allowed_again.status_code == 200, allowed_again.text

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

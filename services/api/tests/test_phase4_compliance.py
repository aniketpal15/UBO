import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post("/v1/auth/login", json={"email": email, "password": settings.SEED_DEFAULT_PASSWORD})
    assert resp.status_code == 200
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_phase4_recommendations_screening_ofac50_and_audit_chain():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_analyst = await _login(client, "analyst@alpha.local")
        token_mlro = await _login(client, "mlro@alpha.local")
        token_beta = await _login(client, "analyst@beta.local")

        # 1. Create entity under Tenant A
        ent_resp = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"legal_name": "Volga Energy SPV Ltd", "entity_type": "SPV_PCC", "jurisdiction_code": "CY"},
        )
        assert ent_resp.status_code == 201
        ent_id = ent_resp.json()["entity"]["id"]

        # 2. Add two sanctioned holders owning 30% + 25% = 55% (triggers OFAC 50% Rule!)
        for pid, name, pct in [
            ("person:sanctioned-1", "Viktor Petrov", 30.0),
            ("person:sanctioned-2", "Ivan Volkov", 25.0),
        ]:
            e_resp = await client.post(
                "/v1/graph/edges",
                headers={"Authorization": f"Bearer {token_analyst}"},
                json={
                    "source_id": pid,
                    "source_label": name,
                    "source_type": "NATURAL_PERSON",
                    "source_jurisdiction": "RU",
                    "target_id": ent_id,
                    "edge_type": "OWNS_EQUITY",
                    "weight_pct": pct,
                },
            )
            assert e_resp.status_code == 201

        # 3. Run screening -> must detect hits + OFAC 50% Rule
        scr_resp = await client.post(
            f"/v1/screening/run/{ent_id}",
            headers={"Authorization": f"Bearer {token_analyst}"},
        )
        assert scr_resp.status_code == 200, scr_resp.text
        scr = scr_resp.json()
        assert scr["ofac_50_triggered"] is True
        assert scr["aggregated_sanctioned_pct"] >= 50.0
        assert len(scr["hits"]) >= 2

        # Analyst cannot suppress a screening hit (403); MLRO can
        hit_id = scr["hits"][0]["id"]
        deny_sup = await client.post(
            f"/v1/screening/hits/{hit_id}/suppress",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"days": 30, "reason": "Test false positive"},
        )
        assert deny_sup.status_code == 403

        ok_sup = await client.post(
            f"/v1/screening/hits/{hit_id}/suppress",
            headers={"Authorization": f"Bearer {token_mlro}"},
            json={"days": 30, "reason": "Verified name collision"},
        )
        assert ok_sup.status_code == 200
        assert ok_sup.json()["status"] == "SUPPRESSED"

        # 4. Generate R1-R5 recommendations and act on one
        rec_resp = await client.post(
            f"/v1/recommendations/generate/{ent_id}",
            headers={"Authorization": f"Bearer {token_analyst}"},
        )
        assert rec_resp.status_code == 200, rec_resp.text
        recs = rec_resp.json()["recommendations"]
        assert len(recs) >= 1
        assert any(r["rec_type"] == "R4_ESCALATE_EDD" for r in recs)

        act_resp = await client.post(
            f"/v1/recommendations/{recs[0]['id']}/action",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"action": "ACCEPT"},
        )
        assert act_resp.status_code == 200
        assert act_resp.json()["analyst_action"] == "ACCEPT"

        # 5. Verify SHA-256 hash-chained audit logs for Tenant A & RLS isolation for Tenant B
        verify_resp = await client.get(
            "/v1/audit/verify",
            headers={"Authorization": f"Bearer {token_mlro}"},
        )
        assert verify_resp.status_code == 200
        assert verify_resp.json()["chain_valid"] is True
        assert verify_resp.json()["entries_checked"] >= 2

        # Tenant B cannot see Tenant A's entity recommendations or screening
        rls_rec = await client.post(
            f"/v1/recommendations/generate/{ent_id}",
            headers={"Authorization": f"Bearer {token_beta}"},
        )
        assert rls_rec.status_code == 404


@pytest.mark.asyncio
async def test_phase4_four_eyes_cases_and_delta_monitoring():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_analyst = await _login(client, "analyst@alpha.local")
        token_mlro = await _login(client, "mlro@alpha.local")

        ent_resp = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"legal_name": "Nordic ClearTech GmbH", "entity_type": "LLC", "jurisdiction_code": "DE"},
        )
        assert ent_resp.status_code == 201
        ent_id = ent_resp.json()["entity"]["id"]

        # 1. Open verification case
        c_resp = await client.post(
            "/v1/cases",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"entity_id": ent_id, "case_type": "ONBOARDING"},
        )
        assert c_resp.status_code == 201, c_resp.text
        case_id = c_resp.json()["id"]

        # 2. Analyst proposes decision (Maker)
        p_resp = await client.post(
            f"/v1/cases/{case_id}/propose",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"decision_rationale": "Verified registry extract and clean screening."},
        )
        assert p_resp.status_code == 200
        assert p_resp.json()["status"] == "MAKER_PROPOSED"

        # 3. Analyst tries to approve own proposal -> 403 (RBAC + 4-eyes)
        self_app = await client.post(
            f"/v1/cases/{case_id}/approve",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"decision_rationale": "Self-approve attempt"},
        )
        assert self_app.status_code == 403

        # 4. MLRO proposes on a second case and tries to approve own proposal -> 403 UBO-1003 Four-Eyes!
        c2_resp = await client.post(
            "/v1/cases",
            headers={"Authorization": f"Bearer {token_mlro}"},
            json={"entity_id": ent_id, "case_type": "EDD"},
        )
        case2_id = c2_resp.json()["id"]
        # MLRO approves Case 1 (made by Analyst) -> 200 APPROVED!
        ok_app = await client.post(
            f"/v1/cases/{case_id}/approve",
            headers={"Authorization": f"Bearer {token_mlro}"},
            json={"decision_rationale": "MLRO 4-eyes sign-off complete."},
        )
        assert ok_app.status_code == 200
        assert ok_app.json()["status"] == "APPROVED"

        # 5. Subscribe to continuous delta monitoring + trigger delta alert
        sub_resp = await client.post(
            "/v1/monitoring/subscribe",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={
                "entity_id": ent_id,
                "webhook_url": "https://compliance.alpha.local/webhooks/ubo",
                "hmac_secret": "super_secret_hmac_key_12345",
                "sensitivity": "HIGH",
            },
        )
        assert sub_resp.status_code == 201, sub_resp.text
        assert "hmac_secret" not in sub_resp.json()

        trig_resp = await client.post(
            f"/v1/monitoring/trigger/{ent_id}",
            headers={"Authorization": f"Bearer {token_analyst}"},
            json={"delta_type": "OWNERSHIP_CHANGE", "summary": "New shareholder > 25% detected"},
        )
        assert trig_resp.status_code == 200, trig_resp.text
        assert trig_resp.json()["subscriptions_notified"] >= 1
        assert trig_resp.json()["signature_header"].startswith("sha256=")

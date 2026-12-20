import fitz
import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import settings
from app.main import app
from app.services.normalization import normalize_entity_name


async def _login(client: AsyncClient, email: str) -> str:
    resp = await client.post("/v1/auth/login", json={"email": email, "password": settings.SEED_DEFAULT_PASSWORD})
    assert resp.status_code == 200
    return resp.json()["access_token"]


def _make_sample_cap_table_pdf() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "CAP TABLE - NORDIC VENTURES\n"
        "Jane Doe: 60.0%\n"
        "HoldCo Alpha Ltd: 40.0%\n",
    )
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_normalize_entity_name_transliteration_and_suffixes():
    assert normalize_entity_name("  Café Müller GmbH  ") == "cafe muller"
    assert normalize_entity_name("Альфа Холдинг ООО") == "alfa kholding ooo"
    assert normalize_entity_name("Acme Global Holdings, Ltd.") == "acme global"


@pytest.mark.asyncio
async def test_entity_verify_fuzzy_gleif_and_rls_isolation():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_a = await _login(client, "analyst@alpha.local")
        token_b = await _login(client, "analyst@beta.local")

        # 1. Ingest entity under Tenant A
        resp = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "legal_name": "Nordic Ventures Holding GmbH",
                "entity_type": "LLC",
                "jurisdiction_code": "DE",
                "reg_number": "HRB-99102",
            },
        )
        assert resp.status_code == 201, resp.text
        body = resp.json()
        ent_id = body["entity"]["id"]
        assert body["entity"]["normalized_name"] == "nordic ventures"
        assert body["entity"]["lei_code"] is not None
        assert body["gleif_source"] in {"GLEIF_MOCK", "GLEIF_LIVE"}

        # 2. Fuzzy search within Tenant A finds it
        search = await client.get(
            "/v1/entities",
            params={"q": "Nordik Venturs"},
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert search.status_code == 200
        assert any(item["id"] == ent_id for item in search.json())

        # 3. Tenant B cannot see Tenant A's entity (RLS)
        forbidden_get = await client.get(
            f"/v1/entities/{ent_id}",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert forbidden_get.status_code == 404


@pytest.mark.asyncio
async def test_batch_verify_and_document_s3_pdf_extraction():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        token_a = await _login(client, "analyst@alpha.local")
        token_auditor = await _login(client, "auditor@alpha.local")

        # Auditor cannot ingest entities (RBAC)
        denied = await client.post(
            "/v1/entities/verify",
            headers={"Authorization": f"Bearer {token_auditor}"},
            json={"legal_name": "Blocked Entity LLC", "jurisdiction_code": "US"},
        )
        assert denied.status_code == 403

        # Batch verify
        batch_resp = await client.post(
            "/v1/entities/verify/batch",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "entities": [
                    {"legal_name": "Baltic Maritime SPV Ltd", "entity_type": "SPV_PCC", "jurisdiction_code": "MT"},
                    {"legal_name": "Helvetia Trust Foundation", "entity_type": "TRUST", "jurisdiction_code": "CH"},
                ]
            },
        )
        assert batch_resp.status_code == 201
        assert batch_resp.json()["count"] == 2
        target_id = batch_resp.json()["items"][0]["entity"]["id"]

        # Upload PDF cap table to SeaweedFS S3 + PyMuPDF extraction
        pdf_bytes = _make_sample_cap_table_pdf()
        upload_resp = await client.post(
            f"/v1/entities/{target_id}/documents",
            headers={"Authorization": f"Bearer {token_a}"},
            data={"doc_type": "CAP_TABLE"},
            files={"file": ("cap_table.pdf", pdf_bytes, "application/pdf")},
        )
        assert upload_resp.status_code == 201, upload_resp.text
        up = upload_resp.json()
        assert up["s3_object_key"].startswith("s3://ubo-docs-eu/")
        assert up["ocr_status"] == "EXTRACTED"
        assert up["extraction"]["extractor_engine"] == "pymupdf"
        holders = up["extraction"]["holders"]
        assert len(holders) == 2
        assert holders[0]["holder_name"] == "Jane Doe"
        assert holders[0]["holder_type"] == "NATURAL_PERSON"
        assert holders[0]["ownership_pct"] == 60.0
        assert holders[1]["holder_name"] == "HoldCo Alpha Ltd"
        assert holders[1]["holder_type"] == "LEGAL_ENTITY"
        assert holders[1]["ownership_pct"] == 40.0

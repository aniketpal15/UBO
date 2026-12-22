"""Phase 8 tests: AES-256-GCM PII encryption & OWASP security headers."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.crypto import decrypt_pii, encrypt_pii
from app.main import app


def test_aes_gcm_pii_roundtrip_and_aad():
    secret = "Johnathan Vance | Passport: X998124"
    aad = "11111111-1111-1111-1111-111111111111"
    token = encrypt_pii(secret, aad=aad)
    assert token.startswith("v1:")
    assert secret not in token
    assert decrypt_pii(token, aad=aad) == secret

    # Different nonce per encryption
    assert encrypt_pii(secret, aad=aad) != token


def test_aes_gcm_rejects_tampering_and_wrong_aad():
    token = encrypt_pii("Sensitive Tax ID 123-45-6789", aad="tenant-a")
    with pytest.raises(ValueError, match="authentication tag"):
        decrypt_pii(token, aad="tenant-b")

    corrupted = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
    with pytest.raises(ValueError):
        decrypt_pii(corrupted, aad="tenant-a")


@pytest.mark.asyncio
async def test_security_headers_present():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        resp = await client.get("/health")
        assert resp.status_code == 200
        assert resp.headers.get("X-Content-Type-Options") == "nosniff"
        assert resp.headers.get("X-Frame-Options") == "DENY"
        assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
        assert "camera=()" in resp.headers.get("Permissions-Policy", "")

        v1_resp = await client.get("/v1/auth/me")
        assert v1_resp.headers.get("Cache-Control") == "no-store"


@pytest.mark.asyncio
async def test_cors_allows_configured_origin_only():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        allowed = await client.options(
            "/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
            },
        )
        denied = await client.options(
            "/health",
            headers={
                "Origin": "https://untrusted.example",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"
    assert "Access-Control-Allow-Origin" not in denied.headers

import json
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import httpx
import pytest

from app.services.monitoring_service import encrypt_secret, sign_webhook_payload
from app.workers.delta_consumer import (
    SYSTEM_ACTOR_ID,
    deliver_webhook,
    parse_delta_message,
    process_delta_event,
)


def test_parse_delta_message_valid_and_invalid():
    tid = str(uuid4())
    eid = str(uuid4())

    valid = parse_delta_message(json.dumps({"tenant_id": tid, "entity_id": eid, "delta_type": "UBO_SHIFT"}).encode())
    assert valid is not None
    assert valid["tenant_id"] == tid
    assert valid["entity_id"] == eid

    assert parse_delta_message(None) is None
    assert parse_delta_message(b"not-json") is None
    assert parse_delta_message(b'["list", "not", "dict"]') is None
    assert parse_delta_message(json.dumps({"tenant_id": "bad-uuid", "entity_id": eid})) is None
    assert parse_delta_message(json.dumps({"tenant_id": tid})) is None


@pytest.mark.asyncio
async def test_deliver_webhook_signs_payload_and_handles_errors():
    secret = "super-secret-hmac-key-123"
    payload = {"event_topic": "delta.alerts", "entity_id": str(uuid4()), "summary": "Ownership changed"}
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["sig"] = request.headers.get("X-UBO-Signature")
        captured["topic"] = request.headers.get("X-UBO-Event-Topic")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(202, json={"ok": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        code = await deliver_webhook(client, "https://hooks.example.test/ubo", secret, payload)

    assert code == 202
    assert captured["sig"] == sign_webhook_payload(secret, payload)
    assert captured["topic"] == "delta.alerts"
    assert captured["body"] == payload

    def error_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused")

    async with httpx.AsyncClient(transport=httpx.MockTransport(error_handler)) as err_client:
        err_code = await deliver_webhook(err_client, "https://hooks.example.test/ubo", secret, payload)

    assert err_code == 599


@pytest.mark.asyncio
async def test_process_delta_event_dispatches_and_audits():
    tenant_id = uuid4()
    entity_id = uuid4()
    sub_id = uuid4()
    secret = "webhook-secret-999999"

    sub = SimpleNamespace(
        id=sub_id,
        tenant_id=tenant_id,
        entity_id=entity_id,
        webhook_url="https://hooks.example.test/delta",
        hmac_secret_enc=encrypt_secret(secret),
        sensitivity="HIGH",
        is_active=True,
        last_delivery_status=None,
    )

    mock_session = MagicMock()
    mock_scalars = MagicMock()
    mock_scalars.all.return_value = [sub]
    mock_result = MagicMock()
    mock_result.scalars.return_value = mock_scalars
    mock_session.execute = AsyncMock(return_value=mock_result)
    mock_session.flush = AsyncMock()

    @asynccontextmanager
    async def fake_tenant_session(_tid):
        yield mock_session

    mock_audit = AsyncMock()

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200)

    event = {
        "event_topic": "delta.alerts",
        "tenant_id": str(tenant_id),
        "entity_id": str(entity_id),
        "delta_type": "UBO_THRESHOLD_CROSSED",
        "summary": "Beneficial owner crossed 25%",
    }

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with (
            patch("app.workers.delta_consumer.tenant_session", fake_tenant_session),
            patch("app.workers.delta_consumer.append_audit_log", mock_audit),
        ):
            result = await process_delta_event(event, http_client=client)

    assert result["subscriptions_processed"] == 1
    assert result["statuses"] == [{"subscription_id": str(sub_id), "status_code": 200}]
    assert sub.last_delivery_status == 200
    mock_session.flush.assert_awaited_once()
    mock_audit.assert_awaited_once()
    assert mock_audit.call_args.kwargs["actor_id"] == SYSTEM_ACTOR_ID
    assert mock_audit.call_args.kwargs["action"] == "DELTA_WEBHOOK_DISPATCHED"

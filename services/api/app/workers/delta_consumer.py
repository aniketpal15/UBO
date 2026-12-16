"""Async Kafka/Redpanda delta consumer worker for continuous UBO monitoring.

Consumes `delta.alerts` and `entity.ingested` events, signs payloads with each
active tenant MonitoringSubscription's decrypted HMAC-SHA256 secret, dispatches
webhook notifications, updates `last_delivery_status`, and records an immutable
audit log entry.
"""

from __future__ import annotations

import asyncio
import json
import logging
import signal
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator
from uuid import UUID

import httpx
from aiokafka import AIOKafkaConsumer
from sqlalchemy import select

from app.core.config import settings
from app.db.models import MonitoringSubscription
from app.db.session import tenant_session
from app.services.audit_service import append_audit_log
from app.services.kafka_producer import TOPIC_ENTITY_INGESTED
from app.services.monitoring_service import decrypt_secret, sign_webhook_payload

logger = logging.getLogger("ubo.worker.delta_consumer")

TOPIC_DELTA_ALERTS = "delta.alerts"
DELTA_TOPICS = (TOPIC_DELTA_ALERTS, TOPIC_ENTITY_INGESTED)
CONSUMER_GROUP_ID = "ubo-delta-consumer"
SYSTEM_ACTOR_ID = UUID("00000000-0000-0000-0000-000000000000")


def parse_delta_message(raw_value: bytes | str | None) -> dict[str, Any] | None:
    """Decode and validate an incoming Kafka event payload.

    Returns None for malformed JSON or missing/invalid tenant_id or entity_id.
    """
    if raw_value is None:
        return None
    try:
        text = raw_value.decode("utf-8") if isinstance(raw_value, (bytes, bytearray)) else str(raw_value)
        data = json.loads(text)
    except Exception as exc:
        logger.warning("Skipping malformed Kafka message: %s", exc)
        return None

    if not isinstance(data, dict):
        logger.warning("Skipping non-dict Kafka message")
        return None

    try:
        UUID(str(data["tenant_id"]))
        UUID(str(data["entity_id"]))
    except (KeyError, ValueError, TypeError) as exc:
        logger.warning("Skipping Kafka message missing valid tenant_id/entity_id: %s", exc)
        return None

    return data


async def deliver_webhook(
    client: httpx.AsyncClient,
    url: str,
    secret: str,
    payload: dict[str, Any],
) -> int:
    """Sign and POST a delta event payload to a subscriber webhook URL."""
    signature = sign_webhook_payload(secret, payload)
    headers = {
        "Content-Type": "application/json",
        "X-UBO-Signature": signature,
        "X-UBO-Event-Topic": str(payload.get("event_topic", TOPIC_DELTA_ALERTS)),
    }
    try:
        resp = await client.post(url, json=payload, headers=headers)
        return resp.status_code
    except httpx.HTTPError as exc:
        logger.warning("Webhook delivery error to %s: %s", url, exc)
        return 599


@asynccontextmanager
async def _resolve_http_client(
    http_client: httpx.AsyncClient | None,
) -> AsyncGenerator[httpx.AsyncClient, None]:
    if http_client is not None:
        yield http_client
        return
    async with httpx.AsyncClient(timeout=5.0) as client:
        yield client


def _resolve_actor_id(event: dict[str, Any]) -> UUID:
    raw_actor = event.get("actor_user_id")
    if raw_actor:
        try:
            return UUID(str(raw_actor))
        except (ValueError, TypeError):
            pass
    return SYSTEM_ACTOR_ID


async def process_delta_event(
    event: dict[str, Any],
    *,
    http_client: httpx.AsyncClient | None = None,
) -> dict[str, Any]:
    """Process one validated delta event within its tenant RLS boundary."""
    tenant_id = UUID(str(event["tenant_id"]))
    entity_id = UUID(str(event["entity_id"]))
    statuses: list[dict[str, Any]] = []

    async with _resolve_http_client(http_client) as client:
        async with tenant_session(tenant_id) as session:
            subs = (
                await session.execute(
                    select(MonitoringSubscription).where(
                        MonitoringSubscription.entity_id == entity_id,
                        MonitoringSubscription.is_active.is_(True),
                    )
                )
            ).scalars().all()

            for sub in subs:
                secret = decrypt_secret(sub.hmac_secret_enc)
                status_code = await deliver_webhook(client, sub.webhook_url, secret, event)
                sub.last_delivery_status = status_code
                statuses.append({"subscription_id": str(sub.id), "status_code": status_code})

            if subs:
                await session.flush()
                await append_audit_log(
                    session,
                    tenant_id=tenant_id,
                    actor_id=_resolve_actor_id(event),
                    action="DELTA_WEBHOOK_DISPATCHED",
                    target_type="ENTITY",
                    target_id=entity_id,
                    payload={
                        "event_topic": event.get("event_topic", TOPIC_DELTA_ALERTS),
                        "subscriptions_processed": len(subs),
                        "statuses": statuses,
                    },
                )

    return {
        "tenant_id": str(tenant_id),
        "entity_id": str(entity_id),
        "subscriptions_processed": len(statuses),
        "statuses": statuses,
    }


async def run_consumer_loop(
    stop_event: asyncio.Event | None = None,
    *,
    retry_delay_seconds: float = 5.0,
) -> None:
    """Run the AIOKafkaConsumer loop until stop_event is set."""
    stop = stop_event or asyncio.Event()

    while not stop.is_set():
        consumer = AIOKafkaConsumer(
            *DELTA_TOPICS,
            bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
            group_id=CONSUMER_GROUP_ID,
            auto_offset_reset="earliest",
            enable_auto_commit=True,
        )
        try:
            await consumer.start()
            logger.info(
                "Delta consumer connected to %s topics=%s",
                settings.KAFKA_BOOTSTRAP_SERVERS,
                DELTA_TOPICS,
            )
            async for msg in consumer:
                if stop.is_set():
                    break
                event = parse_delta_message(msg.value)
                if event is None:
                    continue
                try:
                    await process_delta_event(event)
                except Exception as exc:
                    logger.exception("Failed processing delta event: %s", exc)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Kafka consumer error (%s); retrying in %.1fs", exc, retry_delay_seconds)
            try:
                await asyncio.wait_for(stop.wait(), timeout=retry_delay_seconds)
            except asyncio.TimeoutError:
                pass
        finally:
            try:
                await consumer.stop()
            except Exception:
                pass


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )

    async def _runner() -> None:
        stop_event = asyncio.Event()
        loop = asyncio.get_running_loop()
        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                loop.add_signal_handler(sig, stop_event.set)
            except NotImplementedError:
                # Windows event loops do not support add_signal_handler
                pass
        await run_consumer_loop(stop_event=stop_event)

    try:
        asyncio.run(_runner())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

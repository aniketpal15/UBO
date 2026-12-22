import json
import logging
import ssl
from datetime import datetime, timezone
from typing import Any

from aiokafka import AIOKafkaProducer

from app.core.config import Settings, settings

logger = logging.getLogger("ubo.kafka")

TOPIC_ENTITY_INGESTED = "entity.ingested"


def producer_options(config: Settings) -> dict[str, Any]:
    options: dict[str, Any] = {
        "bootstrap_servers": config.KAFKA_BOOTSTRAP_SERVERS,
        "security_protocol": config.KAFKA_SECURITY_PROTOCOL,
        "value_serializer": lambda value: json.dumps(value, default=str).encode("utf-8"),
        "key_serializer": lambda key: key.encode("utf-8") if key else None,
        "request_timeout_ms": 3000,
    }
    if config.KAFKA_SECURITY_PROTOCOL in {"SSL", "SASL_SSL"}:
        options["ssl_context"] = ssl.create_default_context()
    if config.KAFKA_SECURITY_PROTOCOL.startswith("SASL_"):
        options.update(
            sasl_mechanism=config.KAFKA_SASL_MECHANISM,
            sasl_plain_username=config.KAFKA_SASL_USERNAME,
            sasl_plain_password=config.KAFKA_SASL_PASSWORD,
        )
    return options


async def publish_event(topic: str, key: str, payload: dict[str, Any]) -> bool:
    """Publish a JSON event to Redpanda/Kafka. Returns True on broker ack, False if unavailable."""
    producer = AIOKafkaProducer(
        **producer_options(settings),
    )
    envelope = {
        "event_topic": topic,
        "emitted_at": datetime.now(timezone.utc).isoformat(),
        **payload,
    }
    try:
        await producer.start()
        await producer.send_and_wait(topic, key=key, value=envelope)
        return True
    except Exception as exc:
        logger.warning("Kafka publish skipped (%s): %s", topic, exc)
        return False
    finally:
        try:
            await producer.stop()
        except Exception:
            pass

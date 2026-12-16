import json
import logging
from datetime import datetime, timezone
from typing import Any

from aiokafka import AIOKafkaProducer

from app.core.config import settings

logger = logging.getLogger("ubo.kafka")

TOPIC_ENTITY_INGESTED = "entity.ingested"


async def publish_event(topic: str, key: str, payload: dict[str, Any]) -> bool:
    """Publish a JSON event to Redpanda/Kafka. Returns True on broker ack, False if unavailable."""
    producer = AIOKafkaProducer(
        bootstrap_servers=settings.KAFKA_BOOTSTRAP_SERVERS,
        value_serializer=lambda v: json.dumps(v, default=str).encode("utf-8"),
        key_serializer=lambda k: k.encode("utf-8") if k else None,
        request_timeout_ms=3000,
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

from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.auth.rbac import AuthContext, require_permission
from app.db.models import Entity, MonitoringSubscription
from app.db.session import tenant_session
from app.services.audit_service import append_audit_log
from app.services.kafka_producer import publish_event
from app.services.monitoring_service import (
    decrypt_secret,
    encrypt_secret,
    sign_webhook_payload,
    validate_webhook_url,
)

router = APIRouter(prefix="/v1/monitoring", tags=["monitoring"])
TOPIC_DELTA_ALERTS = "delta.alerts"


class SubscribeRequest(BaseModel):
    entity_id: UUID
    webhook_url: str = Field(min_length=8, max_length=500)
    hmac_secret: str = Field(min_length=12, max_length=256)
    sensitivity: Literal["STANDARD", "HIGH", "CRITICAL"] = "STANDARD"


class DeltaTriggerRequest(BaseModel):
    delta_type: str = Field(min_length=2, max_length=64)
    summary: str = Field(min_length=3, max_length=500)


@router.post("/subscribe", status_code=status.HTTP_201_CREATED)
async def subscribe_monitoring(
    payload: SubscribeRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    try:
        clean_url = validate_webhook_url(payload.webhook_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"UBO-4005: {exc}") from exc

    async with tenant_session(auth.tenant_id) as session:
        ent = (await session.execute(select(Entity).where(Entity.id == payload.entity_id))).scalar_one_or_none()
        if not ent:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

        sub = MonitoringSubscription(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            entity_id=ent.id,
            webhook_url=clean_url,
            hmac_secret_enc=encrypt_secret(payload.hmac_secret),
            sensitivity=payload.sensitivity,
            is_active=True,
        )
        session.add(sub)
        await session.flush()
        return {
            "id": str(sub.id),
            "entity_id": str(sub.entity_id),
            "webhook_url": sub.webhook_url,
            "sensitivity": sub.sensitivity,
            "is_active": sub.is_active,
        }


@router.post("/trigger/{entity_id}")
async def trigger_delta_alert(
    entity_id: UUID,
    payload: DeltaTriggerRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    event_body = {
        "tenant_id": str(auth.tenant_id),
        "entity_id": str(entity_id),
        "delta_type": payload.delta_type,
        "summary": payload.summary,
    }

    last_sig = "sha256="
    async with tenant_session(auth.tenant_id) as session:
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
            last_sig = sign_webhook_payload(secret, event_body)
            sub.last_delivery_status = 202
        await session.flush()

        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="DELTA_ALERT_TRIGGERED",
            target_type="ENTITY",
            target_id=entity_id,
            payload={"delta_type": payload.delta_type, "subscriptions_notified": len(subs)},
        )

    kafka_ok = await publish_event(TOPIC_DELTA_ALERTS, key=str(entity_id), payload=event_body)
    return {
        "entity_id": str(entity_id),
        "subscriptions_notified": len(subs),
        "signature_header": last_sig,
        "kafka_published": kafka_ok,
    }


@router.get("/subscriptions")
async def list_subscriptions(auth: AuthContext = Depends(require_permission("entities:read"))):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        subs = (
            await session.execute(
                select(MonitoringSubscription)
                .where(MonitoringSubscription.is_active.is_(True))
                .order_by(MonitoringSubscription.id.desc())
            )
        ).scalars().all()
        return [
            {
                "id": str(s.id),
                "entity_id": str(s.entity_id),
                "webhook_url": s.webhook_url,
                "sensitivity": s.sensitivity,
                "is_active": s.is_active,
                "last_delivery_status": s.last_delivery_status,
            }
            for s in subs
        ]


@router.delete("/subscriptions/{subscription_id}")
async def revoke_subscription(
    subscription_id: UUID,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")
    async with tenant_session(auth.tenant_id) as session:
        sub = (
            await session.execute(
                select(MonitoringSubscription).where(MonitoringSubscription.id == subscription_id)
            )
        ).scalar_one_or_none()
        if not sub:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Subscription not found")
        sub.is_active = False
        await session.flush()
        await append_audit_log(
            session,
            tenant_id=auth.tenant_id,
            actor_id=auth.user_id,
            action="MONITORING_SUBSCRIPTION_REVOKED",
            target_type="MONITORING_SUBSCRIPTION",
            target_id=sub.id,
            payload={"entity_id": str(sub.entity_id), "webhook_url": sub.webhook_url},
        )
        return {"id": str(sub.id), "is_active": sub.is_active}

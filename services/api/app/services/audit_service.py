import hashlib
import json
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuditLog

GENESIS_HASH = "0" * 64


def compute_entry_hash(
    *,
    prev_hash: str,
    tenant_id: UUID,
    actor_id: UUID,
    action: str,
    target_type: str,
    target_id: UUID,
    payload: dict,
) -> str:
    canonical_payload = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    material = f"{prev_hash}|{tenant_id}|{actor_id}|{action}|{target_type}|{target_id}|{canonical_payload}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


async def append_audit_log(
    session: AsyncSession,
    *,
    tenant_id: UUID,
    actor_id: UUID,
    action: str,
    target_type: str,
    target_id: UUID,
    payload: dict,
) -> AuditLog:
    """Append a tamper-evident SHA-256 hash-chained entry to audit_logs."""
    # Serialize concurrent appends per tenant so prev_hash never forks under parallel requests.
    await session.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:tid))"),
        {"tid": str(tenant_id)},
    )
    res = await session.execute(
        select(AuditLog)
        .where(AuditLog.tenant_id == tenant_id)
        .order_by(AuditLog.id.desc())
        .limit(1)
    )
    latest = res.scalar_one_or_none()
    prev_hash = latest.entry_hash if latest else GENESIS_HASH
    entry_hash = compute_entry_hash(
        prev_hash=prev_hash,
        tenant_id=tenant_id,
        actor_id=actor_id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        payload=payload,
    )
    entry = AuditLog(
        tenant_id=tenant_id,
        actor_id=actor_id,
        action=action,
        target_type=target_type,
        target_id=target_id,
        payload=payload,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
    )
    session.add(entry)
    await session.flush()
    return entry


async def verify_audit_chain(session: AsyncSession, tenant_id: UUID) -> tuple[bool, int, int | None]:
    """Verify full SHA-256 hash chain for a tenant. Returns (is_valid, count, broken_id)."""
    res = await session.execute(
        select(AuditLog)
        .where(AuditLog.tenant_id == tenant_id)
        .order_by(AuditLog.id.asc())
    )
    entries = res.scalars().all()
    expected_prev = GENESIS_HASH
    for entry in entries:
        if entry.prev_hash != expected_prev:
            return False, len(entries), entry.id
        recomputed = compute_entry_hash(
            prev_hash=entry.prev_hash,
            tenant_id=entry.tenant_id,
            actor_id=entry.actor_id,
            action=entry.action,
            target_type=entry.target_type,
            target_id=entry.target_id,
            payload=entry.payload,
        )
        if entry.entry_hash != recomputed:
            return False, len(entries), entry.id
        expected_prev = entry.entry_hash
    return True, len(entries), None

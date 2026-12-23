from dataclasses import dataclass
from typing import Callable
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, text

from app.auth.security import decode_token
from app.db.models import User, UserSession
from app.db.session import AsyncSessionLocal

bearer_scheme = HTTPBearer(auto_error=False)

# 20-permission RBAC matrix (per PRD Section 29.1)
ROLE_PERMISSIONS: dict[str, set[str]] = {
    "SUPER_ADMIN": {
        "tenants:manage", "connectors:manage", "pipelines:dlq", "presets:publish",
        "entities:read", "audit:read",
    },
    "TENANT_ADMIN": {
        "team:manage", "rules:manage", "apikeys:manage", "webhooks:manage",
        "entities:read", "entities:verify", "cases:read", "audit:read", "audit:export",
        "dossier:export",
    },
    "MLRO": {
        "entities:read", "entities:verify", "cases:read", "cases:approve",
        "cases:reject", "whitelists:manage", "pii:unmask", "dossier:export",
        "audit:read",
    },
    "ANALYST": {
        "entities:read", "entities:verify", "docs:upload", "cases:read",
        "cases:propose", "recs:feedback", "dossier:export",
    },
    "AUDITOR": {
        "entities:read", "cases:read", "audit:read", "audit:export", "dossier:export",
    },
    "VIEWER": {
        "entities:read", "cases:read",
    },
    "API_KEY": {
        "entities:read", "entities:verify", "docs:upload", "monitoring:subscribe",
    },
}


@dataclass
class AuthContext:
    user_id: UUID
    tenant_id: UUID | None
    role: str
    email: str
    session_id: UUID


async def ensure_active_user_session(user_id: UUID, session_id: UUID | None) -> User:
    if session_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "A valid user session is required"},
        )

    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (
                await session.execute(select(User).where(User.id == user_id))
            ).scalar_one_or_none()
            if not user or not user.is_active or user.status != "ACTIVE":
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Account is inactive"},
                )
            active_session = (
                await session.execute(
                    select(UserSession).where(
                        UserSession.id == session_id,
                        UserSession.user_id == user_id,
                        UserSession.logout_at.is_(None),
                    )
                )
            ).scalar_one_or_none()
            if active_session is None or active_session.tenant_id != user.tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Session is no longer active"},
                )
            return user


async def get_current_auth(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthContext:
    if creds is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Authentication required"},
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = decode_token(creds.credentials)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid or expired access token"},
        )
    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Access token required"},
        )
    try:
        user_id = UUID(payload["sub"])
        tenant_id = UUID(payload["tenant_id"]) if payload.get("tenant_id") else None
        session_id = UUID(payload["sid"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid access token claims"},
        )
    user = await ensure_active_user_session(user_id, session_id)
    if tenant_id != user.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid access token claims"},
        )
    return AuthContext(
        user_id=user_id,
        tenant_id=user.tenant_id,
        role=user.role,
        email=user.email,
        session_id=session_id,
    )


def require_permission(permission: str) -> Callable[[AuthContext], AuthContext]:
    def _dep(auth: AuthContext = Depends(get_current_auth)) -> AuthContext:
        allowed = ROLE_PERMISSIONS.get(auth.role, set())
        if permission not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"code": "UBO-1002", "message": f"Role {auth.role} lacks permission '{permission}'"},
            )
        return auth

    return _dep


def enforce_four_eyes(maker_user_id: UUID | None, checker_user_id: UUID) -> None:
    """Block Maker from approving/rejecting their own proposed case (HTTP 403 UBO-1003)."""
    if maker_user_id is not None and maker_user_id == checker_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "UBO-1003",
                "message": "4-eyes violation: Maker cannot approve or reject their own case",
            },
        )

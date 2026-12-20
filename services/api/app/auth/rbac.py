from dataclasses import dataclass
from typing import Callable
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.auth.security import decode_token

bearer_scheme = HTTPBearer(auto_error=True)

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


def get_current_auth(
    creds: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> AuthContext:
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
    tid = payload.get("tenant_id")
    return AuthContext(
        user_id=UUID(payload["sub"]),
        tenant_id=UUID(tid) if tid else None,
        role=payload["role"],
        email=payload["email"],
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

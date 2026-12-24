from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import pyotp
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.rbac import AuthContext, ensure_active_user_session, get_current_auth
from app.auth.security import create_token, decode_token, hash_password, verify_password, verify_totp
from app.auth.validation import EMAIL_PATTERN, validate_bcrypt_password
from app.core.config import settings
from app.core.crypto import decrypt_pii, encrypt_pii
from app.db.models import Tenant, User, UserSession
from app.db.session import AsyncSessionLocal
from app.services.audit_service import append_audit_log

router = APIRouter(prefix="/v1/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, pattern=EMAIL_PATTERN)
    password: str
    totp_code: str = Field(default="", max_length=6)


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    role: str
    tenant_id: str | None


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest) -> TokenResponse:
    session_id = uuid4()
    async with AsyncSessionLocal() as session:
        async with session.begin():
            # Allow auth lookup across tenants during login only
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            res = await session.execute(select(User).where(User.email == body.email.lower()))
            user = res.scalar_one_or_none()
            if not user or not verify_password(body.password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Invalid credentials"},
                )
            if user.status == "PENDING_APPROVAL":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "UBO-1005",
                        "message": "Your account is pending approval from an Admin or Super-Admin. Please try again after approval.",
                    },
                )
            if user.status == "REJECTED":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "UBO-1006",
                        "message": "Your onboarding request was declined. Contact your administrator.",
                    },
                )
            if user.status != "ACTIVE" or not user.is_active:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={"code": "UBO-1001", "message": "Account is suspended or inactive"},
                )
            if user.mfa_enabled:
                try:
                    totp_secret = _load_totp_secret(user)
                except ValueError:
                    totp_secret = None
                if not totp_secret:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail={"code": "UBO-1004", "message": "MFA configuration is unavailable"},
                    )
                if not verify_totp(totp_secret, body.totp_code):
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail={"code": "UBO-1004", "message": "Invalid MFA TOTP code"},
                    )
            now = datetime.now(timezone.utc)
            user.last_login_at = now
            if user.tenant_id is not None:
                await session.execute(
                    text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
                    {"tenant_id": str(user.tenant_id)},
                )
            session.add(
                UserSession(
                    id=session_id,
                    tenant_id=user.tenant_id,
                    user_id=user.id,
                    login_at=now,
                )
            )
            if user.tenant_id is not None:
                await append_audit_log(
                    session,
                    tenant_id=user.tenant_id,
                    actor_id=user.id,
                    action="USER_LOGIN",
                    target_type="USER_SESSION",
                    target_id=session_id,
                    payload={"user_id": str(user.id)},
                )

    claims = {
        "tenant_id": str(user.tenant_id) if user.tenant_id else None,
        "role": user.role,
        "email": user.email,
        "sid": str(session_id),
    }
    access = create_token(
        str(user.id),
        {**claims, "type": "access"},
        timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    refresh = create_token(
        str(user.id),
        {**claims, "type": "refresh"},
        timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        role=user.role,
        tenant_id=claims["tenant_id"],
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh(body: RefreshRequest) -> TokenResponse:
    try:
        payload = decode_token(body.refresh_token)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid or expired refresh token"},
        )
    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Refresh token required"},
        )
    try:
        user_id = UUID(payload["sub"])
        session_id = UUID(payload["sid"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid refresh token claims"},
        )
    user = await ensure_active_user_session(user_id, session_id)
    token_tenant_id = payload.get("tenant_id")
    if token_tenant_id != (str(user.tenant_id) if user.tenant_id else None):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UBO-1001", "message": "Invalid refresh token claims"},
        )
    claims = {
        "tenant_id": str(user.tenant_id) if user.tenant_id else None,
        "role": user.role,
        "email": user.email,
        "sid": str(session_id),
    }
    access = create_token(
        payload["sub"],
        {**claims, "type": "access"},
        timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )
    new_refresh = create_token(
        payload["sub"],
        {**claims, "type": "refresh"},
        timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    return TokenResponse(
        access_token=access,
        refresh_token=new_refresh,
        role=claims["role"],
        tenant_id=claims["tenant_id"],
    )


@router.post("/logout")
async def logout(auth: AuthContext = Depends(get_current_auth)) -> dict:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            if auth.tenant_id is not None:
                await session.execute(
                    text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
                    {"tenant_id": str(auth.tenant_id)},
                )
            user_session = (
                await session.execute(
                    select(UserSession).where(
                        UserSession.id == auth.session_id,
                        UserSession.user_id == auth.user_id,
                        UserSession.logout_at.is_(None),
                    ).with_for_update()
                )
            ).scalar_one_or_none()
            if user_session is not None:
                user_session.logout_at = datetime.now(timezone.utc)
                user_session.ended_reason = "LOGOUT"
                if auth.tenant_id is not None:
                    await append_audit_log(
                        session,
                        tenant_id=auth.tenant_id,
                        actor_id=auth.user_id,
                        action="USER_LOGOUT",
                        target_type="USER_SESSION",
                        target_id=auth.session_id,
                        payload={"user_id": str(auth.user_id)},
                    )
    return {"status": "logged_out"}


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        return validate_bcrypt_password(value)


class MfaSetupRequest(BaseModel):
    current_password: str = Field(min_length=1)


class MfaCodeRequest(BaseModel):
    code: str = Field(pattern=r"^\d{6}$")


class MfaDisableRequest(MfaSetupRequest):
    code: str = Field(pattern=r"^\d{6}$")


def _load_totp_secret(user: User) -> str | None:
    if not user.totp_secret:
        return None
    if user.totp_secret.startswith("v1:"):
        return decrypt_pii(user.totp_secret, aad=f"totp:{user.id}")
    return user.totp_secret


async def _audit_mfa_event(
    session: AsyncSession,
    auth: AuthContext,
    action: str,
) -> None:
    if auth.tenant_id is None:
        return
    await session.execute(
        text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
        {"tenant_id": str(auth.tenant_id)},
    )
    await append_audit_log(
        session,
        tenant_id=auth.tenant_id,
        actor_id=auth.user_id,
        action=action,
        target_type="USER",
        target_id=auth.user_id,
        payload={},
    )


@router.get("/me")
async def me(auth: AuthContext = Depends(get_current_auth)) -> dict:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (await session.execute(select(User).where(User.id == auth.user_id))).scalar_one_or_none()
            tenant_name: str | None = None
            if auth.tenant_id:
                tenant = (await session.execute(select(Tenant).where(Tenant.id == auth.tenant_id))).scalar_one_or_none()
                tenant_name = tenant.name if tenant else None

    return {
        "user_id": str(auth.user_id),
        "tenant_id": str(auth.tenant_id) if auth.tenant_id else None,
        "tenant_name": tenant_name,
        "role": auth.role,
        "email": user.email if user else auth.email,
        "full_name": user.full_name if user else auth.email,
        "mfa_enabled": user.mfa_enabled if user else False,
        "is_active": user.is_active if user else True,
        "last_login_at": user.last_login_at.isoformat() if user and user.last_login_at else None,
    }


@router.patch("/me")
async def update_me(body: ProfileUpdateRequest, auth: AuthContext = Depends(get_current_auth)) -> dict:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (await session.execute(select(User).where(User.id == auth.user_id))).scalar_one_or_none()
            if not user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail={"code": "UBO-1002", "message": "User not found"})
            user.full_name = body.full_name.strip()
            await session.flush()
            return {
                "user_id": str(user.id),
                "email": user.email,
                "full_name": user.full_name,
                "role": user.role,
                "tenant_id": str(user.tenant_id) if user.tenant_id else None,
                "mfa_enabled": user.mfa_enabled,
            }


@router.post("/change-password")
async def change_password(body: ChangePasswordRequest, auth: AuthContext = Depends(get_current_auth)) -> dict:
    if body.current_password == body.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "UBO-1005", "message": "New password must differ from current password"},
        )
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (await session.execute(select(User).where(User.id == auth.user_id))).scalar_one_or_none()
            if not user or not verify_password(body.current_password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Current password is incorrect"},
                )
            user.password_hash = hash_password(body.new_password)
            now = datetime.now(timezone.utc)
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.user_id == auth.user_id,
                    UserSession.id != auth.session_id,
                    UserSession.logout_at.is_(None),
                )
                .values(logout_at=now, ended_reason="PASSWORD_CHANGED")
            )
            if auth.tenant_id is not None:
                await session.execute(
                    text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
                    {"tenant_id": str(auth.tenant_id)},
                )
                await append_audit_log(
                    session,
                    tenant_id=auth.tenant_id,
                    actor_id=auth.user_id,
                    action="USER_PASSWORD_CHANGED",
                    target_type="USER",
                    target_id=auth.user_id,
                    payload={},
                )
    return {"status": "password_updated"}


@router.post("/mfa/setup")
async def start_mfa_setup(
    body: MfaSetupRequest,
    auth: AuthContext = Depends(get_current_auth),
) -> dict:
    secret = pyotp.random_base32()
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (
                await session.execute(select(User).where(User.id == auth.user_id))
            ).scalar_one_or_none()
            if not user or not verify_password(body.current_password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Current password is incorrect"},
                )
            if user.mfa_enabled:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "UBO-1004", "message": "MFA is already enabled"},
                )
            user.totp_secret = encrypt_pii(secret, aad=f"totp:{user.id}")
            email = user.email
            await _audit_mfa_event(session, auth, "MFA_ENROLLMENT_STARTED")

    return {
        "secret": secret,
        "provisioning_uri": pyotp.TOTP(secret).provisioning_uri(
            name=email,
            issuer_name=settings.PLATFORM_NAME,
        ),
    }


@router.post("/mfa/confirm")
async def confirm_mfa_setup(
    body: MfaCodeRequest,
    auth: AuthContext = Depends(get_current_auth),
) -> dict:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (
                await session.execute(select(User).where(User.id == auth.user_id))
            ).scalar_one_or_none()
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "UBO-1002", "message": "User not found"},
                )
            if user.mfa_enabled:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "UBO-1004", "message": "MFA is already enabled"},
                )
            try:
                secret = _load_totp_secret(user)
            except ValueError:
                secret = None
            if not secret:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "UBO-1004", "message": "Start MFA enrollment before confirming"},
                )
            if not verify_totp(secret, body.code):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"code": "UBO-1004", "message": "Invalid authenticator code"},
                )
            user.mfa_enabled = True
            now = datetime.now(timezone.utc)
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.user_id == auth.user_id,
                    UserSession.id != auth.session_id,
                    UserSession.logout_at.is_(None),
                )
                .values(logout_at=now, ended_reason="MFA_ENABLED")
            )
            await _audit_mfa_event(session, auth, "MFA_ENABLED")
    return {"mfa_enabled": True}


@router.post("/mfa/disable")
async def disable_mfa(
    body: MfaDisableRequest,
    auth: AuthContext = Depends(get_current_auth),
) -> dict:
    async with AsyncSessionLocal() as session:
        async with session.begin():
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            user = (
                await session.execute(select(User).where(User.id == auth.user_id))
            ).scalar_one_or_none()
            if not user or not verify_password(body.current_password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Current password is incorrect"},
                )
            if not user.mfa_enabled:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "UBO-1004", "message": "MFA is not enabled"},
                )
            try:
                secret = _load_totp_secret(user)
            except ValueError:
                secret = None
            if not verify_totp(secret, body.code):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1004", "message": "Invalid authenticator code"},
                )
            user.mfa_enabled = False
            user.totp_secret = None
            now = datetime.now(timezone.utc)
            await session.execute(
                update(UserSession)
                .where(
                    UserSession.user_id == auth.user_id,
                    UserSession.id != auth.session_id,
                    UserSession.logout_at.is_(None),
                )
                .values(logout_at=now, ended_reason="MFA_DISABLED")
            )
            await _audit_mfa_event(session, auth, "MFA_DISABLED")
    return {"status": "mfa_disabled"}

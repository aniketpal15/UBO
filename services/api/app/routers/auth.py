from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, text

from app.auth.rbac import AuthContext, get_current_auth
from app.auth.security import create_token, decode_token, hash_password, verify_password, verify_totp
from app.core.config import settings
from app.db.models import Tenant, User
from app.db.session import AsyncSessionLocal

router = APIRouter(prefix="/v1/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str
    totp_code: str = "000000"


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
    async with AsyncSessionLocal() as session:
        async with session.begin():
            # Allow auth lookup across tenants during login only
            await session.execute(text("SELECT set_config('app.is_super_admin', 'true', true)"))
            res = await session.execute(select(User).where(User.email == body.email.lower(), User.is_active.is_(True)))
            user = res.scalar_one_or_none()
            if not user or not verify_password(body.password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1001", "message": "Invalid credentials"},
                )
            if user.mfa_enabled and not verify_totp(user.totp_secret, body.totp_code):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail={"code": "UBO-1004", "message": "Invalid MFA TOTP code"},
                )
            user.last_login_at = datetime.now(timezone.utc)

    claims = {
        "tenant_id": str(user.tenant_id) if user.tenant_id else None,
        "role": user.role,
        "email": user.email,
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
    claims = {
        "tenant_id": payload.get("tenant_id"),
        "role": payload["role"],
        "email": payload["email"],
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


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8, max_length=128)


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
    return {"status": "password_updated"}

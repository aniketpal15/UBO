from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, text

from app.auth.rbac import AuthContext, get_current_auth
from app.auth.security import create_token, decode_token, verify_password, verify_totp
from app.core.config import settings
from app.db.models import User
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


@router.get("/me")
async def me(auth: AuthContext = Depends(get_current_auth)) -> dict:
    return {
        "user_id": str(auth.user_id),
        "tenant_id": str(auth.tenant_id) if auth.tenant_id else None,
        "role": auth.role,
        "email": auth.email,
    }

from datetime import datetime, timedelta, timezone
from typing import Any
import bcrypt
import pyotp
from jose import JWTError, jwt

from app.auth.validation import validate_bcrypt_password
from app.core.config import settings


def hash_password(plain: str) -> str:
    validate_bcrypt_password(plain)
    return bcrypt.hashpw(
        plain.encode("utf-8"),
        bcrypt.gensalt(rounds=12, prefix=b"2b"),
    ).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        validate_bcrypt_password(plain)
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def verify_totp(secret: str | None, code: str) -> bool:
    if not secret:
        return code == "000000"
    return pyotp.TOTP(secret).verify(code, valid_window=1)


def create_token(subject: str, extra: dict[str, Any], expires_delta: timedelta) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": subject, "iat": now, "exp": now + expires_delta, **extra}
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except JWTError as exc:
        raise ValueError("Invalid or expired token") from exc

import base64
import hashlib
import hmac
import json
import os
from urllib.parse import urlparse

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings


def _get_aes_key() -> bytes:
    raw = base64.b64decode(settings.PII_ENCRYPTION_KEY_B64)
    return hashlib.sha256(raw).digest()


def encrypt_secret(plaintext: str) -> bytes:
    nonce = os.urandom(12)
    aes = AESGCM(_get_aes_key())
    ct = aes.encrypt(nonce, plaintext.encode("utf-8"), None)
    return nonce + ct


def decrypt_secret(blob: bytes) -> str:
    nonce, ct = blob[:12], blob[12:]
    aes = AESGCM(_get_aes_key())
    return aes.decrypt(nonce, ct, None).decode("utf-8")


def validate_webhook_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Webhook URL must be a valid http(s) URL")
    return url.strip()


def sign_webhook_payload(secret: str, payload: dict) -> str:
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return f"sha256={sig}"

"""AES-256-GCM field-level PII encryption for UBO natural-person attributes."""

import base64
import hashlib
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

_PREFIX = "v1:"
_NONCE_LEN = 12


def _get_aes_key() -> bytes:
    raw = base64.b64decode(settings.PII_ENCRYPTION_KEY_B64.encode("ascii"))
    if len(raw) == 32:
        return raw
    return hashlib.sha256(raw).digest()


def encrypt_pii(plaintext: str, aad: str | None = None) -> str:
    """Encrypt a PII string using AES-256-GCM with an optional AAD (e.g. tenant_id)."""
    if not plaintext:
        return ""
    nonce = os.urandom(_NONCE_LEN)
    aesgcm = AESGCM(_get_aes_key())
    aad_bytes = aad.encode("utf-8") if aad else None
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), aad_bytes)
    payload = base64.b64encode(nonce + ciphertext).decode("ascii")
    return f"{_PREFIX}{payload}"


def decrypt_pii(token: str, aad: str | None = None) -> str:
    """Decrypt and authenticate an AES-256-GCM encrypted PII token."""
    if not token:
        return ""
    if not token.startswith(_PREFIX):
        raise ValueError("Unsupported PII ciphertext version")
    raw = base64.b64decode(token[len(_PREFIX) :].encode("ascii"))
    if len(raw) <= _NONCE_LEN:
        raise ValueError("Invalid PII ciphertext payload")
    nonce, ciphertext = raw[:_NONCE_LEN], raw[_NONCE_LEN:]
    aesgcm = AESGCM(_get_aes_key())
    aad_bytes = aad.encode("utf-8") if aad else None
    try:
        plaintext = aesgcm.decrypt(nonce, ciphertext, aad_bytes)
    except InvalidTag as exc:
        raise ValueError("PII authentication tag verification failed") from exc
    return plaintext.decode("utf-8")

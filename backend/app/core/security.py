"""Password hashing (Argon2/bcrypt), JWT auth tokens, and signed URL helpers."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from backend.app.core.config import Settings

_argon2 = PasswordHasher()
JWT_ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    """Hash a password using Argon2id."""
    return _argon2.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a password against either an Argon2 or bcrypt hash."""
    if not password_hash:
        return False
    if password_hash.startswith("$argon2"):
        try:
            return _argon2.verify(password_hash, plain_password)
        except VerifyMismatchError:
            return False
    if password_hash.startswith("$2"):
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    return False


def create_token(
    subject: str,
    role: str,
    token_type: str,
    settings: Settings,
    expires_delta: timedelta,
) -> str:
    """Create a signed JWT token with explicit type claim."""
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "role": role,
        "type": token_type,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm=JWT_ALGORITHM)


def create_token_pair(user_id: str, role: str, settings: Settings) -> dict[str, Any]:
    """Issue access + refresh JWT pair."""
    access = create_token(
        subject=user_id,
        role=role,
        token_type="access",
        settings=settings,
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
    )
    refresh = create_token(
        subject=user_id,
        role=role,
        token_type="refresh",
        settings=settings,
        expires_delta=timedelta(days=settings.refresh_token_expire_days),
    )
    return {
        "access_token": access,
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
    }


def decode_token(token: str, settings: Settings, expected_type: str | None = None) -> dict[str, Any]:
    """Decode and validate a JWT token, optionally enforcing token type."""
    payload = jwt.decode(token, settings.secret_key, algorithms=[JWT_ALGORITHM])
    if expected_type and payload.get("type") != expected_type:
        raise jwt.InvalidTokenError(f"Expected {expected_type} token")
    return payload


def sign_storage_object(
    owner_id: str,
    object_key: str,
    settings: Settings,
    ttl_seconds: int | None = None,
) -> tuple[int, str]:
    """Generate expiry epoch and HMAC-SHA256 signature for private object access."""
    ttl = ttl_seconds if ttl_seconds is not None else settings.signed_url_ttl_seconds
    expires = int(time.time()) + ttl
    msg = f"{owner_id}:{object_key}:{expires}".encode()
    sig = hmac.new(settings.secret_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return expires, sig


def verify_storage_signature(
    owner_id: str,
    object_key: str,
    expires: int,
    signature: str,
    settings: Settings,
) -> bool:
    """Verify short-lived HMAC signature in constant time."""
    if expires < int(time.time()):
        return False
    msg = f"{owner_id}:{object_key}:{expires}".encode()
    expected = hmac.new(settings.secret_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return secrets.compare_digest(expected, signature)

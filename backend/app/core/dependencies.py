"""FastAPI dependencies for authentication, authorization, DB, and storage."""
from __future__ import annotations

from typing import Any

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.core.config import Settings, get_settings
from backend.app.core.database import DatabaseManager
from backend.app.core.security import decode_token
from backend.app.core.storage import PrivateStorageService
from backend.app.utils.serializers import serialize_doc

bearer_scheme = HTTPBearer(auto_error=False)


def get_db_manager(request: Request) -> DatabaseManager:
    return request.app.state.db_manager


def get_storage_service(settings: Settings = Depends(get_settings)) -> PrivateStorageService:
    return PrivateStorageService(settings)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db_manager: DatabaseManager = Depends(get_db_manager),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """Authenticate Bearer JWT access token and return user document."""
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        payload = decode_token(credentials.credentials, settings, expected_type="access")
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")

    from bson import ObjectId

    query: dict[str, Any] = {"_id": ObjectId(user_id)} if ObjectId.is_valid(user_id) else {"_id": user_id}
    user = await db_manager.db["users"].find_one(query)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return serialize_doc(user)


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db_manager: DatabaseManager = Depends(get_db_manager),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any] | None:
    """Return authenticated user if Bearer token is valid, otherwise None."""
    if not credentials or not credentials.credentials:
        return None
    try:
        return await get_current_user(credentials, db_manager, settings)
    except HTTPException:
        return None


async def require_admin(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    """Require authenticated admin role."""
    if user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user

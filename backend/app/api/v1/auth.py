"""Authentication endpoints: register, login, refresh, and current user."""
from __future__ import annotations

from typing import Any

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.app.core.config import Settings, get_settings
from backend.app.core.dependencies import get_current_user
from backend.app.core.security import (
    create_token_pair,
    decode_token,
    hash_password,
    verify_password,
)
from backend.app.schemas import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserPublic,
)
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/auth", tags=["auth"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(
    body: RegisterRequest,
    container: ServiceContainer = Depends(_container),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    existing = await container.user_repo.get_by_email(body.email)
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    user = await container.user_repo.create_user(
        name=body.name,
        email=body.email,
        password_hash=hash_password(body.password),
        role="customer",
    )
    return create_token_pair(user["id"], user["role"], settings)


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    container: ServiceContainer = Depends(_container),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    user = await container.user_repo.get_by_email(body.email)
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    return create_token_pair(user["id"], user["role"], settings)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_tokens(
    body: RefreshRequest,
    container: ServiceContainer = Depends(_container),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    try:
        payload = decode_token(body.refresh_token, settings, expected_type="refresh")
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token") from exc

    user = await container.user_repo.get_by_id(str(payload.get("sub", "")))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return create_token_pair(user["id"], user["role"], settings)


@router.get("/me", response_model=UserPublic)
async def get_me(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return current_user

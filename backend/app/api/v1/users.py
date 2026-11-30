"""User profile, preferences, history, and recommendation feedback endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request

from backend.app.core.dependencies import get_current_user
from backend.app.schemas import FeedbackRequest, UpdateProfileRequest, UserPreferences, UserPublic
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/users", tags=["users"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.put("/profile", response_model=UserPublic)
async def update_profile(
    body: UpdateProfileRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    updates: dict[str, Any] = {}
    if body.name is not None:
        updates["name"] = body.name.strip()
    if body.preferences is not None:
        updates["preferences"] = body.preferences.model_dump()
    updated = await container.user_repo.update_profile(current_user["id"], updates)
    return updated or current_user


@router.put("/preferences", response_model=UserPublic)
async def update_preferences(
    body: UserPreferences,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    updated = await container.user_repo.update_profile(
        current_user["id"],
        {"preferences": body.model_dump()},
    )
    return updated or current_user


@router.get("/history")
async def get_user_history(
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    recent_ids = current_user.get("recently_viewed", [])
    recent_products = await container.product_repo.get_by_ids(recent_ids, active_only=True)
    feedback = await container.user_repo.list_feedback_by_user(current_user["id"])
    return {
        "recently_viewed": recent_products,
        "feedback": feedback,
    }


@router.post("/feedback")
async def submit_feedback(
    body: FeedbackRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    return await container.user_repo.add_feedback(
        user_id=current_user["id"],
        product_id=body.product_id,
        feedback_type=body.type,
        rating=body.rating,
        action=body.action,
    )

"""Wishlist endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.app.core.dependencies import get_current_user
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/wishlist", tags=["wishlist"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


@router.get("")
async def get_wishlist(
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    ids = await container.user_repo.get_wishlist_ids(current_user["id"])
    products = await container.product_repo.get_by_ids(ids, active_only=True)
    return {"product_ids": [p["id"] for p in products], "products": products}


@router.post("/{product_id}")
async def add_to_wishlist(
    product_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    product = await container.product_repo.get_by_id(product_id)
    if not product or not product.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")
    ids = await container.user_repo.add_to_wishlist(current_user["id"], product["id"])
    products = await container.product_repo.get_by_ids(ids, active_only=True)
    return {"product_ids": [p["id"] for p in products], "products": products}


@router.delete("/{product_id}")
async def remove_from_wishlist(
    product_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    ids = await container.user_repo.remove_from_wishlist(current_user["id"], product_id)
    products = await container.product_repo.get_by_ids(ids, active_only=True)
    return {"product_ids": [p["id"] for p in products], "products": products}

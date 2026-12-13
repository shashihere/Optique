"""API v1 router registration."""
from __future__ import annotations

from fastapi import APIRouter

from backend.app.api.v1 import (
    admin,
    auth,
    comparison,
    face_analysis,
    media,
    products,
    stylist,
    tryon,
    users,
    wishlist,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(products.router)
api_router.include_router(stylist.router)
api_router.include_router(face_analysis.router)
api_router.include_router(media.router)
api_router.include_router(tryon.router)
api_router.include_router(wishlist.router)
api_router.include_router(comparison.router)
api_router.include_router(admin.router)

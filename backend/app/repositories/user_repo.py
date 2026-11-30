"""User, wishlist, and feedback MongoDB repository."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from backend.app.utils.serializers import serialize_doc, to_object_id


class UserRepository:
    """Data-access layer for users, preferences, wishlists, and feedback."""

    def __init__(self, db: Any) -> None:
        self.users = db["users"]
        self.wishlists = db["wishlists"]
        self.feedback = db["feedback"]

    async def get_by_email(self, email: str) -> dict[str, Any] | None:
        doc = await self.users.find_one({"email": email.lower().strip()})
        return serialize_doc(doc) if doc else None

    async def get_by_id(self, user_id: str) -> dict[str, Any] | None:
        doc = await self.users.find_one({"_id": to_object_id(user_id)})
        return serialize_doc(doc) if doc else None

    async def create_user(
        self,
        name: str,
        email: str,
        password_hash: str,
        role: str = "customer",
    ) -> dict[str, Any]:
        now = datetime.now(UTC)
        doc = {
            "name": name.strip(),
            "email": email.lower().strip(),
            "password_hash": password_hash,
            "role": role,
            "preferences": {
                "budget_min": 500,
                "budget_max": 5000,
                "preferred_shapes": [],
                "preferred_colors": [],
                "usage": [],
                "consent_face_analysis": False,
                "consent_image_retention": False,
                "consent_openai_tryon": False,
            },
            "recently_viewed": [],
            "created_at": now,
        }
        res = await self.users.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def update_profile(self, user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if updates:
            await self.users.update_one({"_id": to_object_id(user_id)}, {"$set": updates})
        return await self.get_by_id(user_id)

    async def record_recently_viewed(self, user_id: str, product_id: str) -> None:
        user = await self.get_by_id(user_id)
        if not user:
            return
        history = [pid for pid in user.get("recently_viewed", []) if pid != product_id]
        history.insert(0, product_id)
        await self.users.update_one(
            {"_id": to_object_id(user_id)},
            {"$set": {"recently_viewed": history[:20]}},
        )

    async def get_wishlist_ids(self, user_id: str) -> list[str]:
        doc = await self.wishlists.find_one({"user_id": user_id})
        return list(doc.get("product_ids", [])) if doc else []

    async def add_to_wishlist(self, user_id: str, product_id: str) -> list[str]:
        now = datetime.now(UTC)
        ids = await self.get_wishlist_ids(user_id)
        if product_id not in ids:
            ids.append(product_id)
        await self.wishlists.update_one(
            {"user_id": user_id},
            {"$set": {"user_id": user_id, "product_ids": ids, "updated_at": now}},
            upsert=True,
        )
        return ids

    async def remove_from_wishlist(self, user_id: str, product_id: str) -> list[str]:
        now = datetime.now(UTC)
        ids = [pid for pid in await self.get_wishlist_ids(user_id) if pid != product_id]
        await self.wishlists.update_one(
            {"user_id": user_id},
            {"$set": {"user_id": user_id, "product_ids": ids, "updated_at": now}},
            upsert=True,
        )
        return ids

    async def add_feedback(
        self,
        user_id: str,
        product_id: str,
        feedback_type: str,
        rating: int,
        action: str,
    ) -> dict[str, Any]:
        doc = {
            "user_id": user_id,
            "product_id": product_id,
            "type": feedback_type,
            "rating": rating,
            "action": action,
            "created_at": datetime.now(UTC),
        }
        res = await self.feedback.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def list_feedback_by_user(self, user_id: str) -> list[dict[str, Any]]:
        cursor = self.feedback.find({"user_id": user_id}).sort("created_at", -1).limit(50)
        return [serialize_doc(doc) async for doc in cursor]

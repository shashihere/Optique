"""8 Stylist agent tools wired to MongoDB repositories, RAG recommendation, and Try-On."""
from __future__ import annotations

from typing import Any

from ai_engine.rag.recommendation import RecommendationEngine
from backend.app.repositories.product_repo import ProductRepository
from backend.app.repositories.session_repo import SessionRepository
from backend.app.repositories.user_repo import UserRepository


class StylistToolset:
    """Provides the 8 domain tools executed by LangGraph nodes."""

    def __init__(
        self,
        *,
        product_repo: ProductRepository,
        user_repo: UserRepository,
        session_repo: SessionRepository,
        recommendation_engine: RecommendationEngine,
    ) -> None:
        self.product_repo = product_repo
        self.user_repo = user_repo
        self.session_repo = session_repo
        self.recommendation_engine = recommendation_engine

    async def search_products(
        self,
        *,
        query: str,
        preferences: dict[str, Any] | None = None,
        face_analysis: dict[str, Any] | None = None,
        explicit_filters: dict[str, Any] | None = None,
        limit: int = 6,
    ) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        return await self.recommendation_engine.recommend(
            query=query,
            preferences=preferences,
            face_analysis=face_analysis,
            explicit_filters=explicit_filters,
            limit=limit,
        )

    async def get_product_details(self, product_id: str) -> dict[str, Any] | None:
        return await self.product_repo.get_by_id(product_id)

    async def get_user_preferences(self, user_id: str) -> dict[str, Any]:
        user = await self.user_repo.get_by_id(user_id)
        return dict(user.get("preferences", {})) if user else {}

    async def get_face_analysis(self, user_id: str) -> dict[str, Any] | None:
        return await self.session_repo.get_latest_face_analysis(user_id)

    async def compare_products(self, product_ids: list[str]) -> dict[str, Any]:
        products = await self.product_repo.get_by_ids(product_ids, active_only=True)
        if len(products) < 2:
            return {"products": products, "highlights": ["Select at least two active products to compare."]}

        cheapest = min(products, key=lambda p: int(p["price"]))
        highest_rated = max(products, key=lambda p: float(p.get("rating", 0.0)))
        widest = max(products, key=lambda p: int(p.get("specifications", {}).get("frame_width_mm", 0)))

        highlights = [
            f"Best value: {cheapest['name']} at ₹{cheapest['price']:,}",
            f"Highest rated: {highest_rated['name']} ({highest_rated.get('rating', 4.5)}★)",
            f"Widest fit: {widest['name']} ({widest.get('specifications', {}).get('frame_width_mm', 138)} mm frame width)",
        ]
        return {"products": products, "highlights": highlights}

    async def add_to_wishlist(self, user_id: str, product_id: str) -> list[str]:
        return await self.user_repo.add_to_wishlist(user_id, product_id)

    async def get_similar_products(
        self,
        product_id: str,
        *,
        price_max: int | None = None,
        limit: int = 6,
    ) -> list[dict[str, Any]]:
        anchor = await self.product_repo.get_by_id(product_id)
        if not anchor:
            return []
        specs = anchor.get("specifications", {})
        query = (
            f"{specs.get('color', '')} {specs.get('material', '')} "
            f"{specs.get('shape', '')} {anchor.get('category', '')}"
        )
        filters: dict[str, Any] = {"category": anchor.get("category")}
        if price_max is not None:
            filters["price_max"] = price_max
        ranked, _ = await self.recommendation_engine.recommend(
            query=query,
            explicit_filters=filters,
            limit=limit + 2,
        )
        return [entry for entry in ranked if entry["product"]["id"] != anchor["id"]][:limit]

    async def start_virtual_tryon(self, user_id: str, product_id: str) -> dict[str, Any]:
        product = await self.product_repo.get_by_id(product_id)
        return {
            "type": "open_virtual_tryon",
            "user_id": user_id,
            "product_id": product_id,
            "product_name": product.get("name") if product else None,
            "tryon_asset": (product.get("images") or {}).get("tryon_asset") if product else None,
            "route": f"/try-on?productId={product_id}",
        }

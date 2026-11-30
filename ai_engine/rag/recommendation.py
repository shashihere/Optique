"""Recommendation orchestration tying hybrid retrieval, reranking, and explanations together."""
from __future__ import annotations

from typing import Any

from ai_engine.rag.context_builder import build_product_explanation
from ai_engine.retrieval.hybrid_search import HybridSearcher
from ai_engine.retrieval.reranker import rerank_products
from backend.app.repositories.product_repo import ProductRepository


class RecommendationEngine:
    """Retrieves candidates via Qdrant hybrid search, hydrates from MongoDB, and reranks."""

    def __init__(self, hybrid_searcher: HybridSearcher, product_repo: ProductRepository) -> None:
        self.hybrid_searcher = hybrid_searcher
        self.product_repo = product_repo

    async def recommend(
        self,
        *,
        query: str,
        preferences: dict[str, Any] | None = None,
        face_analysis: dict[str, Any] | None = None,
        explicit_filters: dict[str, Any] | None = None,
        limit: int = 8,
    ) -> tuple[list[dict[str, Any]], dict[str, Any]]:
        search_query = query.strip() or "stylish lightweight everyday eyeglasses"
        hits, extracted_filters = self.hybrid_searcher.search(
            search_query,
            filters=explicit_filters,
            limit=max(16, limit * 2),
        )

        hit_ids = [h["product_id"] for h in hits]
        raw_scores = {h["product_id"]: float(h["rrf_score"]) for h in hits}
        products = await self.product_repo.get_by_ids(hit_ids, active_only=True)

        # Fallback to direct MongoDB filter query if Qdrant index is empty or sparse
        if not products:
            products, _ = await self.product_repo.list_products(
                category=extracted_filters.get("category"),
                shape=extracted_filters.get("shape"),
                material=extracted_filters.get("material"),
                color=extracted_filters.get("color"),
                price_min=extracted_filters.get("price_min"),
                price_max=extracted_filters.get("price_max"),
                active_only=True,
                page_size=max(16, limit * 2),
            )
            raw_scores = {p["id"]: max(0.2, 1.0 - idx * 0.05) for idx, p in enumerate(products)}

        # Enforce hard price/category constraints against authoritative MongoDB records
        price_max = (explicit_filters or {}).get("price_max") or extracted_filters.get("price_max")
        price_min = (explicit_filters or {}).get("price_min") or extracted_filters.get("price_min")
        category = (explicit_filters or {}).get("category") or extracted_filters.get("category")
        filtered_products = []
        for p in products:
            if not p.get("is_active", True):
                continue
            if price_max is not None and int(p.get("price", 0)) > int(price_max):
                continue
            if price_min is not None and int(p.get("price", 0)) < int(price_min):
                continue
            if category and p.get("category") != category:
                continue
            filtered_products.append(p)

        merged_prefs = dict(preferences or {})
        if price_max is not None:
            merged_prefs["budget_max"] = price_max
        if extracted_filters.get("shape"):
            merged_prefs["preferred_shapes"] = [extracted_filters["shape"]]
        if extracted_filters.get("color"):
            merged_prefs["preferred_colors"] = [extracted_filters["color"]]

        face_shape = face_analysis.get("face_shape") if face_analysis else None
        ranked = rerank_products(
            filtered_products,
            raw_scores,
            preferences=merged_prefs,
            face_shape=face_shape,
            desired_usage=extracted_filters.get("usage"),
        )[:limit]

        for entry in ranked:
            entry["explanation"] = build_product_explanation(
                entry["product"],
                preferences=merged_prefs,
                face_analysis=face_analysis,
            )

        return ranked, extracted_filters

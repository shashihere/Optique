"""Dense vector retrieval on Qdrant eyewear_text and eyewear_images collections."""
from __future__ import annotations

from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.models import FieldCondition, Filter, MatchValue, Range


def build_qdrant_filter(filters: dict[str, Any] | None = None) -> Filter:
    """Build Qdrant payload Filter enforcing active products and optional attributes."""
    must: list[Any] = [FieldCondition(key="is_active", match=MatchValue(value=True))]
    if not filters:
        return Filter(must=must)

    if filters.get("category"):
        must.append(FieldCondition(key="category", match=MatchValue(value=str(filters["category"]))))
    if filters.get("shape"):
        must.append(FieldCondition(key="shape", match=MatchValue(value=str(filters["shape"]).lower())))
    if filters.get("material"):
        must.append(FieldCondition(key="material", match=MatchValue(value=str(filters["material"]).lower())))
    if filters.get("color"):
        must.append(FieldCondition(key="color", match=MatchValue(value=str(filters["color"]).lower())))

    price_min = filters.get("price_min")
    price_max = filters.get("price_max")
    if price_min is not None or price_max is not None:
        must.append(
            FieldCondition(
                key="price",
                range=Range(
                    gte=float(price_min) if price_min is not None else None,
                    lte=float(price_max) if price_max is not None else None,
                ),
            )
        )
    return Filter(must=must)


class DenseSearcher:
    """Performs dense BGE text search and OpenCLIP visual search on Qdrant."""

    def __init__(
        self,
        qdrant: QdrantClient,
        text_collection: str = "eyewear_text",
        image_collection: str = "eyewear_images",
    ) -> None:
        self.qdrant = qdrant
        self.text_collection = text_collection
        self.image_collection = image_collection

    def search_text(
        self,
        query_vector: list[float],
        filters: dict[str, Any] | None = None,
        limit: int = 20,
    ) -> list[dict[str, Any]]:
        q_filter = build_qdrant_filter(filters)
        resp = self.qdrant.query_points(
            collection_name=self.text_collection,
            query=query_vector,
            using="dense",
            query_filter=q_filter,
            limit=limit,
            with_payload=True,
        )
        return [
            {
                "product_id": str(pt.payload["product_id"]),
                "score": float(pt.score),
                "payload": pt.payload or {},
            }
            for pt in resp.points
            if pt.payload and pt.payload.get("product_id")
        ]

    def search_image(
        self,
        image_vector: list[float],
        filters: dict[str, Any] | None = None,
        limit: int = 12,
    ) -> list[dict[str, Any]]:
        q_filter = build_qdrant_filter(filters)
        resp = self.qdrant.query_points(
            collection_name=self.image_collection,
            query=image_vector,
            query_filter=q_filter,
            limit=limit,
            with_payload=True,
        )
        return [
            {
                "product_id": str(pt.payload["product_id"]),
                "score": float(pt.score),
                "payload": pt.payload or {},
            }
            for pt in resp.points
            if pt.payload and pt.payload.get("product_id")
        ]

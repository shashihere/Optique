"""Product catalog MongoDB repository (source of truth)."""
from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

from backend.app.utils.serializers import serialize_doc, to_object_id


class ProductRepository:
    """Data-access layer for eyewear products."""

    def __init__(self, db: Any) -> None:
        self.products = db["products"]

    async def create(self, payload: dict[str, Any]) -> dict[str, Any]:
        now = datetime.now(UTC)
        doc = {**payload, "created_at": payload.get("created_at") or now}
        res = await self.products.insert_one(doc)
        doc["_id"] = res.inserted_id
        return serialize_doc(doc)

    async def upsert_by_external_id(self, payload: dict[str, Any]) -> dict[str, Any]:
        ext_id = payload.get("external_id")
        if not ext_id:
            return await self.create(payload)
        existing = await self.products.find_one({"external_id": ext_id})
        if existing:
            updates = {k: v for k, v in payload.items() if k != "created_at"}
            await self.products.update_one({"_id": existing["_id"]}, {"$set": updates})
            refreshed = await self.products.find_one({"_id": existing["_id"]})
            return serialize_doc(refreshed)
        return await self.create(payload)

    async def get_by_id(self, product_id: str) -> dict[str, Any] | None:
        doc = await self.products.find_one({"_id": to_object_id(product_id)})
        if not doc:
            doc = await self.products.find_one({"external_id": product_id})
        return serialize_doc(doc) if doc else None

    async def get_by_ids(self, product_ids: list[str], active_only: bool = True) -> list[dict[str, Any]]:
        if not product_ids:
            return []
        oid_list = [to_object_id(pid) for pid in product_ids]
        query: dict[str, Any] = {
            "$or": [{"_id": {"$in": oid_list}}, {"external_id": {"$in": product_ids}}]
        }
        if active_only:
            query["is_active"] = True
        docs = [serialize_doc(d) async for d in self.products.find(query)]
        by_key: dict[str, dict[str, Any]] = {}
        for d in docs:
            by_key[d["id"]] = d
            if d.get("external_id"):
                by_key[d["external_id"]] = d
        return [by_key[pid] for pid in product_ids if pid in by_key]

    async def update(self, product_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if not updates:
            return await self.get_by_id(product_id)
        await self.products.update_one({"_id": to_object_id(product_id)}, {"$set": updates})
        return await self.get_by_id(product_id)

    async def delete(self, product_id: str) -> bool:
        res = await self.products.delete_one({"_id": to_object_id(product_id)})
        return bool(res.deleted_count)

    async def delete_by_source(self, source: str) -> int:
        res = await self.products.delete_many({"source": source})
        return int(res.deleted_count)

    async def list_products(
        self,
        *,
        q: str | None = None,
        category: str | None = None,
        shape: str | None = None,
        material: str | None = None,
        color: str | None = None,
        brand: str | None = None,
        price_min: int | None = None,
        price_max: int | None = None,
        active_only: bool = True,
        featured_only: bool = False,
        sort: str = "featured",
        page: int = 1,
        page_size: int = 24,
    ) -> tuple[list[dict[str, Any]], int]:
        query: dict[str, Any] = {}
        if active_only:
            query["is_active"] = True
        if featured_only:
            query["is_featured"] = True
        if category:
            query["category"] = category
        if shape:
            query["specifications.shape"] = shape.lower()
        if material:
            query["specifications.material"] = material.lower()
        if color:
            query["specifications.color"] = {"$regex": re.escape(color), "$options": "i"}
        if brand:
            query["brand"] = {"$regex": re.escape(brand), "$options": "i"}
        if price_min is not None or price_max is not None:
            price_filter: dict[str, Any] = {}
            if price_min is not None:
                price_filter["$gte"] = price_min
            if price_max is not None:
                price_filter["$lte"] = price_max
            query["price"] = price_filter
        if q:
            regex = re.escape(q.strip())
            query["$or"] = [
                {"name": {"$regex": regex, "$options": "i"}},
                {"brand": {"$regex": regex, "$options": "i"}},
                {"description": {"$regex": regex, "$options": "i"}},
                {"tags": {"$regex": regex, "$options": "i"}},
                {"specifications.shape": {"$regex": regex, "$options": "i"}},
                {"specifications.color": {"$regex": regex, "$options": "i"}},
            ]

        sort_spec: list[tuple[str, int]]
        if sort == "price_asc":
            sort_spec = [("price", 1), ("rating", -1)]
        elif sort == "price_desc":
            sort_spec = [("price", -1), ("rating", -1)]
        elif sort == "rating":
            sort_spec = [("rating", -1), ("ratings_count", -1)]
        elif sort == "newest":
            sort_spec = [("created_at", -1)]
        else:
            sort_spec = [("is_featured", -1), ("rating", -1), ("created_at", -1)]

        total = await self.products.count_documents(query)
        skip = max(0, (page - 1) * page_size)
        cursor = self.products.find(query).sort(sort_spec).skip(skip).limit(page_size)
        items = [serialize_doc(doc) async for doc in cursor]
        return items, total

    async def list_all_active(self) -> list[dict[str, Any]]:
        cursor = self.products.find({"is_active": True})
        return [serialize_doc(doc) async for doc in cursor]

"""Qdrant vector indexing for BGE dense, BM25 sparse, and OpenCLIP image embeddings."""
from __future__ import annotations

import hashlib
import logging
import re
import uuid
from datetime import UTC, datetime
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    PayloadSchemaType,
    PointStruct,
    SparseVector,
    SparseVectorParams,
    VectorParams,
)

from ai_engine.embeddings.image_embeddings import ImageEmbedder
from ai_engine.embeddings.text_embeddings import TextEmbedder

logger = logging.getLogger(__name__)

TOKEN_RE = re.compile(r"[a-z0-9]+")

QDRANT_PAYLOAD_INDEXES: dict[str, PayloadSchemaType] = {
    "is_active": PayloadSchemaType.BOOL,
    "category": PayloadSchemaType.KEYWORD,
    "shape": PayloadSchemaType.KEYWORD,
    "material": PayloadSchemaType.KEYWORD,
    "color": PayloadSchemaType.KEYWORD,
    "price": PayloadSchemaType.FLOAT,
}


def ensure_payload_indexes(qdrant: QdrantClient, *collection_names: str) -> None:
    """Ensure Qdrant Cloud payload indexes exist for all fields used by build_qdrant_filter."""
    for name in collection_names:
        try:
            existing = set((qdrant.get_collection(name).payload_schema or {}).keys())
        except Exception as exc:
            logger.warning("Failed to inspect payload schema for %s: %s", name, exc)
            existing = set()
        for field_name, schema in QDRANT_PAYLOAD_INDEXES.items():
            if field_name in existing:
                continue
            try:
                qdrant.create_payload_index(
                    collection_name=name,
                    field_name=field_name,
                    field_schema=schema,
                )
            except Exception as exc:
                logger.warning("Failed to create payload index %s.%s: %s", name, field_name, exc)


def text_to_sparse_vector(text: str) -> SparseVector:
    """Convert text into deterministic sparse term-frequency vector for Qdrant sparse search."""
    tokens = TOKEN_RE.findall(text.lower())
    counts: dict[int, float] = {}
    for tok in tokens:
        idx = int.from_bytes(hashlib.blake2b(tok.encode("utf-8"), digest_size=4).digest(), "little") % 65535
        counts[idx] = counts.get(idx, 0.0) + 1.0
    indices = sorted(counts.keys())
    values = [counts[i] for i in indices]
    return SparseVector(indices=indices, values=values)


def product_to_point_uuid(product_id: str) -> str:
    """Deterministic UUIDv5 derived from MongoDB product ID."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"lensly:product:{product_id}"))


def build_product_index_text(product: dict[str, Any]) -> str:
    specs = product.get("specifications", {})
    return (
        f"{product.get('name', '')} {product.get('brand', '')} {product.get('category', '')} "
        f"{specs.get('shape', '')} {specs.get('material', '')} {specs.get('color', '')} "
        f"{specs.get('frame_size', '')} {' '.join(product.get('tags', []))} "
        f"{product.get('description', '')}"
    ).strip()


class ProductIndexer:
    """Indexes MongoDB product records into Qdrant eyewear_text and eyewear_images."""

    def __init__(
        self,
        qdrant: QdrantClient,
        text_embedder: TextEmbedder,
        image_embedder: ImageEmbedder,
        text_collection: str = "eyewear_text",
        image_collection: str = "eyewear_images",
    ) -> None:
        self.qdrant = qdrant
        self.text_embedder = text_embedder
        self.image_embedder = image_embedder
        self.text_collection = text_collection
        self.image_collection = image_collection

    def reset_collections(self) -> None:
        """Recreate text and image collections so deleted/dummy points are purged cleanly."""
        for name in (self.text_collection, self.image_collection):
            try:
                if self.qdrant.collection_exists(collection_name=name):
                    self.qdrant.delete_collection(collection_name=name)
            except Exception as exc:
                logger.warning("Failed to delete Qdrant collection %s during reset: %s", name, exc)
        self.qdrant.create_collection(
            collection_name=self.text_collection,
            vectors_config={"dense": VectorParams(size=self.text_embedder.dim, distance=Distance.COSINE)},
            sparse_vectors_config={"sparse": SparseVectorParams()},
        )
        self.qdrant.create_collection(
            collection_name=self.image_collection,
            vectors_config=VectorParams(size=self.image_embedder.dim, distance=Distance.COSINE),
        )
        ensure_payload_indexes(self.qdrant, self.text_collection, self.image_collection)

    def index_products(self, products: list[dict[str, Any]]) -> dict[str, Any]:
        if not products:
            return {"indexed": 0, "embedding_model_version": self.text_embedder.model_name}
        ensure_payload_indexes(self.qdrant, self.text_collection, self.image_collection)

        texts = [build_product_index_text(p) for p in products]
        dense_vectors = self.text_embedder.embed_documents(texts)

        text_points: list[PointStruct] = []
        image_points: list[PointStruct] = []

        for product, text, dense_vec in zip(products, texts, dense_vectors):
            pid = str(product["id"])
            point_id = product_to_point_uuid(pid)
            specs = product.get("specifications", {})
            payload = {
                "product_id": pid,
                "name": product.get("name"),
                "brand": product.get("brand"),
                "shape": specs.get("shape", "rectangular"),
                "material": specs.get("material", "acetate"),
                "color": specs.get("color", "black"),
                "price": int(product.get("price", 0)),
                "category": product.get("category", "eyeglasses"),
                "tags": product.get("tags", []),
                "is_active": bool(product.get("is_active", True)),
            }

            text_points.append(
                PointStruct(
                    id=point_id,
                    vector={"dense": dense_vec, "sparse": text_to_sparse_vector(text)},
                    payload=payload,
                )
            )

            img_vec = self.image_embedder.embed_placeholder_from_attrs(
                shape=specs.get("shape", "rectangular"),
                color=specs.get("color", "black"),
                category=product.get("category", "eyeglasses"),
            )
            image_points.append(PointStruct(id=point_id, vector=img_vec, payload=payload))

        self.qdrant.upsert(collection_name=self.text_collection, points=text_points)
        self.qdrant.upsert(collection_name=self.image_collection, points=image_points)

        return {
            "indexed": len(products),
            "embedding_model_version": f"{self.text_embedder.backend}:{self.text_embedder.model_name}",
            "indexed_at": datetime.now(UTC),
        }

"""Database (MongoDB + Qdrant) lifecycle and index initialization."""
from __future__ import annotations

import logging
from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, SparseVectorParams, VectorParams

from ai_engine.ingestion.indexing import ensure_payload_indexes
from backend.app.core.config import Settings

logger = logging.getLogger(__name__)


class DatabaseManager:
    """Manages MongoDB and Qdrant clients with clean local/test fallbacks."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.mongo_client: Any = None
        self.db: AsyncIOMotorDatabase | Any = None
        self.qdrant: QdrantClient | None = None
        self.text_vector_dim: int = 384
        self.image_vector_dim: int = 512

    async def connect(self, text_dim: int = 384, image_dim: int = 512) -> None:
        """Connect to MongoDB and Qdrant and ensure indexes/collections exist."""
        self.text_vector_dim = text_dim
        self.image_vector_dim = image_dim

        if self.settings.use_mock_db:
            from mongomock_motor import AsyncMongoMockClient

            self.mongo_client = AsyncMongoMockClient()
            self.db = self.mongo_client[self.settings.database_name]
        else:
            self.mongo_client = AsyncIOMotorClient(
                self.settings.mongodb_uri,
                serverSelectionTimeoutMS=3000,
            )
            self.db = self.mongo_client[self.settings.database_name]
            try:
                await self.db.command("ping")
            except Exception as exc:
                if self.settings.app_env == "development":
                    logger.warning("MongoDB unavailable at %s (%s); falling back to in-memory mock DB", self.settings.mongodb_uri, exc)
                    from mongomock_motor import AsyncMongoMockClient

                    self.mongo_client = AsyncMongoMockClient()
                    self.db = self.mongo_client[self.settings.database_name]
                else:
                    raise

        await self._ensure_mongo_indexes()
        self._connect_qdrant()
        self.ensure_qdrant_collections(text_dim=text_dim, image_dim=image_dim)

    def _connect_qdrant(self) -> None:
        if self.settings.use_mock_db:
            self.qdrant = QdrantClient(":memory:")
            return
        try:
            client = QdrantClient(
                url=self.settings.qdrant_url,
                api_key=self.settings.qdrant_api_key or None,
                timeout=3,
            )
            client.get_collections()
            self.qdrant = client
        except Exception as exc:
            logger.warning("Qdrant server unavailable at %s (%s); using local embedded Qdrant at %s", self.settings.qdrant_url, exc, self.settings.qdrant_local_path)
            self.qdrant = QdrantClient(path=self.settings.qdrant_local_path)

    async def _ensure_mongo_indexes(self) -> None:
        if self.db is None:
            return
        await self.db["users"].create_index("email", unique=True)
        await self.db["products"].create_index("external_id", unique=True, sparse=True)
        await self.db["products"].create_index([("category", 1), ("is_active", 1), ("price", 1)])
        await self.db["products"].create_index("specifications.shape")
        await self.db["face_analyses"].create_index([("user_id", 1), ("created_at", -1)])
        await self.db["conversations"].create_index([("user_id", 1), ("updated_at", -1)])
        await self.db["wishlists"].create_index("user_id", unique=True)
        await self.db["tryon_sessions"].create_index([("user_id", 1), ("created_at", -1)])
        await self.db["feedback"].create_index([("user_id", 1), ("product_id", 1)])
        await self.db["ai_generation_logs"].create_index([("created_at", -1), ("feature", 1)])

    def ensure_qdrant_collections(self, text_dim: int, image_dim: int) -> None:
        """Create eyewear_text (dense + sparse) and eyewear_images collections if missing."""
        if self.qdrant is None:
            return
        existing = {c.name for c in self.qdrant.get_collections().collections}
        if self.settings.qdrant_text_collection not in existing:
            self.qdrant.create_collection(
                collection_name=self.settings.qdrant_text_collection,
                vectors_config={"dense": VectorParams(size=text_dim, distance=Distance.COSINE)},
                sparse_vectors_config={"sparse": SparseVectorParams()},
            )
        if self.settings.qdrant_image_collection not in existing:
            self.qdrant.create_collection(
                collection_name=self.settings.qdrant_image_collection,
                vectors_config=VectorParams(size=image_dim, distance=Distance.COSINE),
            )
        ensure_payload_indexes(
            self.qdrant,
            self.settings.qdrant_text_collection,
            self.settings.qdrant_image_collection,
        )

    async def close(self) -> None:
        """Close database connections."""
        if self.mongo_client is not None:
            close_fn = getattr(self.mongo_client, "close", None)
            if callable(close_fn):
                close_fn()
        if self.qdrant is not None:
            self.qdrant.close()

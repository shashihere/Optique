"""Service container wiring repositories, AI engine components, and providers."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from ai_engine.agents.stylist_graph import build_stylist_graph
from ai_engine.agents.tools import StylistToolset
from ai_engine.embeddings.image_embeddings import ImageEmbedder
from ai_engine.embeddings.text_embeddings import TextEmbedder
from ai_engine.face_analysis.landmarker import FaceLandmarkerService
from ai_engine.ingestion.indexing import ProductIndexer
from ai_engine.ingestion.lenskart_apish import ApiShLenskartClient
from ai_engine.providers.image_provider import OpenAIImageProvider
from ai_engine.providers.llm_provider import OpenRouterProvider
from ai_engine.rag.recommendation import RecommendationEngine
from ai_engine.retrieval.dense_search import DenseSearcher
from ai_engine.retrieval.hybrid_search import HybridSearcher
from ai_engine.retrieval.sparse_search import SparseSearcher
from backend.app.core.config import Settings
from backend.app.core.database import DatabaseManager
from backend.app.core.storage import PrivateStorageService
from backend.app.repositories.product_repo import ProductRepository
from backend.app.repositories.session_repo import SessionRepository
from backend.app.repositories.user_repo import UserRepository


class ServiceContainer:
    """Holds singleton AI/embedding/provider instances and request-ready repositories."""

    def __init__(self, settings: Settings, db_manager: DatabaseManager) -> None:
        self.settings = settings
        self.db_manager = db_manager
        self.storage = PrivateStorageService(settings)

        self.text_embedder = TextEmbedder(
            model_name=settings.bge_model_name,
            mode=settings.embedding_mode,
        )
        self.image_embedder = ImageEmbedder(
            model_name=settings.openclip_model_name,
            pretrained=settings.openclip_pretrained,
            mode=settings.embedding_mode,
        )
        self.landmarker = FaceLandmarkerService()

        self.llm_provider = OpenRouterProvider(
            api_key=settings.openrouter_api_key,
            primary_model=settings.openrouter_model,
            fallback_model=settings.openrouter_fallback_model,
            base_url=settings.openrouter_base_url,
        )
        self.image_provider = OpenAIImageProvider(
            api_key=settings.openai_api_key,
            model=settings.openai_image_model,
            quality=settings.openai_image_quality,
        )
        self.lenskart_client = ApiShLenskartClient(
            api_key=settings.apish_api_key,
            base_url=settings.apish_base_url,
        )

        self.frontend_public_dir = Path(__file__).resolve().parents[3] / "frontend" / "public"

    @property
    def user_repo(self) -> UserRepository:
        return UserRepository(self.db_manager.db)

    @property
    def product_repo(self) -> ProductRepository:
        return ProductRepository(self.db_manager.db)

    @property
    def session_repo(self) -> SessionRepository:
        return SessionRepository(self.db_manager.db)

    @property
    def indexer(self) -> ProductIndexer:
        assert self.db_manager.qdrant is not None
        return ProductIndexer(
            qdrant=self.db_manager.qdrant,
            text_embedder=self.text_embedder,
            image_embedder=self.image_embedder,
            text_collection=self.settings.qdrant_text_collection,
            image_collection=self.settings.qdrant_image_collection,
        )

    @property
    def dense_searcher(self) -> DenseSearcher:
        assert self.db_manager.qdrant is not None
        return DenseSearcher(
            qdrant=self.db_manager.qdrant,
            text_collection=self.settings.qdrant_text_collection,
            image_collection=self.settings.qdrant_image_collection,
        )

    @property
    def sparse_searcher(self) -> SparseSearcher:
        assert self.db_manager.qdrant is not None
        return SparseSearcher(
            qdrant=self.db_manager.qdrant,
            text_collection=self.settings.qdrant_text_collection,
        )

    @property
    def hybrid_searcher(self) -> HybridSearcher:
        return HybridSearcher(
            text_embedder=self.text_embedder,
            dense_searcher=self.dense_searcher,
            sparse_searcher=self.sparse_searcher,
        )

    @property
    def recommendation_engine(self) -> RecommendationEngine:
        return RecommendationEngine(
            hybrid_searcher=self.hybrid_searcher,
            product_repo=self.product_repo,
        )

    @property
    def stylist_graph(self) -> Any:
        toolset = StylistToolset(
            product_repo=self.product_repo,
            user_repo=self.user_repo,
            session_repo=self.session_repo,
            recommendation_engine=self.recommendation_engine,
        )
        return build_stylist_graph(toolset, self.llm_provider)

    async def seed_and_index_if_empty(self) -> int:
        """Populate catalog from api.sh/curated fallback and build Qdrant vectors when DB is empty."""
        _, total = await self.product_repo.list_products(active_only=False, page_size=1)
        if total > 0:
            return 0
        items = await self.lenskart_client.fetch_catalog(limit_per_query=20)
        created = []
        for item in items:
            created.append(await self.product_repo.upsert_by_external_id(item))
        info = self.indexer.index_products(created)
        for doc in created:
            await self.product_repo.update(
                doc["id"],
                {
                    "embedding_model_version": info["embedding_model_version"],
                    "indexed_at": info["indexed_at"],
                },
            )
        return len(created)

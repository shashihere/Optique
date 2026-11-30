"""Lensly FastAPI application entry point."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.v1.router import api_router
from backend.app.core.config import Settings, get_settings
from backend.app.core.database import DatabaseManager
from backend.app.services.container import ServiceContainer


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    """Create and configure the Lensly FastAPI app."""
    settings = custom_settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        db_manager = DatabaseManager(settings)
        container = ServiceContainer(settings, db_manager)
        await db_manager.connect(
            text_dim=container.text_embedder.dim,
            image_dim=container.image_embedder.dim,
        )
        app.state.settings = settings
        app.state.db_manager = db_manager
        app.state.container = container
        await container.seed_and_index_if_empty()
        try:
            yield
        finally:
            await db_manager.close()

    app = FastAPI(
        title="Lensly API",
        version="1.0.0",
        description="Multimodal AI Eyewear Stylist & Virtual Try-On Backend",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_url, "http://localhost:5173", "http://127.0.0.1:5173"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix=settings.api_v1_prefix)

    @app.get("/health")
    async def healthcheck() -> dict[str, str]:
        return {"status": "ok", "service": "lensly-backend"}

    return app


app = create_app()

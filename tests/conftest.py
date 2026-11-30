"""Shared pytest fixtures for Lensly backend and AI engine tests."""
from __future__ import annotations

from collections.abc import AsyncGenerator
from pathlib import Path

import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from backend.app.core.config import Settings
from backend.app.core.database import DatabaseManager
from backend.app.core.rate_limit import rate_limiter
from backend.app.core.security import hash_password
from backend.app.main import create_app
from backend.app.services.container import ServiceContainer


@pytest_asyncio.fixture
async def app_ctx(tmp_path: Path) -> AsyncGenerator[dict, None]:
    """Provide an initialized FastAPI app backed by in-memory MongoDB & Qdrant."""
    rate_limiter.reset()
    settings = Settings(
        app_env="test",
        secret_key="lensly-test-secret-key-with-at-least-32-bytes",
        use_mock_db=True,
        embedding_mode="hash",
        storage_local_dir=str(tmp_path / "storage"),
        apish_api_key="",
        openrouter_api_key="",
        openai_api_key="",
        rate_limit_upload_per_min=50,
        rate_limit_tryon_per_min=20,
    )
    app = create_app(settings)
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

    # Create a seeded admin user
    await container.user_repo.create_user(
        name="Admin User",
        email="admin@example.com",
        password_hash=hash_password("AdminPass123!"),
        role="admin",
    )

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield {"app": app, "client": client, "container": container, "settings": settings}

    await db_manager.close()

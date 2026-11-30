"""Rebuild Qdrant collections and reindex all active MongoDB products."""
from __future__ import annotations

import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.core.config import get_settings
from backend.app.core.database import DatabaseManager
from backend.app.services.container import ServiceContainer


async def main() -> None:
    settings = get_settings()
    db_manager = DatabaseManager(settings)
    container = ServiceContainer(settings, db_manager)
    await db_manager.connect(
        text_dim=container.text_embedder.dim,
        image_dim=container.image_embedder.dim,
    )
    try:
        assert db_manager.qdrant is not None
        for coll in (settings.qdrant_text_collection, settings.qdrant_image_collection):
            try:
                db_manager.qdrant.delete_collection(coll)
            except Exception as exc:
                print(f"Skipping delete for collection {coll}: {exc}")
        db_manager.ensure_qdrant_collections(
            text_dim=container.text_embedder.dim,
            image_dim=container.image_embedder.dim,
        )
        products = await container.product_repo.list_all_active()
        info = container.indexer.index_products(products)
        for prod in products:
            await container.product_repo.update(
                prod["id"],
                {
                    "embedding_model_version": info["embedding_model_version"],
                    "indexed_at": info["indexed_at"],
                },
            )
        print(f"Reindexed {info['indexed']} products into Qdrant.")
    finally:
        await db_manager.close()


if __name__ == "__main__":
    asyncio.run(main())

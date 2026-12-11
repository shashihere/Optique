"""Seed Lensly MongoDB catalog from api.sh Lenskart API (or curated fallback/JSON snapshot) and index in Qdrant."""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.core.config import get_settings
from backend.app.core.database import DatabaseManager
from backend.app.services.container import ServiceContainer

DEFAULT_LIVE_QUERIES = [
    "eyeglasses",
    "sunglasses",
    "eyeglasses/frame-shape/round",
    "eyeglasses/frame-shape/square",
    "eyeglasses/frame-shape/rectangle",
    "eyeglasses/brands/vincent-chase",
    "eyeglasses/brands/lenskart-air",
]


async def main(
    queries: list[str],
    limit: int,
    pages: int,
    use_live: bool,
    enrich_details: bool,
    replace_curated: bool,
    save_json: Path | None,
    from_file: Path | None,
) -> None:
    settings = get_settings()
    db_manager = DatabaseManager(settings)
    container = ServiceContainer(settings, db_manager)
    await db_manager.connect(
        text_dim=container.text_embedder.dim,
        image_dim=container.image_embedder.dim,
    )
    try:
        if from_file:
            items = json.loads(from_file.read_text(encoding="utf-8"))
        elif use_live and container.lenskart_client.configured:
            items = await container.lenskart_client.fetch_catalog(
                queries=queries,
                limit_per_query=limit,
                pages=pages,
                enrich_details=enrich_details,
            )
        else:
            from ai_engine.ingestion.lenskart_apish import generate_curated_lenskart_catalog

            items = generate_curated_lenskart_catalog()

        if save_json and items and not from_file:
            save_json.parent.mkdir(parents=True, exist_ok=True)
            save_json.write_text(json.dumps(items, indent=2), encoding="utf-8")
            print(f"Saved {len(items)} catalog items to {save_json}")

        if replace_curated:
            deleted = await container.product_repo.delete_by_source("curated:lenskart_schema")
            container.indexer.reset_collections()
            print(f"Removed {deleted} curated dummy products and reset Qdrant collections.")

        saved = [await container.product_repo.upsert_by_external_id(item) for item in items]
        all_active = await container.product_repo.list_all_active()
        info = container.indexer.index_products(all_active)
        for prod in saved:
            await container.product_repo.update(
                prod["id"],
                {
                    "embedding_model_version": info["embedding_model_version"],
                    "indexed_at": info["indexed_at"],
                },
            )
        print(
            f"Seeded {len(saved)} products (total active: {len(all_active)}) "
            f"and indexed {info['indexed']} vectors ({info['embedding_model_version']})."
        )
    finally:
        await db_manager.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed Lensly products via api.sh Lenskart, JSON snapshot, or curated catalog.")
    parser.add_argument("--queries", nargs="+", default=DEFAULT_LIVE_QUERIES)
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--pages", type=int, default=2)
    parser.add_argument("--offline", action="store_true", help="Skip live api.sh HTTP calls and use curated catalog.")
    parser.add_argument("--no-enrich", action="store_true", help="Skip per-product /lenskart/v1/product enrichment.")
    parser.add_argument("--replace-curated", action="store_true", help="Delete curated:lenskart_schema dummy items and reset Qdrant.")
    parser.add_argument("--save-json", type=str, default=".data/lenskart_catalog.json")
    parser.add_argument("--from-file", type=Path, default=None, help="Restore normalized products from a saved JSON snapshot.")
    args = parser.parse_args()
    save_json_path = Path(args.save_json) if args.save_json.strip() else None
    asyncio.run(
        main(
            queries=args.queries,
            limit=args.limit,
            pages=args.pages,
            use_live=not args.offline,
            enrich_details=not args.no_enrich,
            replace_curated=args.replace_curated,
            save_json=save_json_path,
            from_file=args.from_file,
        )
    )

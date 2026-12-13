"""Batch-upload all frame images, cutouts, site media, videos, and try-on assets to Unified Pooled Drive."""
from __future__ import annotations

import asyncio
import mimetypes
from pathlib import Path
from typing import Any

from backend.app.core.config import get_settings
from backend.app.core.database import DatabaseManager
from backend.app.core.storage import PrivateStorageService
from backend.app.repositories.product_repo import ProductRepository
from backend.app.repositories.session_repo import SessionRepository


async def sync_all_media() -> None:
    settings = get_settings()
    storage = PrivateStorageService(settings)
    if not storage.cloud_configured:
        raise RuntimeError(
            "Set CLOUD_STORAGE_UPLOAD_URL, CLOUD_STORAGE_API_KEY, and CLOUD_STORAGE_API_SECRET in .env first."
        )

    root = Path(__file__).resolve().parents[1]
    public_dir = root / "frontend" / "public"

    db_manager = DatabaseManager(settings)
    await db_manager.connect()
    try:
        product_repo = ProductRepository(db_manager.db)
        session_repo = SessionRepository(db_manager.db)

        # 1. Mirror all active catalog frame photos & cutouts into cloud storage and update MongoDB URLs
        products = await product_repo.list_all_active()
        updated_products = 0
        for prod in products:
            mirrored = await storage.mirror_product_images(prod, frontend_public_dir=public_dir)
            if mirrored.get("images") != prod.get("images"):
                await product_repo.update(prod["id"], {"images": mirrored["images"]})
                updated_products += 1
        print(f"Synced product frame media: {updated_products}/{len(products)} updated")

        # 2. Mirror static editorial images/videos under frontend/public/images and frontend/public/frames
        for sub_dir, folder_name in (("images", "site-media"), ("frames", "frame-svgs")):
            target_dir = public_dir / sub_dir
            if not target_dir.is_dir():
                continue
            uploaded_static = 0
            for fp in sorted(target_dir.rglob("*")):
                if not fp.is_file():
                    continue
                mime, _ = mimetypes.guess_type(fp.name)
                ctype = mime or "application/octet-stream"
                await storage.cloud.upload_bytes(
                    data=fp.read_bytes(),
                    filename=fp.name,
                    content_type=ctype,
                    folder=folder_name,
                    tags=f"optique,{folder_name},automated,sync",
                )
                uploaded_static += 1
            print(f"Synced {sub_dir}: {uploaded_static} assets -> {folder_name}")

        # 3. Backfill any existing local try-on / selfie files missing a cloud_url
        cursor = session_repo.tryon_sessions.find({})
        sessions: list[dict[str, Any]] = [doc async for doc in cursor]
        synced_sessions = 0
        for sess in sessions:
            owner = str(sess.get("user_id") or "")
            updates: dict[str, Any] = {}
            for key_field, url_field, folder_name in (
                ("original_object_key", "original_cloud_url", "tryon-selfies"),
                ("generated_object_key", "generated_cloud_url", "tryon-outputs"),
            ):
                obj_key = sess.get(key_field)
                if obj_key and not sess.get(url_field):
                    try:
                        data = storage.read_private_bytes(owner, obj_key)
                        ctype = "image/png" if obj_key.endswith(".png") else "image/jpeg"
                        res = await storage.cloud.upload_bytes(
                            data=data,
                            filename=obj_key,
                            content_type=ctype,
                            folder=folder_name,
                            tags="optique,tryon,backfill",
                        )
                        updates[url_field] = res["url"]
                    except Exception as exc:
                        print(f"Skipped {obj_key}: {exc}")
            if updates:
                await session_repo.tryon_sessions.update_one({"_id": sess["_id"]}, {"$set": updates})
                synced_sessions += 1
        print(f"Backfilled try-on sessions: {synced_sessions}/{len(sessions)}")
    finally:
        await db_manager.close()


if __name__ == "__main__":
    asyncio.run(sync_all_media())

"""Upload all current local images, cutouts, SVGs, videos, and try-on assets to Unified Pooled Drive."""
from __future__ import annotations

import argparse
import asyncio
import json
import mimetypes
from pathlib import Path
from typing import Any

from motor.motor_asyncio import AsyncIOMotorClient

from backend.app.core.config import get_settings
from backend.app.core.storage import PrivateStorageService
from backend.app.repositories.product_repo import ProductRepository
from backend.app.repositories.session_repo import SessionRepository


async def sync_all_media(*, products_only: bool = False) -> None:
    settings = get_settings()
    storage = PrivateStorageService(settings)
    if not storage.cloud_configured:
        raise RuntimeError(
            "Set CLOUD_STORAGE_UPLOAD_URL, CLOUD_STORAGE_API_KEY, and CLOUD_STORAGE_API_SECRET in .env first."
        )

    root = Path(__file__).resolve().parents[1]
    public_dir = root / "frontend" / "public"
    storage_dir = settings.storage_root
    manifest_path = storage_dir / ".cloud_sync_manifest.json"
    sem = asyncio.Semaphore(6)

    manifest: dict[str, Any] = {
        "images": {},
        "frames": {},
        "cutouts": {},
        "storage": {},
        "mongo_products_updated": 0,
        "mongo_sessions_updated": 0,
        "mongo_uploads_updated": 0,
        "errors": [],
    }
    if products_only and manifest_path.is_file():
        existing = json.loads(manifest_path.read_text())
        for k in ("images", "frames", "cutouts", "storage"):
            manifest[k] = existing.get(k, {})

    async def upload_file_bounded(fp: Path, folder_name: str, tags: str, bucket: dict[str, str], key_name: str) -> None:
        mime, _ = mimetypes.guess_type(fp.name)
        ctype = mime or "application/octet-stream"
        async with sem:
            try:
                res = await storage.cloud.upload_bytes(
                    data=fp.read_bytes(),
                    filename=fp.name,
                    content_type=ctype,
                    folder=folder_name,
                    tags=tags,
                )
                bucket[key_name] = res["url"]
            except Exception as exc:
                manifest["errors"].append(f"{fp}: {exc}")

    # 1. Upload all local files in frontend/public/images, frontend/public/frames, and frontend/public/cutouts
    if not products_only:
        for sub_dir, folder_name, manifest_key in (
            ("images", "site-media", "images"),
            ("frames", "frame-svgs", "frames"),
            ("cutouts", "frame-cutouts", "cutouts"),
        ):
            target_dir = public_dir / sub_dir
            if not target_dir.is_dir():
                continue
            files = sorted(fp for fp in target_dir.rglob("*") if fp.is_file() and not fp.name.startswith("."))
            print(f"Uploading {len(files)} files from frontend/public/{sub_dir} -> {folder_name}...", flush=True)
            await asyncio.gather(
                *(
                    upload_file_bounded(
                        fp,
                        folder_name,
                        f"optique,{folder_name},automated,sync",
                        manifest[manifest_key],
                        fp.stem if sub_dir == "cutouts" else fp.name,
                    )
                    for fp in files
                )
            )
            print(f"Uploaded {len(manifest[manifest_key])}/{len(files)} from {sub_dir}", flush=True)

        # 2. Upload any local files currently in ./storage (excluding manifest/hidden files)
        if storage_dir.is_dir():
            local_files = sorted(
                fp for fp in storage_dir.rglob("*") if fp.is_file() and not fp.name.startswith(".")
            )
            print(f"Uploading {len(local_files)} files from storage/ -> backend-uploads...", flush=True)
            await asyncio.gather(
                *(
                    upload_file_bounded(
                        fp,
                        "backend-uploads",
                        "optique,storage,automated,sync",
                        manifest["storage"],
                        str(fp.relative_to(storage_dir)),
                    )
                    for fp in local_files
                )
            )
            print(f"Uploaded {len(manifest['storage'])}/{len(local_files)} from storage/", flush=True)

    # 3. Connect to MongoDB (if reachable) to mirror catalog frame URLs & backfill try-on/selfie URLs
    mongo_client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)
    try:
        db = mongo_client[settings.database_name]
        await db.command("ping")
        product_repo = ProductRepository(db)
        session_repo = SessionRepository(db)

        products = await product_repo.list_all_active()
        print(f"MongoDB connected ({settings.database_name}): mirroring {len(products)} active products...", flush=True)

        url_cache: dict[str, str] = {}
        url_locks: dict[str, asyncio.Lock] = {}
        done_count = 0

        async def cached_mirror(source_url: str, *, folder: str, tags: str, prefix: str) -> str:
            if source_url in url_cache:
                return url_cache[source_url]
            lock = url_locks.setdefault(source_url, asyncio.Lock())
            async with lock:
                if source_url in url_cache:
                    return url_cache[source_url]
                async with sem:
                    mirrored = await storage.mirror_url_to_cloud(
                        source_url,
                        folder=folder,
                        tags=tags,
                        filename_prefix=prefix,
                    )
                url_cache[source_url] = mirrored
                return mirrored

        async def mirror_one_product(prod: dict[str, Any]) -> None:
            nonlocal done_count
            images = dict(prod.get("images") or {})
            pid = str(prod.get("id") or "")
            ext_id = str(prod.get("external_id") or "")
            changed = False

            cutout_url = manifest["cutouts"].get(pid) or manifest["cutouts"].get(ext_id)
            if cutout_url and images.get("tryon_asset") != cutout_url:
                images["tryon_asset"] = cutout_url
                changed = True

            primary_val = str(images.get("primary") or "")
            if primary_val.startswith("/frames/"):
                fname = Path(primary_val).name
                if fname in manifest["frames"]:
                    images["primary"] = manifest["frames"][fname]
                    changed = True
            elif primary_val.startswith(("http://", "https://")):
                mirrored_primary = await cached_mirror(
                    primary_val,
                    folder="frames",
                    tags="optique,frame,primary",
                    prefix=ext_id or pid,
                )
                if mirrored_primary != primary_val:
                    images["primary"] = mirrored_primary
                    changed = True

            gallery = [str(u) for u in (images.get("gallery") or []) if u]
            if gallery:
                new_gallery = await asyncio.gather(
                    *(
                        cached_mirror(
                            g_url,
                            folder="frames",
                            tags="optique,frame,gallery",
                            prefix=f"{ext_id or pid}_g{idx}",
                        )
                        if g_url.startswith(("http://", "https://"))
                        else asyncio.sleep(0, result=g_url)
                        for idx, g_url in enumerate(gallery[:4])
                    )
                )
                merged_gallery = list(new_gallery) + gallery[4:]
                if merged_gallery != gallery:
                    images["gallery"] = merged_gallery
                    changed = True

            if changed:
                await product_repo.update(pid, {"images": images})
                manifest["mongo_products_updated"] += 1
            done_count += 1
            if done_count % 10 == 0 or done_count == len(products):
                print(
                    f"  progress: {done_count}/{len(products)} products ({manifest['mongo_products_updated']} updated, {len(url_cache)} unique urls)",
                    flush=True,
                )

        await asyncio.gather(*(mirror_one_product(p) for p in products))
        print(f"Updated MongoDB product media URLs: {manifest['mongo_products_updated']}/{len(products)}", flush=True)

        async for doc in session_repo.uploads.find({}):
            owner = str(doc.get("user_id") or "")
            obj_key = str(doc.get("object_key") or "")
            if obj_key and not doc.get("cloud_url"):
                rel_key = f"private/{owner}/{obj_key}"
                cloud_url = manifest["storage"].get(rel_key)
                if cloud_url:
                    await session_repo.uploads.update_one({"_id": doc["_id"]}, {"$set": {"cloud_url": cloud_url}})
                    manifest["mongo_uploads_updated"] += 1

        async for sess in session_repo.tryon_sessions.find({}):
            owner = str(sess.get("user_id") or "")
            updates: dict[str, Any] = {}
            for key_field, url_field in (
                ("original_object_key", "original_cloud_url"),
                ("generated_object_key", "generated_cloud_url"),
            ):
                obj_key = sess.get(key_field)
                if obj_key and not sess.get(url_field):
                    rel_key = f"private/{owner}/{obj_key}"
                    if rel_key in manifest["storage"]:
                        updates[url_field] = manifest["storage"][rel_key]
            if updates:
                await session_repo.tryon_sessions.update_one({"_id": sess["_id"]}, {"$set": updates})
                manifest["mongo_sessions_updated"] += 1
    except Exception as exc:
        print(f"MongoDB sync skipped/partial ({exc})", flush=True)
    finally:
        mongo_client.close()

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print(
        f"DONE. site-media={len(manifest['images'])}, frame-svgs={len(manifest['frames'])}, "
        f"cutouts={len(manifest['cutouts'])}, local-storage={len(manifest['storage'])}, "
        f"mongo_products_updated={manifest['mongo_products_updated']}, "
        f"mongo_uploads_updated={manifest['mongo_uploads_updated']}, "
        f"mongo_sessions_updated={manifest['mongo_sessions_updated']}, "
        f"errors={len(manifest['errors'])}",
        flush=True,
    )
    if manifest["errors"]:
        for err in manifest["errors"][:10]:
            print("ERR:", err, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--products-only", action="store_true", help="Skip static uploads and mirror catalog products only")
    args = parser.parse_args()
    asyncio.run(sync_all_media(products_only=args.products_only))

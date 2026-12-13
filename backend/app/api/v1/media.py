"""Unified media upload router for images (frames/try-on/assets) and videos."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status

from backend.app.core.dependencies import get_current_user
from backend.app.core.rate_limit import rate_limiter
from backend.app.core.storage import ALLOWED_VIDEO_CONTENT_TYPES, ALLOWED_VIDEO_EXTS
from backend.app.services.container import ServiceContainer

router = APIRouter(prefix="/media", tags=["media"])


def _container(request: Request) -> ServiceContainer:
    return request.app.state.container


def _is_video_upload(content_type: str | None, filename: str | None) -> bool:
    ctype = (content_type or "").split(";")[0].strip().lower()
    if ctype in ALLOWED_VIDEO_CONTENT_TYPES or ctype.startswith("video/"):
        return True
    if filename and Path(filename).suffix.lower() in ALLOWED_VIDEO_EXTS:
        return True
    return False


@router.get("/status")
async def media_storage_status(container: ServiceContainer = Depends(_container)) -> dict[str, Any]:
    """Report whether Unified Pooled Drive cloud storage is configured (never exposing secrets)."""
    return {
        "cloud_configured": container.storage.cloud_configured,
        "upload_url": container.settings.cloud_storage_upload_url,
        "api_key_configured": bool(container.settings.cloud_storage_api_key.strip()),
        "max_image_mb": container.settings.max_upload_mb,
        "max_video_mb": container.settings.max_video_upload_mb,
    }


@router.post("/upload")
async def upload_media(
    request: Request,
    file: UploadFile = File(...),
    folder: str = Form(default="backend-uploads"),
    tags: str = Form(default="automated,sync"),
    current_user: dict[str, Any] = Depends(get_current_user),
    container: ServiceContainer = Depends(_container),
) -> dict[str, Any]:
    """Validate and upload an image or video asset to Unified Pooled Drive (with local fallback)."""
    rate_limiter.check(f"media_upload:{current_user['id']}", limit=container.settings.rate_limit_upload_per_min)
    raw = await file.read()
    clean_folder = folder.strip().strip("/") or "backend-uploads"
    clean_tags = tags.strip() or "automated,sync"

    if _is_video_upload(file.content_type, file.filename):
        clean_bytes, mime, ext = container.storage.validate_video(raw, file.content_type, file.filename)
        kind = "video"
        prefix = "video"
    else:
        clean_bytes, mime, ext, _, _ = container.storage.validate_and_strip_image(raw, file.content_type)
        kind = "image"
        prefix = "img"

    if not clean_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty upload payload")

    object_key, cloud_url = await container.storage.save_private_media(
        current_user["id"],
        prefix,
        clean_bytes,
        ext,
        mime,
        folder=clean_folder,
        tags=clean_tags,
    )
    resolved_url = container.storage.resolve_asset_url(current_user["id"], object_key, cloud_url)
    return {
        "kind": kind,
        "mime": mime,
        "size_bytes": len(clean_bytes),
        "folder": clean_folder,
        "tags": clean_tags,
        "object_key": object_key,
        "cloud_url": cloud_url,
        "cloud_stored": bool(cloud_url),
        "url": resolved_url,
    }

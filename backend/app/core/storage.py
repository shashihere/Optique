"""Private image storage, upload sanitization, EXIF stripping, and signed URLs."""
from __future__ import annotations

import asyncio
import io
import logging
import urllib.request
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from fastapi import HTTPException, status
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.app.core.cloud_media import CloudDriveClient
from backend.app.core.config import Settings
from backend.app.core.security import sign_storage_object

logger = logging.getLogger(__name__)

ALLOWED_FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png"), "WEBP": ("image/webp", ".webp")}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
ALLOWED_VIDEO_CONTENT_TYPES = {
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
    "video/x-m4v": ".m4v",
}
ALLOWED_VIDEO_EXTS = {ext: mime for mime, ext in ALLOWED_VIDEO_CONTENT_TYPES.items()}
MAX_DIMENSION_PX = 4096
MIN_DIMENSION_PX = 64

_BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.lenskart.com/",
}


def _fetch_urllib_sync(url: str, timeout: float) -> tuple[bytes, str] | None:
    req = urllib.request.Request(url, headers=_BROWSER_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        ctype = str(resp.headers.get("Content-Type") or "image/jpeg").split(";")[0].strip().lower()
        data = resp.read()
        if ctype.startswith("text/html") or len(data) < 256:
            return None
        return data, ctype


class PrivateStorageService:
    """Manages private user media assets with EXIF stripping, signed access URLs, and optional cloud mirroring."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.root = settings.storage_root
        self.root.mkdir(parents=True, exist_ok=True)
        self.cloud = CloudDriveClient(
            upload_url=settings.cloud_storage_upload_url,
            api_key=settings.cloud_storage_api_key,
            api_secret=settings.cloud_storage_api_secret,
            timeout_seconds=settings.cloud_storage_timeout_seconds,
        )

    @property
    def cloud_configured(self) -> bool:
        return self.cloud.configured

    def validate_and_strip_image(self, raw_bytes: bytes, content_type: str | None) -> tuple[bytes, str, str, int, int]:
        """Validate MIME, size, and dimensions; re-encode to strip EXIF/metadata."""
        max_bytes = self.settings.max_upload_mb * 1024 * 1024
        if not raw_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file uploaded")
        if len(raw_bytes) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Image exceeds maximum size of {self.settings.max_upload_mb} MB",
            )
        if content_type and content_type.lower() not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Only JPEG, PNG, and WebP images are supported",
            )

        try:
            with Image.open(io.BytesIO(raw_bytes)) as verify_img:
                verify_img.verify()
            with Image.open(io.BytesIO(raw_bytes)) as opened:
                fmt = (opened.format or "").upper()
                if fmt not in ALLOWED_FORMATS:
                    raise HTTPException(
                        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                        detail=f"Unsupported image format: {fmt or 'unknown'}",
                    )
                clean_img: Image.Image = ImageOps.exif_transpose(opened)
                width, height = clean_img.size
                if width < MIN_DIMENSION_PX or height < MIN_DIMENSION_PX:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Image must be at least {MIN_DIMENSION_PX}x{MIN_DIMENSION_PX}px",
                    )
                if width > MAX_DIMENSION_PX or height > MAX_DIMENSION_PX:
                    clean_img.thumbnail((MAX_DIMENSION_PX, MAX_DIMENSION_PX), Image.Resampling.LANCZOS)
                    width, height = clean_img.size

                clean_buffer = io.BytesIO()
                if fmt == "JPEG":
                    if clean_img.mode not in ("RGB", "L"):
                        clean_img = clean_img.convert("RGB")
                    clean_img.save(clean_buffer, format="JPEG", quality=92, optimize=True)
                elif fmt == "WEBP":
                    clean_img.save(clean_buffer, format="WEBP", quality=90)
                else:
                    if clean_img.mode not in ("RGBA", "RGB"):
                        clean_img = clean_img.convert("RGBA")
                    clean_img.save(clean_buffer, format="PNG", optimize=True)

                mime, ext = ALLOWED_FORMATS[fmt]
                return clean_buffer.getvalue(), mime, ext, width, height
        except HTTPException:
            raise
        except (UnidentifiedImageError, OSError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted image file",
            ) from exc

    def _safe_path(self, owner_id: str, object_key: str) -> Path:
        clean_owner = Path(owner_id).name
        clean_key = Path(object_key).name
        if not clean_owner or not clean_key or clean_key != object_key or ".." in object_key:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage key")
        owner_dir = (self.root / "private" / clean_owner).resolve()
        target = (owner_dir / clean_key).resolve()
        if not str(target).startswith(str(owner_dir)):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid storage path")
        return target

    def save_private_bytes(self, owner_id: str, prefix: str, data: bytes, ext: str) -> str:
        """Persist sanitized bytes under private user namespace and return object key."""
        object_key = f"{prefix}_{uuid.uuid4().hex}{ext}"
        target = self._safe_path(owner_id, object_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return object_key

    def read_private_bytes(self, owner_id: str, object_key: str) -> bytes:
        """Read private object bytes for authorized owner/backend pipeline."""
        target = self._safe_path(owner_id, object_key)
        if not target.is_file():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored image not found")
        return target.read_bytes()

    def delete_private_object(self, owner_id: str, object_key: str) -> bool:
        """Delete a private object from storage."""
        if not object_key:
            return False
        target = self._safe_path(owner_id, object_key)
        if target.is_file():
            target.unlink()
            return True
        return False

    def build_signed_url(self, owner_id: str, object_key: str) -> str:
        """Return a short-lived signed API URL for accessing a private image."""
        expires, sig = sign_storage_object(owner_id, object_key, self.settings)
        return (
            f"{self.settings.api_v1_prefix}/tryon/assets/{owner_id}/{object_key}"
            f"?exp={expires}&sig={sig}"
        )

    def cleanup_expired_objects(self, retention_days: int | None = None) -> int:
        """Remove stored files older than configured retention window."""
        days = retention_days if retention_days is not None else self.settings.image_retention_days
        cutoff = (datetime.now(UTC) - timedelta(days=days)).timestamp()
        private_dir = self.root / "private"
        if not private_dir.exists():
            return 0
        removed = 0
        for file_path in private_dir.rglob("*"):
            if file_path.is_file() and file_path.stat().st_mtime < cutoff:
                file_path.unlink(missing_ok=True)
                removed += 1
        return removed

    def validate_video(
        self,
        raw_bytes: bytes,
        content_type: str | None,
        filename: str | None = None,
    ) -> tuple[bytes, str, str]:
        """Validate uploaded video MIME/extension and byte size."""
        max_bytes = self.settings.max_video_upload_mb * 1024 * 1024
        if not raw_bytes:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty video uploaded")
        if len(raw_bytes) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Video exceeds maximum size of {self.settings.max_video_upload_mb} MB",
            )
        normalized_mime = (content_type or "").split(";")[0].strip().lower()
        ext = ALLOWED_VIDEO_CONTENT_TYPES.get(normalized_mime)
        if ext is None and filename:
            suffix = Path(filename).suffix.lower()
            if suffix in ALLOWED_VIDEO_EXTS:
                ext = suffix
                normalized_mime = ALLOWED_VIDEO_EXTS[suffix]
        if ext is None:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Only MP4, WebM, MOV, and M4V videos are supported",
            )
        return raw_bytes, normalized_mime, ext

    async def save_private_media(
        self,
        owner_id: str,
        prefix: str,
        data: bytes,
        ext: str,
        mime: str,
        *,
        folder: str = "backend-uploads",
        tags: str = "optique,automated",
    ) -> tuple[str, str | None]:
        """Persist bytes locally and upload to Unified Pooled Drive when configured."""
        object_key = self.save_private_bytes(owner_id, prefix, data, ext)
        cloud_url: str | None = None
        if self.cloud_configured:
            try:
                uploaded = await self.cloud.upload_bytes(
                    data=data,
                    filename=object_key,
                    content_type=mime,
                    folder=folder,
                    tags=tags,
                )
                cloud_url = uploaded["url"]
            except Exception as exc:
                logger.warning("Cloud storage upload failed for %s (%s); kept local copy", object_key, exc)
        return object_key, cloud_url

    async def read_media_bytes(
        self,
        owner_id: str,
        object_key: str,
        *,
        fallback_url: str | None = None,
    ) -> bytes:
        """Read local private bytes, falling back to cloud URL when ephemeral local storage is cold."""
        if object_key:
            target = self._safe_path(owner_id, object_key)
            if target.is_file():
                return target.read_bytes()
        if fallback_url and fallback_url.startswith(("http://", "https://")):
            try:
                data = await self.cloud.fetch_bytes(fallback_url)
                if object_key:
                    target = self._safe_path(owner_id, object_key)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)
                return data
            except Exception as exc:
                logger.warning("Failed fetching fallback cloud asset %s: %s", fallback_url, exc)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored media not found")

    def resolve_asset_url(
        self,
        owner_id: str,
        object_key: str,
        cloud_url: str | None = None,
    ) -> str:
        """Prefer immutable CDN/cloud URL when available, else return signed backend link."""
        if cloud_url and cloud_url.startswith(("http://", "https://")):
            return cloud_url
        return self.build_signed_url(owner_id, object_key)

    async def mirror_url_to_cloud(
        self,
        source_url: str,
        *,
        folder: str = "frames",
        tags: str = "optique,frame,sync",
        filename_prefix: str = "frame",
    ) -> str:
        """Download a remote image URL and store it in Unified Pooled Drive, returning the new URL."""
        if not source_url or not source_url.startswith(("http://", "https://")) or not self.cloud_configured:
            return source_url
        upload_host = ""
        try:
            from urllib.parse import urlparse

            upload_host = urlparse(self.cloud.upload_url).netloc
            if upload_host and urlparse(source_url).netloc == upload_host:
                return source_url
        except Exception:
            pass
        try:
            raw: bytes | None = None
            ctype = "image/jpeg"
            if "lenskart.com" not in source_url.lower():
                try:
                    async with httpx.AsyncClient(
                        timeout=min(10.0, self.settings.cloud_storage_timeout_seconds),
                        follow_redirects=True,
                        headers=_BROWSER_HEADERS,
                    ) as client:
                        resp = await client.get(source_url)
                        if resp.status_code == 200:
                            cand_type = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip().lower()
                            if not cand_type.startswith("text/html") and len(resp.content) >= 256:
                                raw = resp.content
                                ctype = cand_type
                except Exception:
                    raw = None

            if raw is None:
                fetched = await asyncio.to_thread(
                    _fetch_urllib_sync, source_url, min(12.0, self.settings.cloud_storage_timeout_seconds)
                )
                if fetched is None:
                    raise RuntimeError("Remote CDN blocked or returned invalid image bytes")
                raw, ctype = fetched

            clean_bytes, mime, ext, _, _ = self.validate_and_strip_image(raw, ctype)
            uploaded = await self.cloud.upload_bytes(
                data=clean_bytes,
                filename=f"{filename_prefix}_{uuid.uuid4().hex[:10]}{ext}",
                content_type=mime,
                folder=folder,
                tags=tags,
            )
            return str(uploaded["url"])
        except Exception as exc:
            logger.warning("Could not mirror %s to cloud storage: %s", source_url, exc)
            return source_url

    async def mirror_product_images(
        self,
        product: dict[str, Any],
        *,
        frontend_public_dir: Path | None = None,
    ) -> dict[str, Any]:
        """Upload a product's primary/gallery images and PNG cutout to cloud storage when configured."""
        if not self.cloud_configured:
            return product
        images = dict(product.get("images") or {})
        pid = str(product.get("external_id") or product.get("id") or "frame")

        primary = str(images.get("primary") or "")
        if primary.startswith(("http://", "https://")):
            images["primary"] = await self.mirror_url_to_cloud(
                primary, folder="frames", tags="optique,frame,primary", filename_prefix=pid
            )

        gallery = [str(u) for u in (images.get("gallery") or []) if u]
        new_gallery: list[str] = []
        for idx, g_url in enumerate(gallery[:6]):
            if g_url.startswith(("http://", "https://")):
                new_gallery.append(
                    await self.mirror_url_to_cloud(
                        g_url, folder="frames", tags="optique,frame,gallery", filename_prefix=f"{pid}_g{idx}"
                    )
                )
            else:
                new_gallery.append(g_url)
        images["gallery"] = new_gallery

        if frontend_public_dir is not None:
            for candidate_key in (product.get("id"), product.get("external_id")):
                if not candidate_key:
                    continue
                cutout_candidate = (frontend_public_dir / "cutouts" / f"{candidate_key}.png").resolve()
                if cutout_candidate.is_file():
                    try:
                        uploaded = await self.cloud.upload_bytes(
                            data=cutout_candidate.read_bytes(),
                            filename=cutout_candidate.name,
                            content_type="image/png",
                            folder="frame-cutouts",
                            tags="optique,frame,cutout",
                        )
                        images["tryon_asset"] = uploaded["url"]
                        break
                    except Exception as exc:
                        logger.warning("Could not upload cutout %s to cloud storage: %s", cutout_candidate.name, exc)

            primary_val = str(images.get("primary") or "")
            if primary_val.startswith("/frames/"):
                local_frame = (frontend_public_dir / primary_val.lstrip("/")).resolve()
                if local_frame.is_file():
                    suffix = local_frame.suffix.lower()
                    ctype = "image/svg+xml" if suffix == ".svg" else ("image/png" if suffix == ".png" else "image/jpeg")
                    try:
                        uploaded_frame = await self.cloud.upload_bytes(
                            data=local_frame.read_bytes(),
                            filename=local_frame.name,
                            content_type=ctype,
                            folder="frames",
                            tags="optique,frame,primary",
                        )
                        images["primary"] = uploaded_frame["url"]
                    except Exception as exc:
                        logger.warning("Could not upload local frame %s to cloud storage: %s", local_frame.name, exc)

        return {**product, "images": images}

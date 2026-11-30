"""Private image storage, upload sanitization, EXIF stripping, and signed URLs."""
from __future__ import annotations

import io
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi import HTTPException, status
from PIL import Image, ImageOps, UnidentifiedImageError

from backend.app.core.config import Settings
from backend.app.core.security import sign_storage_object

ALLOWED_FORMATS = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png"), "WEBP": ("image/webp", ".webp")}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_DIMENSION_PX = 4096
MIN_DIMENSION_PX = 64


class PrivateStorageService:
    """Manages private user image assets with EXIF stripping and signed access URLs."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.root = settings.storage_root
        self.root.mkdir(parents=True, exist_ok=True)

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

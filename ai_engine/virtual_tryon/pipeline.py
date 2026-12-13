"""Stage 2 asynchronous virtual try-on pipeline using OpenAI GPT Image editing."""
from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Any

from ai_engine.face_analysis.landmarker import FaceLandmarkerService
from ai_engine.face_analysis.tryon_overlay import compute_tryon_alignment
from ai_engine.prompts.templates import TRYON_EDIT_PROMPT_TEMPLATE
from ai_engine.providers.image_provider import ImageProvider
from ai_engine.virtual_tryon.frame_cutout import resolve_product_frame_cutout
from backend.app.core.storage import PrivateStorageService
from backend.app.repositories.session_repo import SessionRepository

logger = logging.getLogger(__name__)


def build_tryon_prompt(product: dict[str, Any]) -> str:
    """Build exact image-editing prompt from verified product specifications."""
    specs = product.get("specifications", {})
    return TRYON_EDIT_PROMPT_TEMPLATE.format(
        product_name=product.get("name", "Eyewear frame"),
        color=specs.get("color", "classic"),
        material=specs.get("material", "acetate").replace("_", " "),
        shape=specs.get("shape", "rectangular"),
    )


def load_frame_reference_bytes(product: dict[str, Any], frontend_public_dir: Path) -> bytes | None:
    """Resolve local PNG/JPG/WEBP frame asset bytes if available on disk."""
    images = product.get("images") or {}
    for key in ("primary", "tryon_asset"):
        val = str(images.get(key) or "")
        if val.startswith("/frames/"):
            candidate = (frontend_public_dir / val.lstrip("/")).resolve()
            if candidate.is_file() and candidate.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
                return candidate.read_bytes()
    return None


async def resolve_frame_reference_bytes(product: dict[str, Any], frontend_public_dir: Path) -> bytes | None:
    """Resolve raster PNG cutout of the exact selected frame for Stage 2 generation."""
    resolved = await resolve_product_frame_cutout(
        product,
        frontend_public_dir=frontend_public_dir,
    )
    if resolved is not None:
        raw, media_type = resolved
        if media_type in ("image/png", "image/jpeg", "image/webp"):
            return raw
    return load_frame_reference_bytes(product, frontend_public_dir)


async def run_tryon_generation_job(
    *,
    session_id: str,
    user_id: str,
    product: dict[str, Any],
    selfie_object_key: str,
    selfie_cloud_url: str | None = None,
    image_provider: ImageProvider,
    storage: PrivateStorageService,
    session_repo: SessionRepository,
    landmarker: FaceLandmarkerService,
    frontend_public_dir: Path,
) -> None:
    """Execute Stage 2 try-on generation safely with single-shot paid semantics & logging."""
    start = time.perf_counter()
    await session_repo.update_tryon_session(session_id, {"status": "processing"})
    try:
        face_bytes = await storage.read_media_bytes(
            user_id,
            selfie_object_key,
            fallback_url=selfie_cloud_url,
        )
        measurements, _ = landmarker.analyze_image(face_bytes)
        overlay_hint = compute_tryon_alignment(measurements)
        frame_bytes = await resolve_frame_reference_bytes(product, frontend_public_dir)
        prompt = build_tryon_prompt(product)

        result = await image_provider.edit_image(
            face_image=face_bytes,
            frame_image=frame_bytes,
            prompt=prompt,
            overlay_hint=overlay_hint,
        )
        gen_key, gen_cloud_url = await storage.save_private_media(
            user_id,
            "tryon",
            result.image_bytes,
            ".png",
            "image/png",
            folder="tryon-outputs",
            tags="optique,tryon,output",
        )
        await session_repo.update_tryon_session(
            session_id,
            {
                "status": "completed",
                "generated_object_key": gen_key,
                "generated_cloud_url": gen_cloud_url,
                "model": result.model_used,
                "error": None,
            },
        )
        await session_repo.log_ai_event(
            feature="virtual_tryon",
            user_id=user_id,
            model=result.model_used,
            status="completed",
            latency_ms=result.latency_ms,
            estimated_cost_usd=result.estimated_cost_usd,
            request_id=result.request_id,
        )
    except Exception as exc:
        logger.exception("Try-on session %s failed", session_id)
        await session_repo.update_tryon_session(
            session_id,
            {"status": "failed", "error": str(exc)[:300]},
        )
        await session_repo.log_ai_event(
            feature="virtual_tryon",
            user_id=user_id,
            model=getattr(image_provider, "model", "unknown"),
            status="failed",
            latency_ms=(time.perf_counter() - start) * 1000,
            estimated_cost_usd=0.0,
            error=str(exc),
        )

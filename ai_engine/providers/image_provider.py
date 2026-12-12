"""Image provider abstraction and OpenAI GPT Image editing implementation."""
from __future__ import annotations

import base64
import io
import logging
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, cast

from PIL import Image, ImageFilter

logger = logging.getLogger(__name__)


@dataclass
class ImageEditResult:
    """Validated result from virtual try-on image generation."""

    image_bytes: bytes
    model_used: str
    latency_ms: float
    estimated_cost_usd: float
    request_id: str | None = None
    fallback_used: bool = False
    error: str | None = None


class ImageProvider(ABC):
    """Provider interface for virtual try-on image editing."""

    @abstractmethod
    async def edit_image(
        self,
        face_image: bytes,
        frame_image: bytes | None,
        prompt: str,
        overlay_hint: dict[str, float] | None = None,
    ) -> ImageEditResult:
        """Place eyewear reference onto face photograph."""
        raise NotImplementedError


def _validate_image_bytes(raw: bytes) -> bytes:
    """Ensure generated image bytes decode cleanly as PNG."""
    with Image.open(io.BytesIO(raw)) as img:
        img.verify()
    with Image.open(io.BytesIO(raw)) as img:
        out = io.BytesIO()
        img.convert("RGB").save(out, format="PNG")
        return out.getvalue()


def render_local_tryon_composite(
    face_image: bytes,
    frame_image: bytes | None,
    overlay_hint: dict[str, float] | None = None,
) -> bytes:
    """Render a deterministic local preview composite when OpenAI API key is absent."""
    with Image.open(io.BytesIO(face_image)) as base_img:
        canvas = base_img.convert("RGBA")

    w, h = canvas.size
    hint = overlay_hint or {}
    eye_y_norm = float(hint.get("eye_y", 0.42))
    eye_dist_norm = float(hint.get("eye_distance", 0.26))
    center_x_norm = float(hint.get("center_x", 0.50))
    angle_deg = float(hint.get("angle_deg", 0.0))

    target_w_ratio = float(hint.get("frame_width_ratio") or max(0.34, min(0.62, eye_dist_norm * 2.05)))
    target_frame_w = max(80, int(w * max(0.28, min(0.85, target_w_ratio))))
    center_x = int(w * center_x_norm)
    center_y = int(h * eye_y_norm)

    if frame_image:
        try:
            with Image.open(io.BytesIO(frame_image)) as f_img:
                frame_rgba = f_img.convert("RGBA")
            aspect = frame_rgba.height / max(1, frame_rgba.width)
            target_frame_h = max(30, int(target_frame_w * aspect))
            frame_resized = frame_rgba.resize((target_frame_w, target_frame_h), Image.Resampling.LANCZOS)
            if abs(angle_deg) > 0.2:
                frame_resized = frame_resized.rotate(-angle_deg, expand=True, resample=Image.Resampling.BICUBIC)
            shadow = frame_resized.copy()
            alpha = shadow.split()[3]
            shadow = Image.new("RGBA", shadow.size, (20, 15, 10, 90))
            shadow.putalpha(alpha.point(lambda p: int(p * 0.35)))
            shadow = shadow.filter(ImageFilter.GaussianBlur(radius=3))
            px = center_x - frame_resized.width // 2
            py = center_y - frame_resized.height // 2
            canvas.alpha_composite(shadow, dest=(max(0, px), max(0, py + 4)))
            canvas.alpha_composite(frame_resized, dest=(max(0, px), max(0, py)))
        except OSError as exc:
            logger.warning("Failed to composite frame overlay image (%s)", exc)
    else:
        # Draw minimalist vector-like frame silhouette if frame bytes aren't available
        from PIL import ImageDraw

        overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        lens_w = max(30, target_frame_w // 3)
        lens_h = max(20, int(lens_w * 0.62))
        gap = max(12, target_frame_w // 9)
        lx1 = center_x - gap // 2 - lens_w
        rx1 = center_x + gap // 2
        ly1 = center_y - lens_h // 2
        stroke = max(3, w // 140)
        draw.rounded_rectangle([lx1, ly1, lx1 + lens_w, ly1 + lens_h], radius=10, outline=(30, 27, 24, 235), width=stroke, fill=(30, 27, 24, 24))
        draw.rounded_rectangle([rx1, ly1, rx1 + lens_w, ly1 + lens_h], radius=10, outline=(30, 27, 24, 235), width=stroke, fill=(30, 27, 24, 24))
        draw.line([lx1 + lens_w, center_y - 2, rx1, center_y - 2], fill=(30, 27, 24, 235), width=stroke)
        canvas = Image.alpha_composite(canvas, overlay)

    buf = io.BytesIO()
    canvas.convert("RGB").save(buf, format="PNG")
    return buf.getvalue()


class OpenAIImageProvider(ImageProvider):
    """OpenAI GPT Image editing provider with safe no-auto-retry paid semantics."""

    def __init__(
        self,
        api_key: str,
        model: str = "gpt-image-2",
        quality: str = "medium",
    ) -> None:
        self.api_key = api_key.strip()
        self.model = model
        self.quality = quality

    async def edit_image(
        self,
        face_image: bytes,
        frame_image: bytes | None,
        prompt: str,
        overlay_hint: dict[str, float] | None = None,
    ) -> ImageEditResult:
        start = time.perf_counter()
        if not self.api_key:
            composite = render_local_tryon_composite(face_image, frame_image, overlay_hint)
            return ImageEditResult(
                image_bytes=composite,
                model_used="local-composite-fallback",
                latency_ms=(time.perf_counter() - start) * 1000,
                estimated_cost_usd=0.0,
                fallback_used=True,
            )

        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=self.api_key, max_retries=0, timeout=90.0)
        models_to_try = [self.model]
        if self.model != "gpt-image-2":
            models_to_try.append("gpt-image-2")

        response: Any = None
        used_model = self.model
        last_exc: Exception | None = None

        for candidate_model in models_to_try:
            face_file = io.BytesIO(face_image)
            face_file.name = "face.png"
            images: list[Any] = [face_file]
            if frame_image:
                frame_file = io.BytesIO(frame_image)
                frame_file.name = "frame.png"
                images.append(frame_file)
            try:
                response = await client.images.edit(
                    model=candidate_model,
                    image=cast(Any, images if len(images) > 1 else face_file),
                    prompt=prompt,
                    quality=cast(Any, self.quality),
                )
                used_model = candidate_model
                break
            except Exception as exc:
                last_exc = exc
                msg = str(exc).lower()
                is_missing_model = "does not exist" in msg or "model_not_found" in msg
                if is_missing_model and candidate_model != models_to_try[-1]:
                    logger.warning("Configured image model %s unavailable (%s); retrying with %s", candidate_model, exc, models_to_try[-1])
                    continue
                logger.error("OpenAI image edit failed: %s", exc)
                raise RuntimeError(f"OpenAI image generation failed: {exc}") from exc

        if response is None or not getattr(response, "data", None):
            if last_exc is not None:
                raise RuntimeError(f"OpenAI image generation failed: {last_exc}") from last_exc
            raise RuntimeError("OpenAI image response did not contain any image data")

        item = response.data[0]
        b64_val = getattr(item, "b64_json", None)
        url_val = getattr(item, "url", None)
        if isinstance(b64_val, str) and b64_val:
            raw_out = base64.b64decode(b64_val)
        elif isinstance(url_val, str) and url_val:
            import httpx

            async with httpx.AsyncClient(timeout=30.0) as http:
                dl = await http.get(url_val)
                dl.raise_for_status()
                raw_out = dl.content
        else:
            raise RuntimeError("OpenAI image response contained neither b64_json nor url")

        validated = _validate_image_bytes(raw_out)
        return ImageEditResult(
            image_bytes=validated,
            model_used=used_model,
            latency_ms=(time.perf_counter() - start) * 1000,
            estimated_cost_usd=0.04 if self.quality == "medium" else 0.02,
            request_id=getattr(response, "_request_id", None),
            fallback_used=False,
        )

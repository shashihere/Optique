"""OpenCLIP multimodal image embedding service with visual descriptor fallback."""
from __future__ import annotations

import io
import logging

import numpy as np
from PIL import Image, ImageFilter

logger = logging.getLogger(__name__)


class ImageEmbedder:
    """Produces 512-d normalized image (and joint text) embeddings."""

    def __init__(
        self,
        model_name: str = "ViT-B-32",
        pretrained: str = "laion2b_s34b_b79k",
        mode: str = "auto",
        dim: int = 512,
    ) -> None:
        self.model_name = model_name
        self.pretrained = pretrained
        self.mode = mode
        self.dim = dim
        self._model = None
        self._preprocess = None
        self._tokenizer = None
        self.backend = "visual-descriptor"

        if mode in ("auto", "local"):
            try:
                import open_clip  # type: ignore
                import torch  # type: ignore

                model, _, preprocess = open_clip.create_model_and_transforms(model_name, pretrained=pretrained)
                model.eval()
                self._model = model
                self._preprocess = preprocess
                self._tokenizer = open_clip.get_tokenizer(model_name)
                self._torch = torch
                self.dim = int(model.visual.output_dim)
                self.backend = "openclip"
            except Exception as exc:
                if mode == "local":
                    logger.warning("OpenCLIP unavailable (%s); using visual descriptor fallback", exc)
                self._model = None
                self.backend = "visual-descriptor"

    def _descriptor_embed(self, image_bytes: bytes) -> list[float]:
        """Compute deterministic 512-d color + edge + spatial silhouette embedding."""
        with Image.open(io.BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB").resize((64, 64), Image.Resampling.BILINEAR)
            gray = rgb.convert("L")
            edges = gray.filter(ImageFilter.FIND_EDGES)

        rgb_arr = np.asarray(rgb, dtype=np.float32) / 255.0
        edge_arr = np.asarray(edges, dtype=np.float32) / 255.0

        # 4x4 grid RGB means (48) + 4x4 edge means (16) + 64-bin luminance hist (64) + 3*64 RGB hist (192) + spatial projections (192) = 512
        grid_rgb = rgb_arr.reshape(4, 16, 4, 16, 3).mean(axis=(1, 3)).flatten()
        grid_edge = edge_arr.reshape(4, 16, 4, 16).mean(axis=(1, 3)).flatten()
        lum_hist, _ = np.histogram(np.asarray(gray), bins=64, range=(0, 256))
        r_hist, _ = np.histogram(rgb_arr[:, :, 0] * 255, bins=64, range=(0, 256))
        g_hist, _ = np.histogram(rgb_arr[:, :, 1] * 255, bins=64, range=(0, 256))
        b_hist, _ = np.histogram(rgb_arr[:, :, 2] * 255, bins=64, range=(0, 256))
        row_proj = edge_arr.mean(axis=1)  # 64
        col_proj = edge_arr.mean(axis=0)  # 64
        diag_feat = np.resize(edge_arr[::2, ::2].flatten(), 64)  # 64

        vec = np.concatenate(
            [
                grid_rgb,
                grid_edge,
                lum_hist.astype(np.float32) / max(1.0, float(lum_hist.sum())),
                r_hist.astype(np.float32) / max(1.0, float(r_hist.sum())),
                g_hist.astype(np.float32) / max(1.0, float(g_hist.sum())),
                b_hist.astype(np.float32) / max(1.0, float(b_hist.sum())),
                row_proj,
                col_proj,
                diag_feat,
            ]
        ).astype(np.float32)

        if vec.shape[0] != self.dim:
            vec = np.resize(vec, self.dim)
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec /= norm
        else:
            vec[0] = 1.0
        return [round(float(x), 6) for x in vec.tolist()]

    def embed_image_bytes(self, image_bytes: bytes) -> list[float]:
        if self._model is not None and self._preprocess is not None:
            with Image.open(io.BytesIO(image_bytes)) as img:
                tensor = self._preprocess(img.convert("RGB")).unsqueeze(0)
            with self._torch.no_grad():
                features = self._model.encode_image(tensor)
                features = features / features.norm(dim=-1, keepdim=True)
            return [float(x) for x in features[0].cpu().tolist()]
        return self._descriptor_embed(image_bytes)

    def embed_placeholder_from_attrs(self, shape: str, color: str, category: str) -> list[float]:
        """Generate a clean synthetic product thumbnail image and embed it consistently."""
        from PIL import ImageDraw

        color_map = {
            "black": (28, 26, 24),
            "tortoise": (122, 73, 36),
            "brown": (102, 65, 38),
            "gold": (197, 155, 56),
            "silver": (145, 152, 160),
            "rose": (185, 104, 87),
            "navy": (30, 58, 95),
            "green": (46, 94, 72),
            "transparent": (205, 198, 190),
        }
        rgb = color_map.get(color.lower(), (50, 45, 42))
        bg = (255, 248, 240) if category != "sunglasses" else (251, 226, 208)
        img = Image.new("RGB", (128, 128), bg)
        draw = ImageDraw.Draw(img)
        if shape.lower() in ("round", "oval"):
            draw.ellipse([18, 42, 56, 80], outline=rgb, width=5)
            draw.ellipse([72, 42, 110, 80], outline=rgb, width=5)
        elif shape.lower() in ("aviator", "cat-eye"):
            draw.polygon([(16, 44), (58, 48), (52, 84), (22, 80)], outline=rgb, width=4)
            draw.polygon([(70, 48), (112, 44), (106, 80), (76, 84)], outline=rgb, width=4)
        else:
            draw.rounded_rectangle([16, 44, 58, 78], radius=6, outline=rgb, width=5)
            draw.rounded_rectangle([70, 44, 112, 78], radius=6, outline=rgb, width=5)
        draw.line([58, 56, 70, 56], fill=rgb, width=4)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return self.embed_image_bytes(buf.getvalue())

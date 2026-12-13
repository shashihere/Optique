"""Extracts front-view transparent eyewear PNG cutouts from catalog product galleries."""
from __future__ import annotations

import asyncio
import io
import logging
import urllib.request
from collections import OrderedDict, deque
from pathlib import Path
from typing import Any

import httpx
from PIL import Image, ImageChops

logger = logging.getLogger(__name__)

_CACHE_MAX_ITEMS = 160
_CUTOUT_CACHE: OrderedDict[str, tuple[bytes, str]] = OrderedDict()


def _cache_get(key: str) -> tuple[bytes, str] | None:
    hit = _CUTOUT_CACHE.get(key)
    if hit is not None:
        _CUTOUT_CACHE.move_to_end(key)
    return hit


def _cache_put(key: str, value: tuple[bytes, str]) -> None:
    _CUTOUT_CACHE[key] = value
    _CUTOUT_CACHE.move_to_end(key)
    while len(_CUTOUT_CACHE) > _CACHE_MAX_ITEMS:
        _CUTOUT_CACHE.popitem(last=False)


def sort_candidate_urls(urls: list[str]) -> list[str]:
    """Prioritize likely straight-on front eyewear photos and deprioritize back/side shots."""
    unique: list[str] = []
    seen: set[str] = set()
    for raw in urls:
        u = str(raw or "").strip()
        if u.startswith(("http://", "https://")) and u not in seen:
            seen.add(u)
            unique.append(u)

    def _priority(url: str) -> tuple[int, str]:
        lower = url.lower()
        if "_back" in lower or "back." in lower:
            return (3, url)
        if "-pdp-1" in lower or "_001" in lower or "_1." in lower or "_1_" in lower or "front" in lower:
            return (0, url)
        if "-pdp-5" in lower or "_2." in lower or "_2_" in lower:
            return (1, url)
        return (2, url)

    return sorted(unique, key=_priority)


def score_front_candidate(raw_bytes: bytes) -> tuple[float, float, float]:
    """Score how well a product photo matches a symmetrical front-on eyewear shot (lower is better)."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        gray = img.convert("L")
        gray.thumbnail((240, 240))
        bw = gray.point(lambda p: 255 if p < 240 else 0)
        bbox = bw.getbbox()
        if not bbox:
            return (999.0, 0.0, 1.0)
        crop = bw.crop(bbox)
        w, h = crop.size
        aspect = w / max(1, h)
        if aspect < 1.65:
            return (50.0 - aspect, aspect, 1.0)
        diff = ImageChops.difference(crop, crop.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
        flat = diff.get_flattened_data() if hasattr(diff, "get_flattened_data") else diff.getdata()
        sym_err = sum(flat) / (255.0 * max(1, w * h))
        score = sym_err - min(aspect, 3.5) * 0.02
        return (score, aspect, sym_err)


def extract_transparent_frame_png(raw_bytes: bytes, max_width: int = 640) -> bytes:
    """Remove solid white studio backdrop and clear lens fill into a cropped transparent PNG."""
    with Image.open(io.BytesIO(raw_bytes)) as src:
        im = src.convert("RGBA")

    im.thumbnail((max_width, max_width), Image.Resampling.LANCZOS)
    w, h = im.size
    px: Any = im.load()
    if px is None:
        raise ValueError("Unable to access decoded image pixels")

    corners = [px[0, 0][3], px[w - 1, 0][3], px[0, h - 1][3], px[w - 1, h - 1][3]]
    if max(corners) >= 200:
        visited = bytearray(w * h)
        queue: deque[tuple[int, int]] = deque()

        def is_bg(r: int, g: int, b: int) -> bool:
            mx = max(r, g, b)
            mn = min(r, g, b)
            return mn >= 232 and (mx - mn) <= 22

        for x in range(w):
            for y in (0, h - 1):
                r, g, b, _ = px[x, y]
                if is_bg(r, g, b):
                    idx = y * w + x
                    if not visited[idx]:
                        visited[idx] = 1
                        queue.append((x, y))
        for y in range(h):
            for x in (0, w - 1):
                r, g, b, _ = px[x, y]
                if is_bg(r, g, b):
                    idx = y * w + x
                    if not visited[idx]:
                        visited[idx] = 1
                        queue.append((x, y))

        while queue:
            cx, cy = queue.popleft()
            px[cx, cy] = (255, 255, 255, 0)
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h:
                    nidx = ny * w + nx
                    if not visited[nidx]:
                        r, g, b, _ = px[nx, ny]
                        if is_bg(r, g, b):
                            visited[nidx] = 1
                            queue.append((nx, ny))

        # Key enclosed clear-lens studio white while preserving tinted lenses and crystal rims
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                mn = min(r, g, b)
                mx = max(r, g, b)
                sat = mx - mn
                if mn >= 236 and sat <= 16:
                    alpha = 14 if mn >= 244 else int((244 - mn) * 24)
                    px[x, y] = (r, g, b, max(0, min(255, alpha)))
                elif mn >= 216 and sat <= 18:
                    alpha = int(max(24, min(255, (238 - mn) * 10)))
                    px[x, y] = (r, g, b, alpha)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)

    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


_BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.lenskart.com/",
}


def _fetch_via_urllib(url: str, timeout: float) -> bytes | None:
    req = urllib.request.Request(url, headers=_BROWSER_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        ctype = str(resp.headers.get("Content-Type") or "").lower()
        data = resp.read()
        if ctype.startswith("text/html") or len(data) < 256:
            return None
        return data


async def _fetch_image_bytes(client: httpx.AsyncClient, url: str, timeout: float = 8.0) -> tuple[str, bytes] | None:
    try:
        resp = await client.get(url)
        ctype = str(resp.headers.get("content-type") or "").lower()
        if resp.status_code == 200 and not ctype.startswith("text/html") and len(resp.content) >= 256:
            return (url, resp.content)
    except Exception as exc:
        logger.debug("httpx fetch failed for %s: %s", url, exc)

    # Cloudflare/CDN often rejects httpx TLS fingerprint with 403 while stdlib urllib succeeds.
    try:
        data = await asyncio.to_thread(_fetch_via_urllib, url, timeout)
        if data is not None:
            return (url, data)
    except Exception as exc:
        logger.debug("urllib fallback failed for %s: %s", url, exc)
    return None


async def resolve_product_frame_cutout(
    product: dict[str, Any],
    *,
    frontend_public_dir: Path | None = None,
    http_timeout: float = 8.0,
) -> tuple[bytes, str] | None:
    """Resolve a transparent front-view PNG cutout for a product, with local SVG/PNG fallback."""
    pid = str(product.get("id") or product.get("external_id") or "")
    images = product.get("images") or {}
    primary = str(images.get("primary") or "")
    gallery = [str(u) for u in (images.get("gallery") or []) if u]
    candidates = sort_candidate_urls([*gallery, primary])
    cache_key = f"{pid}:{candidates[0] if candidates else images.get('tryon_asset', '')}"

    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    if frontend_public_dir is not None:
        cutouts_dir = (frontend_public_dir / "cutouts").resolve()
        for candidate_id in (pid, str(product.get("external_id") or "")):
            if candidate_id:
                cutout_file = (cutouts_dir / f"{candidate_id}.png").resolve()
                if cutout_file.parent == cutouts_dir and cutout_file.is_file():
                    result = (cutout_file.read_bytes(), "image/png")
                    _cache_put(cache_key, result)
                    return result

    tryon_asset_url = str(images.get("tryon_asset") or "").strip()
    if tryon_asset_url.startswith(("http://", "https://")) and ".png" in tryon_asset_url.lower():
        async with httpx.AsyncClient(timeout=http_timeout, follow_redirects=True) as client:
            fetched_cutout = await _fetch_image_bytes(client, tryon_asset_url, http_timeout)
            if fetched_cutout is not None:
                result = (fetched_cutout[1], "image/png")
                _cache_put(cache_key, result)
                return result

    if candidates:
        async with httpx.AsyncClient(timeout=http_timeout, follow_redirects=True, headers=_BROWSER_HEADERS) as client:
            first = await _fetch_image_bytes(client, candidates[0], http_timeout)
            best_raw: bytes | None = None
            best_score = 999.0

            if first is not None:
                score, aspect, sym_err = score_front_candidate(first[1])
                best_raw = first[1]
                best_score = score
                if aspect >= 2.2 and sym_err <= 0.08:
                    candidates_rest: list[str] = []
                else:
                    candidates_rest = candidates[1:5]
            else:
                candidates_rest = candidates[1:5]

            if candidates_rest:
                fetched = await asyncio.gather(
                    *(_fetch_image_bytes(client, u, http_timeout) for u in candidates_rest)
                )
                for item in fetched:
                    if item is None:
                        continue
                    score, _, _ = score_front_candidate(item[1])
                    if score < best_score:
                        best_score = score
                        best_raw = item[1]

            if best_raw is not None:
                try:
                    png_bytes = extract_transparent_frame_png(best_raw)
                    result = (png_bytes, "image/png")
                    _cache_put(cache_key, result)
                    return result
                except Exception as exc:
                    logger.warning("Failed extracting transparent frame PNG for %s: %s", pid, exc)

    # Local static asset fallback (/frames/*.png or /frames/*.svg)
    if frontend_public_dir is not None:
        for asset_path in (images.get("primary"), images.get("tryon_asset")):
            val = str(asset_path or "")
            if val.startswith("/frames/"):
                candidate = (frontend_public_dir / val.lstrip("/")).resolve()
                if candidate.is_file():
                    suffix = candidate.suffix.lower()
                    if suffix == ".png":
                        return (candidate.read_bytes(), "image/png")
                    if suffix == ".svg":
                        return (candidate.read_bytes(), "image/svg+xml")
    return None

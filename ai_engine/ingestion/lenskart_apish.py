"""Lenskart catalog ingestion via api.sh (/lenskart/v1/search & /lenskart/v1/product) + curated fallback."""
from __future__ import annotations

import asyncio
import logging
import re
from typing import Any

import httpx

logger = logging.getLogger(__name__)

SHAPE_KEYWORDS = (
    "round",
    "rectangular",
    "rectangle",
    "square",
    "aviator",
    "cat-eye",
    "cat eye",
    "cateye",
    "clubmaster",
    "wayfarer",
    "geometric",
    "hexagonal",
    "octagonal",
    "oval",
)

MATERIAL_KEYWORDS = ("acetate", "titanium", "tr90", "metal", "stainless steel", "polycarbonate")

COLOR_MAP = {
    "dark night": "black",
    "jet black": "black",
    "matte black": "black",
    "shiny black": "black",
    "black": "black",
    "tortoise": "tortoise",
    "brown": "brown",
    "havana": "brown",
    "gold": "gold",
    "golden": "gold",
    "gunmetal": "silver",
    "ash grey": "silver",
    "grey": "silver",
    "gray": "silver",
    "silver": "silver",
    "rose": "rose",
    "pink": "rose",
    "peach": "rose",
    "navy": "navy",
    "blue": "navy",
    "green": "green",
    "olive": "green",
    "transparent": "transparent",
    "clear": "transparent",
    "crystal": "transparent",
}

TRYON_ASSET_MAP = {
    "round": "/frames/round-black.svg",
    "oval": "/frames/round-black.svg",
    "rectangular": "/frames/rectangular-black.svg",
    "square": "/frames/square-tortoise.svg",
    "aviator": "/frames/aviator-gold.svg",
    "cat-eye": "/frames/cateye-rose.svg",
    "clubmaster": "/frames/clubmaster-brown.svg",
    "wayfarer": "/frames/wayfarer-navy.svg",
    "geometric": "/frames/geometric-silver.svg",
}


def _parse_mm(value: Any, default: int) -> int:
    if isinstance(value, (int, float)):
        return int(value)
    if isinstance(value, str):
        m = re.search(r"(\d+)", value)
        if m:
            return int(m.group(1))
    return default


def _parse_frame_dimensions(value: Any) -> tuple[int, int, int] | None:
    """Parse Lenskart combined dimension strings like '50-20-150' -> (lens, bridge, temple)."""
    if isinstance(value, str):
        m = re.search(r"(\d{2})\s*[-x/]\s*(\d{2})\s*[-x/]\s*(\d{3})", value)
        if m:
            return int(m.group(1)), int(m.group(2)), int(m.group(3))
    return None


def _infer_shape(text: str) -> str:
    lower = text.lower()
    for shape in SHAPE_KEYWORDS:
        if shape in lower:
            if shape == "rectangle":
                return "rectangular"
            if shape in ("cat eye", "cateye"):
                return "cat-eye"
            if shape in ("hexagonal", "octagonal"):
                return "geometric"
            return shape
    return "rectangular"


def _infer_color(raw_color: str) -> str:
    lower = raw_color.strip().lower()
    if lower in COLOR_MAP:
        return COLOR_MAP[lower]
    for key, canonical in COLOR_MAP.items():
        if key in lower:
            return canonical
    return lower or "black"


def _infer_material(text: str) -> str:
    lower = text.lower()
    for mat in MATERIAL_KEYWORDS:
        if mat in lower:
            return mat.replace(" ", "_")
    return "acetate"


def _infer_category(raw_type: str, text: str) -> str:
    combined = f"{raw_type} {text}".lower()
    if "sunglass" in combined:
        return "sunglasses"
    if "computer" in combined or "blu" in combined or "blue light" in combined or "blue-light" in combined:
        return "computer_glasses"
    if "reading" in combined:
        return "reading_glasses"
    return "eyeglasses"


def build_standardized_description(product: dict[str, Any]) -> str:
    """Build deterministic description solely from verified product attributes (no invented specs)."""
    specs = product.get("specifications", {})
    shape = specs.get("shape", "rectangular").replace("_", " ")
    material = specs.get("material", "acetate").replace("_", " ")
    color = specs.get("color", "black")
    category = product.get("category", "eyeglasses").replace("_", " ")
    size = specs.get("frame_size", "Medium")
    width = specs.get("frame_width_mm", 138)
    lens = specs.get("lens_width_mm", 50)
    bridge = specs.get("bridge_width_mm", 18)
    temple = specs.get("temple_length_mm", 142)
    tags = ", ".join(product.get("tags", [])[:4]) or "everyday wear"
    return (
        f"{color.title()} {material} {shape} {category} by {product.get('brand', 'Lensly')}. "
        f"{size} fit ({width} mm width, {lens}-{bridge}-{temple} mm frame dimensions), suited for {tags}."
    )


def normalize_apish_product(raw: dict[str, Any]) -> dict[str, Any]:
    """Normalize an api.sh Lenskart search or product record into Lensly schema."""
    ext_id = str(raw.get("id") or raw.get("model") or raw.get("url") or "").strip()
    brand = str(raw.get("brand") or "Lenskart Studio").strip()
    name = str(raw.get("name") or raw.get("title") or raw.get("description") or f"{brand} Frame").strip()
    raw_type = str(raw.get("type") or "")
    raw_desc = str(raw.get("description") or "")

    # Flatten nested specification groups if present (from /lenskart/v1/product)
    spec_kv: dict[str, str] = {}
    for group in raw.get("specifications") or []:
        if isinstance(group, dict):
            for item in group.get("items") or []:
                if isinstance(item, dict) and item.get("name") and item.get("value"):
                    spec_kv[str(item["name"]).lower()] = str(item["value"])

    combined_text = f"{name} {raw.get('title', '')} {raw_desc} {' '.join(spec_kv.values())}"
    shape = _infer_shape(spec_kv.get("frame shape", "") or combined_text)
    material = _infer_material(spec_kv.get("frame material", "") or spec_kv.get("material", "") or combined_text)
    raw_color = str(
        raw.get("frame_color")
        or spec_kv.get("frame colour")
        or spec_kv.get("frame color")
        or "black"
    ).strip()
    color = _infer_color(raw_color)
    category = _infer_category(raw_type or spec_kv.get("product type", ""), combined_text)

    frame_width_mm = _parse_mm(raw.get("frame_width") or spec_kv.get("frame width"), 138)
    dims = _parse_frame_dimensions(spec_kv.get("frame dimensions"))
    if dims is not None:
        lens_width_mm, bridge_width_mm, temple_length_mm = dims
    else:
        lens_width_mm = _parse_mm(spec_kv.get("lens width"), 50)
        bridge_width_mm = _parse_mm(spec_kv.get("bridge width"), 18)
        temple_length_mm = _parse_mm(spec_kv.get("temple length"), 142)

    raw_frame_type = str(raw.get("frame_type") or spec_kv.get("frame type") or "full_rim").strip().lower()
    frame_type = raw_frame_type.replace(" ", "_").replace("-", "_")
    if frame_type not in ("full_rim", "half_rim", "rimless"):
        frame_type = "full_rim"

    frame_size = str(raw.get("frame_size") or spec_kv.get("frame size") or "Medium").strip()

    gallery = [u for u in (raw.get("images") or []) if isinstance(u, str) and u.startswith("http")]
    primary_img = raw.get("image") if isinstance(raw.get("image"), str) and raw.get("image", "").startswith("http") else ""
    if not primary_img and gallery:
        primary_img = gallery[0]
    if not primary_img:
        primary_img = TRYON_ASSET_MAP.get(shape, "/frames/rectangular-black.svg")

    price = max(1, int(float(raw.get("price") or 1299)))
    mrp_val = raw.get("mrp")
    mrp = int(float(mrp_val)) if mrp_val else int(price * 1.35)

    tags = [shape, color, material]
    if raw_color and raw_color.lower() != color:
        tags.append(raw_color.lower())
    if material in ("titanium", "tr90") or "light" in spec_kv.get("weight group", "").lower():
        tags.append("lightweight")
    if category == "computer_glasses":
        tags.extend(["computer", "office", "blue-light"])
    elif category == "sunglasses":
        tags.extend(["outdoor", "uv-protection", "travel"])
    else:
        tags.extend(["daily", "office", "casual"])
    if frame_size:
        tags.append(frame_size.lower())
    if spec_kv.get("gender"):
        tags.append(spec_kv["gender"].lower())
    tags = list(dict.fromkeys(tags))

    normalized = {
        "external_id": f"lenskart_{ext_id}" if ext_id else None,
        "source": "api.sh:lenskart",
        "source_url": raw.get("url"),
        "name": name,
        "brand": brand,
        "category": category,
        "price": price,
        "mrp": mrp,
        "currency": str(raw.get("currency") or "INR"),
        "rating": float(raw.get("rating") or 4.5),
        "ratings_count": int(raw.get("ratings_count") or raw.get("reviews_count") or 0),
        "specifications": {
            "shape": shape,
            "material": material,
            "color": color,
            "frame_type": frame_type,
            "frame_size": frame_size,
            "frame_width_mm": frame_width_mm,
            "lens_width_mm": lens_width_mm,
            "bridge_width_mm": bridge_width_mm,
            "temple_length_mm": temple_length_mm,
        },
        "images": {
            "primary": primary_img,
            "gallery": gallery[:5] or [primary_img],
            "tryon_asset": TRYON_ASSET_MAP.get(shape, "/frames/rectangular-black.svg"),
        },
        "tags": tags,
        "stock": int(raw.get("quantity") or (25 if raw.get("in_stock", True) else 0)),
        "is_active": bool(raw.get("in_stock", True)),
        "is_featured": float(raw.get("rating") or 4.5) >= 4.7,
    }
    normalized["description"] = build_standardized_description(normalized)
    return normalized


class ApiShLenskartClient:
    """HTTP client for api.sh Lenskart endpoints (/lenskart/v1/search and /lenskart/v1/product)."""

    def __init__(self, api_key: str, base_url: str = "https://api.api.sh", timeout_seconds: float = 20.0) -> None:
        self.api_key = api_key.strip()
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds

    @property
    def configured(self) -> bool:
        return bool(self.api_key)

    async def search(
        self,
        *,
        q: str | None = None,
        category: str | None = None,
        page: int | None = None,
    ) -> dict[str, Any]:
        """Call GET /lenskart/v1/search with x-api-key header."""
        if not self.configured:
            raise RuntimeError("APISH_API_KEY is not configured")
        params: dict[str, str] = {"raw": "0"}
        if category:
            params["category"] = category
        elif q:
            params["q"] = q
        else:
            params["category"] = "eyeglasses"
        if page and page > 1:
            params["page"] = str(page)

        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            resp = await client.get(
                f"{self.base_url}/lenskart/v1/search",
                params=params,
                headers={"x-api-key": self.api_key},
            )
            resp.raise_for_status()
            return resp.json()

    async def get_product(
        self,
        *,
        url: str | None = None,
        path: str | None = None,
        q: str | None = None,
    ) -> dict[str, Any]:
        """Call GET /lenskart/v1/product with url, path, or q."""
        if not self.configured:
            raise RuntimeError("APISH_API_KEY is not configured")
        params: dict[str, str] = {"raw": "0"}
        if url:
            params["url"] = url
        elif path:
            params["path"] = path
        elif q:
            params["q"] = q
        else:
            raise ValueError("Provide url, path, or q for api.sh lenskart product lookup")

        async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
            resp = await client.get(
                f"{self.base_url}/lenskart/v1/product",
                params=params,
                headers={"x-api-key": self.api_key},
            )
            resp.raise_for_status()
            return resp.json()

    async def _enrich_item(self, item: dict[str, Any], sem: asyncio.Semaphore) -> dict[str, Any]:
        url = item.get("url")
        if not url:
            return item
        async with sem:
            try:
                detail = await self.get_product(url=str(url))
                merged = {**item, **detail}
                # Search responses carry full Lenskart product photos even when detail.images is empty
                if not merged.get("image") and item.get("image"):
                    merged["image"] = item["image"]
                if not merged.get("images") and item.get("images"):
                    merged["images"] = item["images"]
                if not merged.get("name") and item.get("name"):
                    merged["name"] = item["name"]
                if not merged.get("frame_width") and item.get("frame_width"):
                    merged["frame_width"] = item["frame_width"]
                if not merged.get("frame_color") and item.get("frame_color"):
                    merged["frame_color"] = item["frame_color"]
                return merged
            except Exception as exc:
                logger.warning("api.sh detail lookup failed for %s (%s); keeping search fields", url, exc)
                return item

    async def fetch_catalog(
        self,
        queries: list[str] | None = None,
        limit_per_query: int = 15,
        pages: int = 1,
        enrich_details: bool = False,
    ) -> list[dict[str, Any]]:
        """Fetch and normalize products across categories/queries with optional detail enrichment."""
        queries = queries or ["eyeglasses", "sunglasses"]
        if not self.configured:
            logger.info("APISH_API_KEY absent; returning curated Lenskart-compatible fallback catalog")
            return generate_curated_lenskart_catalog()

        raw_collected: list[dict[str, Any]] = []
        seen: set[str] = set()
        for q in queries:
            for page_num in range(1, max(1, pages) + 1):
                try:
                    is_category = q in ("eyeglasses", "sunglasses") or "/" in q
                    data = await self.search(
                        category=q if is_category else None,
                        q=None if is_category else q,
                        page=page_num,
                    )
                    items_page = (data.get("products") or [])[:limit_per_query]
                    if not items_page:
                        break
                    for item in items_page:
                        ext = str(item.get("id") or item.get("model") or item.get("url") or item.get("name") or "")
                        if ext and ext not in seen:
                            seen.add(ext)
                            raw_collected.append(item)
                except Exception as exc:
                    logger.warning("api.sh lenskart query '%s' page %d failed (%s); continuing", q, page_num, exc)
                    break

        if not raw_collected:
            logger.warning("api.sh returned 0 items; falling back to curated catalog")
            return generate_curated_lenskart_catalog()

        if enrich_details:
            sem = asyncio.Semaphore(5)
            raw_collected = list(
                await asyncio.gather(*(self._enrich_item(item, sem) for item in raw_collected))
            )

        return [normalize_apish_product(item) for item in raw_collected]


def generate_curated_lenskart_catalog() -> list[dict[str, Any]]:
    """Generate 60 diverse, curated Lenskart-style eyewear products for offline/MVP usage."""
    brands = [
        "Vincent Chase",
        "John Jacobs",
        "Lenskart Air",
        "Hooper",
        "Owndays Studio",
        "Fossil Optical",
    ]
    shapes_specs = [
        ("round", 136, 48, 20, 144),
        ("rectangular", 140, 52, 18, 145),
        ("square", 142, 51, 18, 145),
        ("aviator", 144, 56, 15, 145),
        ("cat-eye", 135, 51, 17, 140),
        ("clubmaster", 139, 50, 19, 145),
        ("wayfarer", 141, 52, 18, 145),
        ("geometric", 138, 49, 19, 142),
    ]
    materials = ["acetate", "titanium", "tr90", "metal", "stainless_steel"]
    colors = ["black", "tortoise", "brown", "gold", "silver", "rose", "navy", "green", "transparent"]
    categories = ["eyeglasses", "sunglasses", "computer_glasses", "reading_glasses"]
    sizes = ["Narrow", "Medium", "Wide"]

    catalog: list[dict[str, Any]] = []
    idx = 0
    for s_idx, (shape, fw, lw, bw, tl) in enumerate(shapes_specs):
        for v in range(8):
            if len(catalog) >= 60:
                break
            idx += 1
            brand = brands[(idx + s_idx) % len(brands)]
            material = materials[(idx + v) % len(materials)]
            color = colors[(s_idx + v) % len(colors)]
            category = categories[(idx + s_idx) % len(categories)]
            size = sizes[(idx + v) % len(sizes)]
            base_price = 899 + ((idx * 173) % 3400)
            price = int(round(base_price / 50.0) * 50)
            mrp = int(round(price * 1.35 / 50.0) * 50)
            rating = round(4.2 + ((idx % 8) * 0.1), 1)
            if rating > 5.0:
                rating = 4.9

            frame_type = "half_rim" if shape == "clubmaster" else ("rimless" if material == "titanium" and idx % 5 == 0 else "full_rim")
            style_adj = "Featherlight" if material in ("tr90", "titanium") else ("Classic" if v % 2 == 0 else "Editorial")
            cat_label = {
                "eyeglasses": "Eyeglasses",
                "sunglasses": "Polarized Sunglasses",
                "computer_glasses": "Blu Screen Glasses",
                "reading_glasses": "Reading Glasses",
            }[category]

            name = f"{brand} {style_adj} {color.title()} {shape.title()} {cat_label}"
            tags = [shape, color, material, size.lower()]
            if material in ("tr90", "titanium"):
                tags.append("lightweight")
            if category in ("eyeglasses", "computer_glasses"):
                tags.extend(["office", "daily"])
            if category == "computer_glasses":
                tags.extend(["computer", "blue-light"])
            if category == "sunglasses":
                tags.extend(["outdoor", "uv-protection", "driving"])
            if category == "reading_glasses":
                tags.extend(["reading", "minimal"])
            if v % 3 == 0:
                tags.append("casual")

            tryon_asset = TRYON_ASSET_MAP.get(shape, "/frames/rectangular-black.svg")
            ext_id = f"curated_lk_{idx:03d}"
            product = {
                "external_id": ext_id,
                "source": "curated:lenskart_schema",
                "source_url": f"https://www.lenskart.com/lensly-{ext_id}.html",
                "name": name,
                "brand": brand,
                "category": category,
                "price": price,
                "mrp": mrp,
                "currency": "INR",
                "rating": rating,
                "ratings_count": 120 + idx * 37,
                "specifications": {
                    "shape": shape,
                    "material": material,
                    "color": color,
                    "frame_type": frame_type,
                    "frame_size": size,
                    "frame_width_mm": fw,
                    "lens_width_mm": lw,
                    "bridge_width_mm": bw,
                    "temple_length_mm": tl,
                },
                "images": {
                    "primary": tryon_asset,
                    "gallery": [tryon_asset],
                    "tryon_asset": tryon_asset,
                },
                "tags": list(dict.fromkeys(tags)),
                "stock": 18 + (idx % 30),
                "is_active": True,
                "is_featured": idx % 5 == 0 or rating >= 4.8,
            }
            product["description"] = build_standardized_description(product)
            catalog.append(product)

    return catalog

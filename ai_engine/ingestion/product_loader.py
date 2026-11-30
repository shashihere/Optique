"""Product validation, normalization, and batch loading helpers."""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from ai_engine.ingestion.lenskart_apish import (
    TRYON_ASSET_MAP,
    build_standardized_description,
    normalize_apish_product,
)


def validate_and_normalize_product(raw: dict[str, Any]) -> dict[str, Any]:
    """Validate required fields and normalize product dictionaries or api.sh records."""
    if "frame_color" in raw or "frame_type" in raw or (isinstance(raw.get("specifications"), list)):
        return normalize_apish_product(raw)

    raw_specs = raw.get("specifications")
    specs: dict[str, Any] = raw_specs if isinstance(raw_specs, dict) else {}
    shape = str(specs.get("shape") or raw.get("shape") or "rectangular").lower().strip()
    material = str(specs.get("material") or raw.get("material") or "acetate").lower().strip()
    color = str(specs.get("color") or raw.get("color") or "black").lower().strip()
    category = str(raw.get("category") or "eyeglasses").lower().strip()
    if category not in ("eyeglasses", "sunglasses", "computer_glasses", "reading_glasses"):
        category = "eyeglasses"

    raw_images = raw.get("images")
    images: dict[str, Any] = raw_images if isinstance(raw_images, dict) else {}
    tryon_asset = str(images.get("tryon_asset") or TRYON_ASSET_MAP.get(shape, "/frames/rectangular-black.svg"))
    primary = str(images.get("primary") or raw.get("image") or tryon_asset)

    price_val = int(float(str(raw["price"])))
    mrp_raw = raw.get("mrp")
    mrp_val = int(float(str(mrp_raw))) if mrp_raw is not None else int(price_val * 1.3)
    stock_raw = raw.get("stock")
    stock_val = int(stock_raw) if stock_raw is not None else 25

    product = {
        "external_id": raw.get("external_id"),
        "source": raw.get("source") or "admin",
        "source_url": raw.get("source_url"),
        "name": str(raw["name"]).strip(),
        "brand": str(raw.get("brand") or "Lensly").strip(),
        "category": category,
        "price": price_val,
        "mrp": mrp_val,
        "currency": str(raw.get("currency") or "INR"),
        "rating": float(raw.get("rating") or 4.5),
        "ratings_count": int(raw.get("ratings_count") or 0),
        "specifications": {
            "shape": shape,
            "material": material,
            "color": color,
            "frame_type": str(specs.get("frame_type") or "full_rim"),
            "frame_size": str(specs.get("frame_size") or "Medium"),
            "frame_width_mm": int(specs.get("frame_width_mm") or 138),
            "lens_width_mm": int(specs.get("lens_width_mm") or 50),
            "bridge_width_mm": int(specs.get("bridge_width_mm") or 18),
            "temple_length_mm": int(specs.get("temple_length_mm") or 142),
        },
        "images": {
            "primary": primary,
            "gallery": list(images.get("gallery") or [primary]),
            "tryon_asset": tryon_asset,
        },
        "tags": list(raw.get("tags") or [shape, color, material]),
        "stock": stock_val,
        "is_active": bool(raw.get("is_active", True)),
        "is_featured": bool(raw.get("is_featured", False)),
    }
    product["description"] = str(raw.get("description") or "").strip() or build_standardized_description(product)
    return product


def load_products_from_file(path: str | Path) -> list[dict[str, Any]]:
    """Load and normalize products from JSON or CSV."""
    p = Path(path)
    if p.suffix.lower() == ".json":
        rows = json.loads(p.read_text(encoding="utf-8"))
        return [validate_and_normalize_product(r) for r in rows]
    if p.suffix.lower() == ".csv":
        with p.open("r", encoding="utf-8") as fh:
            reader = csv.DictReader(fh)
            return [validate_and_normalize_product(row) for row in reader]
    raise ValueError(f"Unsupported import format: {p.suffix}")

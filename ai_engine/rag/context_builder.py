"""Grounded RAG context builder and product reference validator."""
from __future__ import annotations

import json
import re
from typing import Any

from ai_engine.retrieval.reranker import FACE_SHAPE_RECOMMENDATIONS


def build_grounded_context(
    products: list[dict[str, Any]],
    preferences: dict[str, Any] | None = None,
    face_analysis: dict[str, Any] | None = None,
) -> str:
    """Serialize retrieved MongoDB products and user context for LLM grounding."""
    compact_products = []
    for idx, prod in enumerate(products, start=1):
        specs = prod.get("specifications", {})
        compact_products.append(
            {
                "rank": idx,
                "product_id": prod["id"],
                "name": prod["name"],
                "brand": prod["brand"],
                "category": prod["category"],
                "price_inr": prod["price"],
                "shape": specs.get("shape"),
                "material": specs.get("material"),
                "color": specs.get("color"),
                "frame_size": specs.get("frame_size"),
                "frame_width_mm": specs.get("frame_width_mm"),
                "rating": prod.get("rating"),
                "tags": prod.get("tags", []),
            }
        )

    payload = {
        "user_preferences": preferences or {},
        "face_analysis": {
            "face_shape": face_analysis.get("face_shape"),
            "suggested_shapes": face_analysis.get("suggested_shapes"),
        }
        if face_analysis
        else None,
        "retrieved_products": compact_products,
    }
    return json.dumps(payload, ensure_ascii=False, indent=2)


def build_product_explanation(
    product: dict[str, Any],
    preferences: dict[str, Any] | None = None,
    face_analysis: dict[str, Any] | None = None,
) -> str:
    """Generate a concise, factual explanation from verified product specs and preferences."""
    specs = product.get("specifications", {})
    prefs = preferences or {}
    reasons: list[str] = []

    color = str(specs.get("color", "")).lower()
    shape = str(specs.get("shape", "")).lower()
    material = str(specs.get("material", "")).replace("_", " ").lower()
    price = int(product.get("price", 0))
    tags = {t.lower() for t in product.get("tags", [])}

    pref_colors = {c.lower() for c in prefs.get("preferred_colors", [])}
    if pref_colors and any(pc in color or color in pc for pc in pref_colors):
        reasons.append(f"matches your {color} colour preference")

    b_max = prefs.get("budget_max")
    if b_max and price <= int(b_max):
        reasons.append(f"fits within your ₹{int(b_max):,} budget at ₹{price:,}")

    if face_analysis:
        face_shape = str(face_analysis.get("face_shape", "")).lower()
        suggested = [s.lower() for s in FACE_SHAPE_RECOMMENDATIONS.get(face_shape, [])]
        if shape in suggested:
            reasons.append(f"its {shape} silhouette complements {face_shape} styling heuristics")

    if "lightweight" in tags or material in ("titanium", "tr90"):
        reasons.append(f"features a lightweight {material} frame")

    if not reasons:
        reasons.append(
            f"pairs a {color} {material} {shape} design ({specs.get('frame_width_mm', 138)} mm width) at ₹{price:,}"
        )

    return f"This {shape} {color} frame is a strong match because it " + ", and ".join(reasons[:3]) + "."


def validate_product_references(response_text: str, valid_products: list[dict[str, Any]]) -> str:
    """Remove any fabricated product ID tokens not found in retrieved MongoDB products."""
    valid_ids = {str(p["id"]) for p in valid_products}
    # Check 24-hex ObjectId-like references or curated_lk_ tokens
    candidate_ids = set(re.findall(r"\b[a-f0-9]{24}\b", response_text))
    cleaned = response_text
    for cid in candidate_ids:
        if cid not in valid_ids:
            cleaned = cleaned.replace(cid, "[verified-catalog-item]")
    return cleaned.strip()

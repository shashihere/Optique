"""Business-constraint ranking combining relevance, budget, face shape, color, and usage."""
from __future__ import annotations

from typing import Any

FACE_SHAPE_RECOMMENDATIONS: dict[str, list[str]] = {
    "oval": ["rectangular", "square", "round", "wayfarer", "aviator"],
    "round": ["rectangular", "square", "wayfarer", "cat-eye", "geometric"],
    "square": ["round", "oval", "aviator", "cat-eye", "clubmaster"],
    "heart": ["round", "aviator", "cat-eye", "geometric", "oval"],
    "diamond": ["cat-eye", "oval", "round", "clubmaster"],
    "oblong": ["round", "square", "aviator", "wayfarer", "clubmaster"],
}


def score_candidate(
    product: dict[str, Any],
    *,
    relevance_norm: float,
    preferences: dict[str, Any] | None = None,
    face_shape: str | None = None,
    desired_usage: list[str] | None = None,
) -> tuple[float, dict[str, float]]:
    """Compute S = 0.35R + 0.25P + 0.20F + 0.10C + 0.10U over normalized [0,1] signals."""
    prefs = preferences or {}
    specs = product.get("specifications", {})
    price = int(product.get("price", 0))
    shape = str(specs.get("shape", "")).lower()
    color = str(specs.get("color", "")).lower()
    tags = {t.lower() for t in product.get("tags", [])}

    # R: Semantic relevance
    r_score = max(0.0, min(1.0, relevance_norm))

    # P: Budget suitability
    b_min = prefs.get("budget_min")
    b_max = prefs.get("budget_max")
    if b_max is None and b_min is None:
        p_score = 0.8
    else:
        lo = int(b_min or 0)
        hi = int(b_max or 999999)
        if lo <= price <= hi:
            p_score = 1.0
        elif price > hi:
            overshoot = (price - hi) / max(1, hi)
            p_score = max(0.0, 1.0 - overshoot * 2.0)
        else:
            p_score = 0.85

    # F: Face-shape compatibility + preferred shape
    pref_shapes = {s.lower() for s in prefs.get("preferred_shapes", [])}
    if face_shape and face_shape.lower() in FACE_SHAPE_RECOMMENDATIONS:
        compatible = FACE_SHAPE_RECOMMENDATIONS[face_shape.lower()]
        if shape in compatible[:2]:
            f_score = 1.0
        elif shape in compatible:
            f_score = 0.75
        else:
            f_score = 0.35
        if shape in pref_shapes:
            f_score = min(1.0, f_score + 0.15)
    elif pref_shapes:
        f_score = 1.0 if shape in pref_shapes else 0.35
    else:
        f_score = 0.65

    # C: Color preference match
    pref_colors = {c.lower() for c in prefs.get("preferred_colors", [])}
    if pref_colors:
        c_score = 1.0 if any(pc in color or color in pc for pc in pref_colors) else 0.25
    else:
        c_score = 0.6

    # U: Usage suitability
    target_usage = {u.lower() for u in (desired_usage or prefs.get("usage") or [])}
    if target_usage:
        overlap = len(target_usage & tags)
        u_score = min(1.0, 0.3 + 0.35 * overlap) if overlap > 0 else 0.25
    else:
        u_score = 0.6

    total = 0.35 * r_score + 0.25 * p_score + 0.20 * f_score + 0.10 * c_score + 0.10 * u_score
    breakdown = {
        "relevance": round(r_score, 3),
        "budget": round(p_score, 3),
        "face_shape": round(f_score, 3),
        "color": round(c_score, 3),
        "usage": round(u_score, 3),
    }
    return round(total, 4), breakdown


def rerank_products(
    products: list[dict[str, Any]],
    raw_scores: dict[str, float],
    *,
    preferences: dict[str, Any] | None = None,
    face_shape: str | None = None,
    desired_usage: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Rank hydrated MongoDB product documents using business constraints and scoring weights."""
    if not products:
        return []
    max_raw = max((raw_scores.get(p["id"], 0.0) for p in products), default=1.0) or 1.0
    scored: list[dict[str, Any]] = []
    for prod in products:
        rel_norm = raw_scores.get(prod["id"], 0.0) / max_raw
        final_score, breakdown = score_candidate(
            prod,
            relevance_norm=rel_norm,
            preferences=preferences,
            face_shape=face_shape,
            desired_usage=desired_usage,
        )
        scored.append({"product": prod, "score": final_score, "score_breakdown": breakdown})
    scored.sort(key=lambda item: float(item["score"]), reverse=True)
    return scored

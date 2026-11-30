"""Rule-based face shape classification and eyewear styling guidance."""
from __future__ import annotations

from typing import Any

from ai_engine.retrieval.reranker import FACE_SHAPE_RECOMMENDATIONS

STYLING_NOTES: dict[str, str] = {
    "oval": "Balanced proportions pair cleanly with most silhouettes — rectangular and square frames add subtle definition, while round shapes preserve harmony.",
    "round": "Angular rectangular, square, and geometric frames introduce crisp vertical lines that elongate softer contours.",
    "square": "Curved round, oval, and aviator frames soften strong jaw and forehead angles.",
    "heart": "Bottom-balanced round, oval, and light aviator silhouettes offset a wider brow line.",
    "diamond": "Cat-eye, oval, and browline clubmaster frames highlight prominent cheekbones while balancing narrower temples.",
    "oblong": "Deeper square, aviator, and wayfarer frames add horizontal structure across longer facial proportions.",
}


def classify_face_shape(measurements: dict[str, float]) -> dict[str, Any]:
    """Classify face proportions into styling categories with confidence & guidance."""
    length_r = float(measurements.get("face_length_ratio", 1.25))
    forehead_r = float(measurements.get("forehead_width_ratio", 0.88))
    jaw_r = float(measurements.get("jaw_width_ratio", 0.78))

    if length_r >= 1.40:
        shape = "oblong"
        conf = 0.80
    elif length_r <= 1.13 and jaw_r >= 0.84:
        shape = "round"
        conf = 0.79
    elif jaw_r >= 0.90 and forehead_r >= 0.88 and length_r <= 1.28:
        shape = "square"
        conf = 0.81
    elif forehead_r - jaw_r >= 0.14:
        shape = "heart"
        conf = 0.78
    elif forehead_r <= 0.85 and jaw_r <= 0.82:
        shape = "diamond"
        conf = 0.77
    else:
        shape = "oval"
        conf = 0.83

    return {
        "face_shape": shape,
        "confidence": conf,
        "suggested_shapes": FACE_SHAPE_RECOMMENDATIONS[shape],
        "styling_notes": STYLING_NOTES[shape],
    }

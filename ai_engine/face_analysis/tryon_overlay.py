"""Stage 1 local Canvas overlay alignment helper for Virtual Try-On."""
from __future__ import annotations

from typing import Any


def compute_tryon_alignment(
    measurements: dict[str, Any] | None = None,
    *,
    scale: float = 1.0,
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    rotation_deg: float = 0.0,
) -> dict[str, float]:
    """Compute normalized frame overlay coordinates from cached face landmarks + user adjustments."""
    m = measurements or {}
    lx = float(m.get("left_eye_x", 0.38))
    ly = float(m.get("left_eye_y", 0.42))
    rx = float(m.get("right_eye_x", 0.62))
    ry = float(m.get("right_eye_y", 0.42))
    base_angle = float(m.get("eye_line_angle_deg", 0.0))

    eye_distance = max(0.14, abs(rx - lx))
    center_x = max(0.1, min(0.9, ((lx + rx) / 2.0) + offset_x))
    eye_y = max(0.1, min(0.9, ((ly + ry) / 2.0) + offset_y))

    return {
        "center_x": round(center_x, 4),
        "eye_y": round(eye_y, 4),
        "eye_distance": round(eye_distance * scale, 4),
        "frame_width_ratio": round(min(0.85, eye_distance * 2.05 * scale), 4),
        "angle_deg": round(base_angle + rotation_deg, 2),
    }

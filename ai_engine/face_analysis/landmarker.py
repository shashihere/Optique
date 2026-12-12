"""MediaPipe Face Landmarker with OpenCV and Pillow geometric fallbacks."""
from __future__ import annotations

import io
import logging
import math
from typing import Any

import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


class FaceLandmarkerService:
    """Extracts facial proportions and eye/nose anchors from user portraits."""

    def __init__(self) -> None:
        self._mp_face_mesh: Any = None
        self._cv2: Any = None
        try:
            import mediapipe as mp  # type: ignore

            if hasattr(mp, "solutions") and hasattr(mp.solutions, "face_mesh"):
                self._mp_face_mesh = mp.solutions.face_mesh.FaceMesh(
                    static_image_mode=True,
                    max_num_faces=1,
                    refine_landmarks=True,
                    min_detection_confidence=0.5,
                )
        except Exception as exc:
            logger.info("MediaPipe FaceMesh unavailable (%s); trying OpenCV/Pillow analyzer", exc)

        try:
            import cv2  # type: ignore

            self._cv2 = cv2
        except Exception:
            self._cv2 = None

    def analyze_image(self, image_bytes: bytes) -> tuple[dict[str, float], str]:
        """Return normalized facial measurements and detector backend name."""
        with Image.open(io.BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB")
            arr = np.asarray(rgb)

        if self._mp_face_mesh is not None:
            result = self._try_mediapipe(arr)
            if result is not None:
                return result, "mediapipe"

        if self._cv2 is not None:
            result = self._try_opencv(arr)
            if result is not None:
                return result, "opencv-haar"

        return self._pillow_geometry(arr), "pillow-heuristic"

    def _try_mediapipe(self, rgb_arr: np.ndarray) -> dict[str, float] | None:
        try:
            results = self._mp_face_mesh.process(rgb_arr)
            if not results.multi_face_landmarks:
                return None
            lm = results.multi_face_landmarks[0].landmark
            # Key FaceMesh indices: top=10, chin=152, left_cheek=234, right_cheek=454,
            # left_forehead=54, right_forehead=284, left_jaw=172, right_jaw=397,
            # left_eye=33/133, right_eye=362/263, nose_bridge=6
            forehead_y = lm[10].y
            chin_y = lm[152].y
            face_h = max(0.05, chin_y - forehead_y)
            cheek_w = max(0.05, abs(lm[454].x - lm[234].x))
            forehead_w = max(0.04, abs(lm[284].x - lm[54].x))
            jaw_w = max(0.04, abs(lm[397].x - lm[172].x))

            lx = (lm[33].x + lm[133].x) / 2.0
            ly = (lm[33].y + lm[133].y) / 2.0
            rx = (lm[362].x + lm[263].x) / 2.0
            ry = (lm[362].y + lm[263].y) / 2.0
            eye_dist = math.hypot(rx - lx, ry - ly)
            angle_deg = math.degrees(math.atan2(ry - ly, max(1e-5, rx - lx)))

            return {
                "face_length_ratio": round(face_h / cheek_w, 3),
                "forehead_width_ratio": round(forehead_w / cheek_w, 3),
                "cheekbone_width_ratio": 1.0,
                "jaw_width_ratio": round(jaw_w / cheek_w, 3),
                "eye_distance_ratio": round(eye_dist / cheek_w, 3),
                "eye_line_angle_deg": round(angle_deg, 2),
                "nose_bridge_x": round(float(lm[6].x), 4),
                "nose_bridge_y": round(float(lm[6].y), 4),
                "left_eye_x": round(float(lx), 4),
                "left_eye_y": round(float(ly), 4),
                "right_eye_x": round(float(rx), 4),
                "right_eye_y": round(float(ry), 4),
            }
        except Exception as exc:
            logger.warning("MediaPipe inference failed (%s)", exc)
            return None

    def _try_opencv(self, rgb_arr: np.ndarray) -> dict[str, float] | None:
        try:
            cv2 = self._cv2
            gray = cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2GRAY)
            h, w = gray.shape
            face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
            eye_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye.xml")
            faces = face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(48, 48))
            if len(faces) == 0:
                return None
            fx, fy, fw, fh = max(faces, key=lambda r: r[2] * r[3])
            roi = gray[fy : fy + fh, fx : fx + fw]
            eyes = eye_cascade.detectMultiScale(roi, scaleFactor=1.1, minNeighbors=3)

            lx, ly = (fx + 0.34 * fw) / w, (fy + 0.38 * fh) / h
            rx, ry = (fx + 0.66 * fw) / w, (fy + 0.38 * fh) / h
            if len(eyes) >= 2:
                eyes_sorted = sorted(eyes, key=lambda e: e[0])[:2]
                ex1, ey1, ew1, eh1 = eyes_sorted[0]
                ex2, ey2, ew2, eh2 = eyes_sorted[1]
                lx, ly = (fx + ex1 + ew1 / 2.0) / w, (fy + ey1 + eh1 / 2.0) / h
                rx, ry = (fx + ex2 + ew2 / 2.0) / w, (fy + ey2 + eh2 / 2.0) / h

            # Estimate upper/lower width via horizontal edge mass in face ROI
            edges = cv2.Canny(roi, 50, 140)
            upper_span = self._band_span(edges[: fh // 3, :], fw)
            mid_span = self._band_span(edges[fh // 3 : 2 * fh // 3, :], fw)
            lower_span = self._band_span(edges[2 * fh // 3 :, :], fw)
            cheek = max(0.35, mid_span)
            eye_dist = math.hypot(rx - lx, ry - ly) / max(0.1, fw / w)
            angle = math.degrees(math.atan2(ry - ly, max(1e-5, rx - lx)))
            return {
                "face_length_ratio": round((fh / max(1, fw)) / cheek * 0.92, 3),
                "forehead_width_ratio": round(upper_span / cheek, 3),
                "cheekbone_width_ratio": round(cheek, 3),
                "jaw_width_ratio": round(lower_span / cheek, 3),
                "eye_distance_ratio": round(eye_dist, 3),
                "eye_line_angle_deg": round(angle, 2),
                "nose_bridge_x": round((lx + rx) / 2.0, 4),
                "nose_bridge_y": round(((ly + ry) / 2.0) + 0.03, 4),
                "left_eye_x": round(lx, 4),
                "left_eye_y": round(ly, 4),
                "right_eye_x": round(rx, 4),
                "right_eye_y": round(ry, 4),
            }
        except Exception as exc:
            logger.warning("OpenCV face analysis fallback failed (%s)", exc)
            return None

    @staticmethod
    def _band_span(band: np.ndarray, width: int) -> float:
        cols = np.where(band.sum(axis=0) > 0)[0]
        if len(cols) < 2:
            return 0.82
        return max(0.45, min(1.0, float(cols[-1] - cols[0]) / max(1, width)))

    @staticmethod
    def _pillow_geometry(rgb_arr: np.ndarray) -> dict[str, float]:
        """Analyze portrait skin/contrast bounds deterministically when CV libs are absent."""
        h, w, _ = rgb_arr.shape
        arr_f = rgb_arr.astype(np.float32)
        gray = arr_f.mean(axis=2)
        gy = np.abs(np.diff(gray, axis=0, prepend=gray[:1, :]))
        gx = np.abs(np.diff(gray, axis=1, prepend=gray[:, :1]))
        grad = gx + gy
        thresh = float(np.percentile(grad, 72))
        mask = grad > max(8.0, thresh)

        # Skin-chroma localization avoids wide torso/suit/background distortion in chest-up portraits
        r, g, b = arr_f[:, :, 0], arr_f[:, :, 1], arr_f[:, :, 2]
        cb = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b
        cr = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b
        skin = (cr >= 133) & (cr <= 178) & (cb >= 77) & (cb <= 130) & (r > 50) & (r > b)
        skin[int(h * 0.78) :, :] = False
        skin_ys, skin_xs = np.where(skin)

        if len(skin_xs) >= max(60, int(w * h * 0.015)):
            x_min, x_max = int(np.percentile(skin_xs, 6)), int(np.percentile(skin_xs, 94))
            y_min = int(np.percentile(skin_ys, 3))
            fw = max(24, x_max - x_min)
            y_max = min(h, y_min + int(fw * 1.38))
            fh = max(24, y_max - y_min)

            eb_y0 = min(h - 4, y_min + int(fw * 0.14))
            eb_y1 = min(h, y_min + int(fw * 0.55))
            lx0, lx1 = max(0, x_min + int(fw * 0.12)), min(w, x_min + int(fw * 0.44))
            rx0, rx1 = max(0, x_min + int(fw * 0.56)), min(w, x_min + int(fw * 0.88))
            if eb_y1 > eb_y0 + 2 and lx1 > lx0 and rx1 > rx0:
                l_band = gray[eb_y0:eb_y1, lx0:lx1]
                r_band = gray[eb_y0:eb_y1, rx0:rx1]
                row_darkness = -(l_band.mean(axis=1) + r_band.mean(axis=1))
                eye_y = min(0.85, (eb_y0 + int(np.argmax(row_darkness)) + fw * 0.03) / h)
            else:
                eye_y = (y_min + fh * 0.32) / h
            half_eye = (fw * 0.24) / w
        else:
            ys, xs = np.where(mask)
            if len(xs) > 20:
                x_min, x_max = int(np.percentile(xs, 12)), int(np.percentile(xs, 88))
                y_min, y_max = int(np.percentile(ys, 10)), int(np.percentile(ys, 90))
            else:
                x_min, x_max = int(w * 0.25), int(w * 0.75)
                y_min, y_max = int(h * 0.15), int(h * 0.85)
            fw = max(24, x_max - x_min)
            fh = max(24, y_max - y_min)
            eye_y = (y_min + fh * 0.38) / h
            half_eye = (fw * 0.21) / w

        def _row_spread(y_start: int, y_end: int, default_ratio: float) -> float:
            sub = mask[max(0, y_start) : min(h, y_end), max(0, x_min) : min(w, x_max)]
            _, c_idx = np.where(sub)
            if len(c_idx) < 8:
                return default_ratio
            span = (int(np.percentile(c_idx, 90)) - int(np.percentile(c_idx, 10))) / max(1, fw)
            return max(0.55, min(1.05, float(span)))

        upper = _row_spread(y_min, y_min + fh // 3, 0.86)
        mid = _row_spread(y_min + fh // 3, y_min + 2 * fh // 3, 0.94)
        lower = _row_spread(y_min + 2 * fh // 3, y_max, 0.78)
        cx = (x_min + x_max) / (2.0 * w)

        return {
            "face_length_ratio": round(max(1.02, min(1.55, fh / max(1, fw))), 3),
            "forehead_width_ratio": round(upper / max(0.5, mid), 3),
            "cheekbone_width_ratio": round(mid, 3),
            "jaw_width_ratio": round(lower / max(0.5, mid), 3),
            "eye_distance_ratio": round((half_eye * 2.0 * w) / max(1, fw), 3),
            "eye_line_angle_deg": 0.0,
            "nose_bridge_x": round(cx, 4),
            "nose_bridge_y": round(min(0.85, eye_y + 0.03), 4),
            "left_eye_x": round(max(0.15, cx - half_eye), 4),
            "left_eye_y": round(eye_y, 4),
            "right_eye_x": round(min(0.85, cx + half_eye), 4),
            "right_eye_y": round(eye_y, 4),
        }

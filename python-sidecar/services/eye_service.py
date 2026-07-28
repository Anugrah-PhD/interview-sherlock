"""
============================================
Eye Tracking Service
============================================
Detects gaze direction and suspicious patterns
using InsightFace 5-point keypoints and head
pose estimation.

Detects:
  - Looking at another screen (left/right)
  - Looking down at phone/paper
  - Frequent gaze shifts
============================================
"""

import time
import numpy as np
from collections import defaultdict
from config import get_config


class EyeService:
    def __init__(self):
        self._config = get_config()
        self._gaze_history = defaultdict(list)
        self._max_history = 90
        self._alert_cooldown = {}  # track_key -> last alert time
        self._COOLDOWN_SECONDS = 5

    def _load_model(self):
        """No external model needed — uses InsightFace keypoints from FaceService."""
        pass

    def analyze_gaze(self, frame: np.ndarray, face_results: list) -> dict:
        """
        Analyze eye gaze direction for all detected faces.

        Uses the 5 keypoints from InsightFace:
          kps[0] = left eye
          kps[1] = right eye
          kps[2] = nose tip
          kps[3] = mouth left
          kps[4] = mouth right

        Head pose is estimated from the geometric relationship
        between eyes, nose, and mouth corners.
        """
        if not self._config.EYE_TRACKING_ENABLED or not face_results:
            return {"alerts": [], "gaze_data": []}

        alerts = []
        gaze_data = []
        now = time.time()

        for idx, face in enumerate(face_results):
            kps = face.get("kps")
            if kps is None or len(kps) < 5:
                continue

            left_eye = np.array(kps[0])
            right_eye = np.array(kps[1])
            nose = np.array(kps[2])
            mouth_left = np.array(kps[3])
            mouth_right = np.array(kps[4])

            # --- Head pose estimation ---
            eye_center = (left_eye + right_eye) / 2
            mouth_center = (mouth_left + mouth_right) / 2
            eye_width = np.linalg.norm(right_eye - left_eye)

            if eye_width < 5:
                continue

            # Horizontal deviation: nose tip offset from eye center
            h_offset = (nose[0] - eye_center[0]) / eye_width

            # Vertical deviation: how far nose is below eyes relative to face height
            face_height = np.linalg.norm(mouth_center - eye_center)
            if face_height < 5:
                continue
            v_offset = (nose[1] - eye_center[1]) / face_height

            # Yaw angle estimate (left/right head turn)
            # When looking left, left_eye-nose distance < right_eye-nose distance
            left_dist = np.linalg.norm(nose - left_eye)
            right_dist = np.linalg.norm(nose - right_eye)
            yaw_ratio = (right_dist - left_dist) / eye_width

            # Classify gaze direction
            gaze_dir = self._classify_gaze(h_offset, v_offset, yaw_ratio)

            track_key = f"face_{idx}"
            self._gaze_history[track_key].append({
                "dir": gaze_dir,
                "h": float(h_offset),
                "v": float(v_offset),
                "yaw": float(yaw_ratio),
                "time": now,
            })

            # Trim history
            if len(self._gaze_history[track_key]) > self._max_history:
                self._gaze_history[track_key] = self._gaze_history[track_key][-self._max_history:]

            gaze_data.append({
                "faceIndex": idx,
                "direction": gaze_dir,
                "horizontal": float(h_offset),
                "vertical": float(v_offset),
                "yaw": float(yaw_ratio),
            })

            # Check for suspicious patterns
            alert = self._detect_suspicious(track_key, now)
            if alert:
                alerts.append(alert)

        return {"alerts": alerts, "gaze_data": gaze_data}

    @staticmethod
    def _classify_gaze(h_offset, v_offset, yaw_ratio):
        """
        Classify gaze from head pose ratios.

        Thresholds tuned for typical webcam/screen-share views:
          - center: looking at camera/screen
          - left/right: looking at another screen or away
          - down: looking at phone, paper, or keyboard
        """
        # Strong vertical = looking down
        if v_offset > 0.65:
            return "down"

        # Yaw-based left/right (more reliable than horizontal offset)
        if yaw_ratio < -0.15:
            return "left"
        if yaw_ratio > 0.15:
            return "right"

        # Fallback horizontal offset
        if h_offset < -0.15:
            return "left"
        if h_offset > 0.15:
            return "right"

        return "center"

    def _detect_suspicious(self, track_key, now):
        """
        Detect suspicious gaze patterns from recent history.
        Returns an alert dict or None.
        """
        history = self._gaze_history.get(track_key, [])
        if len(history) < 6:
            return None

        # Cooldown check
        last_alert = self._alert_cooldown.get(track_key, 0)
        if now - last_alert < self._COOLDOWN_SECONDS:
            return None

        recent = history[-20:]
        total = len(recent)
        threshold = self._config.EYE_SUSPICIOUS_THRESHOLD

        dirs = [g["dir"] for g in recent]
        left_count = dirs.count("left")
        right_count = dirs.count("right")
        down_count = dirs.count("down")

        # Check for sustained side-looking (reading from another screen)
        side_ratio = (left_count + right_count) / total
        if side_ratio > threshold:
            self._alert_cooldown[track_key] = now
            dominant = "left" if left_count > right_count else "right"
            return {
                "alertType": "READING_SCREEN",
                "participantId": track_key,
                "severity": "high" if side_ratio > 0.85 else "medium",
                "duration": total * 0.5,
                "gazeDirection": {
                    "left": round(left_count / total, 2),
                    "right": round(right_count / total, 2),
                    "dominant": dominant,
                },
            }

        # Check for looking down (phone/paper)
        down_ratio = down_count / total
        if down_ratio > threshold * 0.7:
            self._alert_cooldown[track_key] = now
            return {
                "alertType": "PHONE_LOOK",
                "participantId": track_key,
                "severity": "high" if down_ratio > 0.8 else "medium",
                "duration": total * 0.5,
                "gazeDirection": {"down": round(down_ratio, 2)},
            }

        # Check for frequent gaze shifts (looking back and forth)
        shifts = 0
        for i in range(1, len(dirs)):
            if dirs[i] != dirs[i - 1] and dirs[i] != "center" and dirs[i - 1] != "center":
                shifts += 1

        if shifts > total * 0.4 and total >= 10:
            self._alert_cooldown[track_key] = now
            return {
                "alertType": "FREQUENT_AWAY",
                "participantId": track_key,
                "severity": "medium",
                "duration": total * 0.5,
                "gazeDirection": {"shifts": shifts, "total": total},
            }

        return None

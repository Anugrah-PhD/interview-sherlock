"""
============================================
Screenshot Service
============================================
Saves evidence frame captures to the project
data/ directory for easy access.
============================================
"""

import os
import numpy as np
from PIL import Image
from pathlib import Path


class ScreenshotService:
    """Captures and saves evidence screenshots to project data/ folder."""

    def __init__(self, base_dir: str = None):
        if base_dir:
            self._base_dir = Path(base_dir)
        else:
            # Save in project data/ folder
            project_root = Path(__file__).parent.parent.parent
            self._base_dir = project_root / "data" / "screenshots"
        self._base_dir.mkdir(parents=True, exist_ok=True)
        print(f"[ScreenshotService] Saving to: {self._base_dir}")

    def save_frame(self, meeting_id: str, frame: np.ndarray, timestamp: float,
                   event_type: str, description: str = "") -> str:
        meeting_dir = self._base_dir / meeting_id
        meeting_dir.mkdir(parents=True, exist_ok=True)

        ts_str = f"{timestamp:.2f}".replace(".", "_")
        filename = f"{event_type}_{ts_str}.jpg"
        file_path = meeting_dir / filename

        try:
            img = Image.fromarray(frame)
            img.save(str(file_path), "JPEG", quality=85)
            return str(file_path)
        except Exception as e:
            print(f"[ScreenshotService] Failed to save: {e}")
            return ""

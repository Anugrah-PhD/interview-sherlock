"""
============================================
OCR Service (PaddleOCR)
============================================
Extracts participant display names from
meeting frame regions below detected faces.
============================================
"""

import numpy as np
import os
from config import get_config


class OCRService:
    def __init__(self):
        self._ocr = None
        self._config = get_config()
        self._failed = False

    def _load_model(self):
        if self._ocr is not None or self._failed:
            return
        try:
            # Suppress oneDNN warnings
            os.environ["FLAGS_use_mkldnn"] = "0"
            os.environ["MKLDNN_VERBOSE"] = "0"
            from paddleocr import PaddleOCR
            self._ocr = PaddleOCR(
                use_angle_cls=True,
                lang=self._config.OCR_LANGUAGE,
            )
            # Test with a tiny dummy image to catch runtime errors early
            dummy = np.zeros((20, 100, 3), dtype=np.uint8)
            try:
                self._ocr.ocr(dummy)
            except Exception:
                # If the test fails, OCR runtime is broken (oneDNN bug etc.)
                print("[OCRService] ⚠️  PaddleOCR runtime broken, disabling OCR")
                self._ocr = None
                self._failed = True
                return
            print("[OCRService] PaddleOCR loaded")
        except ImportError:
            print("[OCRService] PaddleOCR not installed. Install: pip install paddleocr paddlepaddle")
            self._failed = True
        except Exception as e:
            print(f"[OCRService] Failed to load: {e}")
            self._failed = True

    def extract_names(self, frame: np.ndarray, face_results: list) -> list:
        """
        For each detected face, crop the region below it (where display name typically appears)
        and run OCR to extract the participant's name.
        """
        self._load_model()

        if self._ocr is None or self._failed or not face_results:
            return []

        h, w = frame.shape[:2]
        results = []

        for face in face_results:
            bbox = face["bbox"]
            x1, y1, x2, y2 = bbox

            # Estimate name region: below the face bbox, extend downward
            name_y1 = min(y2, h - 1)
            name_y2 = min(y2 + 60, h)
            name_x1 = max(0, x1 - 20)
            name_x2 = min(w, x2 + 20)

            if name_y2 <= name_y1 or name_x2 <= name_x1:
                results.append({"face_bbox": bbox, "name": "", "confidence": 0})
                continue

            crop = frame[name_y1:name_y2, name_x1:name_x2]

            try:
                ocr_result = self._ocr.ocr(crop)
                texts = []
                for line in (ocr_result or []):
                    for item in (line or []):
                        if item and len(item) >= 2:
                            text, conf = item[1]
                            if conf > 0.5:
                                texts.append(text.strip())

                name = " ".join(texts) if texts else ""
                results.append({
                    "face_bbox": bbox,
                    "name": self._normalize_name(name),
                    "raw_name": name,
                    "confidence": float(ocr_result[0][0][1][1]) if ocr_result and ocr_result[0] else 0
                })
            except Exception as e:
                # Don't spam logs — disable OCR if it keeps failing
                self._failed = True
                print(f"[OCRService] Runtime error, disabling OCR: {e}")
                results.append({"face_bbox": bbox, "name": "", "confidence": 0})

        return results

    @staticmethod
    def _normalize_name(name: str) -> str:
        """Normalize extracted name text."""
        if not name:
            return ""
        name = name.strip()
        name = name.strip(".,;:!?()[]{}\"'")
        return name

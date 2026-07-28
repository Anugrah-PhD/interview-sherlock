"""
============================================
Face Detection Service (InsightFace)
============================================
Detects faces, extracts embeddings, and
estimates participant tile bounding boxes.
============================================
"""

import numpy as np
from config import get_config

class FaceService:
    def __init__(self):
        self._model = None
        self._config = get_config()

    def _load_model(self):
        """Lazy load InsightFace model."""
        if self._model is not None:
            return

        try:
            from insightface.app import FaceAnalysis
            self._model = FaceAnalysis(
                name=self._config.FACE_DETECTION_MODEL,
                providers=["CUDAExecutionProvider", "CPUExecutionProvider"]
            )
            self._model.prepare(ctx_id=0, det_size=(640, 640))
            print(f"[FaceService] Model loaded: {self._config.FACE_DETECTION_MODEL}")
        except ImportError:
            print("[FaceService] InsightFace not installed. Install with: pip install insightface onnxruntime-gpu")
            self._model = "unavailable"
        except Exception as e:
            print(f"[FaceService] Failed to load model: {e}")
            self._model = "unavailable"

    def detect_faces(self, frame: np.ndarray) -> list:
        """
        Detect faces in a frame.
        Returns list of detected faces with bounding boxes, embeddings, and landmarks.
        """
        self._load_model()

        if self._model == "unavailable":
            return []

        try:
            faces = self._model.get(frame)
            results = []
            for face in faces:
                bbox = face.bbox.astype(int).tolist()
                result = {
                    "bbox": bbox,
                    "confidence": float(face.det_score),
                    "embedding": face.embedding.tolist() if face.embedding is not None else None,
                    "landmarks": face.landmark_2d_106.tolist() if hasattr(face, "landmark_2d_106") and face.landmark_2d_106 is not None else None,
                    "kps": face.kps.tolist() if face.kps is not None else None,
                }
                results.append(result)

            return results
        except Exception as e:
            print(f"[FaceService] Detection error: {e}")
            return []

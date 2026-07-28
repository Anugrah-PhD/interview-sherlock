"""
============================================
SHERLOCK AI - Model Preloader
============================================
Downloads and caches all AI models at startup
so there's zero delay during live analysis.
Run this ONCE after pip install:
  python setup_models.py
============================================
"""

import sys
import os

def setup_insightface():
    """Download InsightFace buffalo_l model."""
    print("\n[1/4] 📦 Downloading InsightFace face detection model...")
    try:
        from insightface.app import FaceAnalysis
        app = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
        app.prepare(ctx_id=-1, det_size=(640, 640))
        print("  ✅ InsightFace buffalo_l ready")
    except ImportError:
        print("  ⚠️  InsightFace not installed. Skipping.")
    except Exception as e:
        print(f"  ❌ Error: {e}")

def setup_paddleocr():
    """Download PaddleOCR models."""
    print("\n[2/4] 📦 Downloading PaddleOCR model...")
    try:
        from paddleocr import PaddleOCR
        ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False, use_gpu=False)
        # Run a dummy inference to trigger full download
        import numpy as np
        dummy = np.zeros((100, 200, 3), dtype=np.uint8)
        ocr.ocr(dummy, cls=True)
        print("  ✅ PaddleOCR ready")
    except ImportError:
        print("  ⚠️  PaddleOCR not installed. Skipping.")
    except Exception as e:
        print(f"  ❌ Error: {e}")

def setup_whisper():
    """Download faster-whisper model."""
    print("\n[3/4] 📦 Downloading Whisper speech model (small)...")
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel("small", device="cpu", compute_type="int8")
        print("  ✅ Whisper small ready")
        del model
    except ImportError:
        print("  ⚠️  faster-whisper not installed. Skipping.")
    except Exception as e:
        print(f"  ❌ Error: {e}")

def setup_mediapipe():
    """Verify MediaPipe is installed (no download needed)."""
    print("\n[4/4] 📦 Checking MediaPipe FaceMesh...")
    try:
        import mediapipe as mp
        face_mesh = mp.solutions.face_mesh.FaceMesh(
            max_num_faces=1, refine_landmarks=True,
            min_detection_confidence=0.5, min_tracking_confidence=0.5,
        )
        face_mesh.close()
        print("  ✅ MediaPipe FaceMesh ready")
    except ImportError:
        print("  ⚠️  MediaPipe not installed. Skipping.")
    except Exception as e:
        print(f"  ❌ Error: {e}")

if __name__ == "__main__":
    print("=" * 50)
    print("  SHERLOCK AI - Model Setup")
    print("  This downloads all AI models (~500MB)")
    print("=" * 50)

    setup_insightface()
    setup_paddleocr()
    setup_whisper()
    setup_mediapipe()

    print("\n" + "=" * 50)
    print("  ✅ Setup complete! You can now run: npm run dev")
    print("=" * 50)

"""
============================================
Vision Router - Frame Processing Pipeline
============================================
Receives frames from Electron and runs:
  1. Face detection + embeddings
  2. OCR name extraction (throttled)
  3. Eye gaze analysis
  4. Participant tracking + scoring
  5. Evidence screenshot capture

Returns structured results for the renderer
and saves evidence to disk.
============================================
"""

import time
import base64
import numpy as np
from io import BytesIO
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from PIL import Image

from services.face_service import FaceService
from services.ocr_service import OCRService
from services.eye_service import EyeService
from services.tracking_service import TrackingService
from services.screenshot_service import ScreenshotService

router = APIRouter()

# ── Lazy-loaded service singletons ───────────────────────────────

_face_service: Optional[FaceService] = None
_ocr_service: Optional[OCRService] = None
_eye_service: Optional[EyeService] = None
_tracking_service: Optional[TrackingService] = None
_screenshot_service: Optional[ScreenshotService] = None

_frame_count = 0
_last_screenshot_time = 0
_SCREENSHOT_COOLDOWN = 2  # seconds between screenshots (shorter = more evidence)


def get_face_service() -> FaceService:
    global _face_service
    if _face_service is None:
        _face_service = FaceService()
    return _face_service


def get_ocr_service() -> OCRService:
    global _ocr_service
    if _ocr_service is None:
        _ocr_service = OCRService()
    return _ocr_service


def get_eye_service() -> EyeService:
    global _eye_service
    if _eye_service is None:
        _eye_service = EyeService()
    return _eye_service


def get_tracking_service() -> TrackingService:
    global _tracking_service
    if _tracking_service is None:
        _tracking_service = TrackingService()
    return _tracking_service


def get_screenshot_service() -> ScreenshotService:
    global _screenshot_service
    if _screenshot_service is None:
        _screenshot_service = ScreenshotService()
    return _screenshot_service


# ── Request Model ────────────────────────────────────────────────

class FrameRequest(BaseModel):
    meeting_id: str
    frame: str  # base64 data URL
    timestamp: float


# ── Helpers ──────────────────────────────────────────────────────

def decode_frame(data_url: str) -> np.ndarray:
    """Decode base64 data URL to numpy array (RGB)."""
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    image_data = base64.b64decode(data_url)
    image = Image.open(BytesIO(image_data)).convert("RGB")
    return np.array(image)


# ── Main Endpoint ────────────────────────────────────────────────

@router.post("/process-frame")
async def process_frame(request: FrameRequest):
    """
    Process a single video frame through the full pipeline.
    Returns participants, evidence, eye alerts, and screenshot paths.
    """
    global _frame_count, _last_screenshot_time
    _frame_count += 1

    try:
        frame = decode_frame(request.frame)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid frame data: {str(e)}")

    face_svc = get_face_service()
    ocr_svc = get_ocr_service()
    eye_svc = get_eye_service()
    tracking_svc = get_tracking_service()
    screenshot_svc = get_screenshot_service()

    # ── Step 1: Face detection ───────────────────────────────────
    face_results = face_svc.detect_faces(frame)

    # ── Step 2: OCR (every 5th frame to save CPU) ────────────────
    ocr_results = []
    if _frame_count % 5 == 0:
        ocr_results = ocr_svc.extract_names(frame, face_results)

    # ── Step 3: Eye tracking ─────────────────────────────────────
    eye_results = eye_svc.analyze_gaze(frame, face_results)

    # ── Step 4: Update participant tracks ─────────────────────────
    participants = tracking_svc.update_tracks(
        meeting_id=request.meeting_id,
        timestamp=request.timestamp,
        faces=face_results,
        names=ocr_results,
        eye_data=eye_results,
    )

    # ── Step 5: Generate evidence events + screenshots ───────────
    evidence = []
    screenshots = []
    now = time.time()
    can_screenshot = (now - _last_screenshot_time) > _SCREENSHOT_COOLDOWN

    # Face detection evidence
    for face in face_results:
        conf = face.get("confidence", 0)
        if conf > 0.8:
            evidence.append({
                "type": "FACE_DETECTED",
                "timestamp": request.timestamp,
                "description": f"Face detected with {conf:.0%} confidence",
                "value": str(round(conf, 3)),
                "source": "insightface",
                "scoreChange": 0.01,
                "participantId": None,
            })

    # OCR name evidence with screenshot
    for ocr in ocr_results:
        if ocr.get("name"):
            ev = {
                "type": "OCR_NAME",
                "timestamp": request.timestamp,
                "description": f'Display name detected: "{ocr["name"]}"',
                "value": ocr["name"],
                "source": "paddleocr",
                "scoreChange": 0.15,
                "participantId": None,
            }
            if can_screenshot:
                path = screenshot_svc.save_frame(
                    request.meeting_id, frame, request.timestamp,
                    "ocr_name", f'Name detected: {ocr["name"]}'
                )
                if path:
                    ev["screenshotPath"] = path
                    screenshots.append({
                        "timestamp": request.timestamp,
                        "type": "ocr_name",
                        "filePath": path,
                        "description": f'Name detected: {ocr["name"]}',
                    })
                    _last_screenshot_time = now
            evidence.append(ev)

    # ── Step 6: Eye alerts — ALWAYS save screenshot ──────────────
    eye_alerts = eye_results.get("alerts", [])
    for alert in eye_alerts:
        alert["timestamp"] = request.timestamp
        # Always save screenshot for eye alerts
        path = screenshot_svc.save_frame(
            request.meeting_id, frame, request.timestamp,
            "eye_alert", f'{alert.get("alertType", "GAZE")}: {alert.get("severity", "low")}'
        )
        if path:
            alert["screenshotPath"] = path
            screenshots.append({
                "timestamp": request.timestamp,
                "type": "eye_alert",
                "filePath": path,
                "description": f'{alert.get("alertType", "GAZE")} - severity: {alert.get("severity", "low")}',
            })
            _last_screenshot_time = now

    # ── Step 7: Periodic timeline screenshot (every 10 frames) ───
    if _frame_count % 10 == 0 and face_results:
        path = screenshot_svc.save_frame(
            request.meeting_id, frame, request.timestamp,
            "timeline", f"Timeline capture at frame {_frame_count}"
        )
        if path:
            screenshots.append({
                "timestamp": request.timestamp,
                "type": "timeline",
                "filePath": path,
                "description": f"Timeline capture at frame {_frame_count}",
            })

    # Limit evidence per frame
    evidence = evidence[:5]

    # ── Build response ───────────────────────────────────────────
    return {
        "participants": participants,
        "evidence": evidence,
        "eye_alerts": eye_alerts,
        "gaze_data": eye_results.get("gaze_data", []),
        "screenshots": screenshots,
        "frame_processed": True,
        "faces_detected": len(face_results),
        "frame_number": _frame_count,
    }

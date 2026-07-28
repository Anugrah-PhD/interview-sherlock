"""
============================================
SHERLOCK AI - Python FastAPI Backend
============================================
Pre-loads all AI models at startup so there's
zero delay during live meeting analysis.
============================================
"""

import os
import sys
import argparse
import asyncio
os.environ["PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK"] = "True"
import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_config
from routers import vision_router, speech_router, analysis_router, health_router, report_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Pre-load all AI models on startup."""
    print("[Startup] Pre-loading AI models...")

    # Load face detection model
    try:
        svc = vision_router.get_face_service()
        svc._load_model()
        print("[Startup] ✅ Face detection model loaded")
    except Exception as e:
        print(f"[Startup] ⚠️  Face detection: {e}")

    # Load OCR model
    try:
        svc = vision_router.get_ocr_service()
        svc._load_model()
        print("[Startup] ✅ OCR model loaded")
    except Exception as e:
        print(f"[Startup] ⚠️  OCR: {e}")

    # Load eye tracking model
    try:
        svc = vision_router.get_eye_service()
        svc._load_model()
        print("[Startup] ✅ Eye tracking model loaded")
    except Exception as e:
        print(f"[Startup] ⚠️  Eye tracking: {e}")

    # Load speech model
    try:
        svc = speech_router.get_speech_service()
        svc._load_model()
        print("[Startup] ✅ Speech model loaded")
    except Exception as e:
        print(f"[Startup] ⚠️  Speech: {e}")

    # Initialize tracking service
    vision_router.get_tracking_service()
    print("[Startup] ✅ All models ready!")

    yield  # App runs here

    print("[Shutdown] Cleaning up...")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title="Sherlock AI Backend",
        description="AI/ML processing backend for candidate identification",
        version="1.0.0",
        lifespan=lifespan,
    )

    # CORS for Electron renderer
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register routers
    app.include_router(health_router.router, tags=["Health"])
    app.include_router(vision_router.router, prefix="/api/v1", tags=["Vision"])
    app.include_router(speech_router.router, prefix="/api/v1", tags=["Speech"])
    app.include_router(analysis_router.router, prefix="/api/v1", tags=["Analysis"])
    app.include_router(report_router.router, prefix="/api/v1", tags=["Report"])

    return app

app = create_app()

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default=os.getenv("SHERLOCK_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.getenv("SHERLOCK_PORT", "8765")))
    args = parser.parse_args()

    print(f"[Sherlock Backend] Starting on {args.host}:{args.port}")
    uvicorn.run(app, host=args.host, port=args.port, log_level="info")

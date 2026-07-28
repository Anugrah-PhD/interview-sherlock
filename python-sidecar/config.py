"""
============================================
SHERLOCK AI - Python Configuration
============================================
Reads .env from the project root.
============================================
"""

import os
from pathlib import Path
from functools import lru_cache

def _load_env():
    """Load .env file from project root."""
    env_path = Path(__file__).parent.parent / ".env"
    if env_path.exists():
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                if "=" not in line:
                    continue
                key, _, value = line.partition("=")
                key = key.strip()
                value = value.strip().strip("\"'")
                os.environ.setdefault(key, value)

_load_env()

class Config:
    """Application configuration from environment."""

    # LLM
    LLM_PROVIDER: str = os.getenv("LLM_PROVIDER", "openrouter")
    OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    OPENROUTER_MODEL: str = os.getenv("OPENROUTER_MODEL", "anthropic/claude-sonnet-4")
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "llama3.1:8b")

    # Whisper
    WHISPER_MODEL_SIZE: str = os.getenv("WHISPER_MODEL_SIZE", "small")

    # Face Detection
    FACE_DETECTION_MODEL: str = os.getenv("FACE_DETECTION_MODEL", "buffalo_l")

    # OCR
    OCR_LANGUAGE: str = os.getenv("OCR_LANGUAGE", "en")

    # Eye Tracking
    EYE_TRACKING_ENABLED: bool = os.getenv("EYE_TRACKING_ENABLED", "true").lower() == "true"
    EYE_SUSPICIOUS_THRESHOLD: float = float(os.getenv("EYE_SUSPICIOUS_THRESHOLD", "0.7"))

    # Capture
    CAPTURE_FPS: int = int(os.getenv("CAPTURE_FPS", "3"))

@lru_cache()
def get_config() -> Config:
    return Config()

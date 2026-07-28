"""
============================================
Speech Router - Transcription & AI Plagiarism
============================================
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

from services.speech_service import SpeechService
from services.llm_service import LLMService

router = APIRouter()

_speech_service: Optional[SpeechService] = None
_llm_service: Optional[LLMService] = None


def get_speech_service() -> SpeechService:
    global _speech_service
    if _speech_service is None:
        _speech_service = SpeechService()
    return _speech_service


def get_llm_service() -> LLMService:
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service


class AudioRequest(BaseModel):
    meeting_id: str
    audio: str
    timestamp: float


class TranscribeFileRequest(BaseModel):
    meeting_id: str
    file_path: str


@router.post("/process-audio")
async def process_audio(request: AudioRequest):
    """Live audio chunk — returns empty (transcription happens post-meeting)."""
    return {"transcripts": [], "events": []}


@router.post("/transcribe-recording")
async def transcribe_recording(request: TranscribeFileRequest):
    """
    Transcribe a full meeting recording file after meeting ends.
    Runs Whisper in a subprocess to avoid PaddlePaddle crashes.
    Then checks AI plagiarism on the full text.
    """
    speech_svc = get_speech_service()
    llm_svc = get_llm_service()

    print(f"[SpeechRouter] Transcribing: {request.file_path}")

    # 1. Transcribe (runs in subprocess)
    result = speech_svc.transcribe_file_with_text(request.file_path)
    segments = result.get("segments", [])
    full_text = result.get("full_text", "")

    if not segments:
        print("[SpeechRouter] No speech found")
        return {"transcripts": [], "full_text": "", "ai_plagiarism": None}

    print(f"[SpeechRouter] {len(segments)} segments, {len(full_text)} chars")
    for s in segments[:5]:
        print(f"  -> [{s.get('startTime', 0):.1f}s] {s.get('text', '')[:80]}")

    # 2. AI plagiarism check
    ai_plagiarism = None
    try:
        ai_plagiarism = await llm_svc.check_ai_plagiarism(full_text)
        print(f"[SpeechRouter] AI plagiarism: {ai_plagiarism.get('verdict', 'N/A')}")
    except Exception as e:
        print(f"[SpeechRouter] Plagiarism check failed: {e}")

    return {
        "transcripts": segments,
        "full_text": full_text,
        "ai_plagiarism": ai_plagiarism,
    }

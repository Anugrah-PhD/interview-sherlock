"""
============================================
Report Router - Post-Meeting Report Generation
============================================
Called after a meeting ends to generate a
comprehensive forensic report using LLM analysis.
Includes meeting summary, cheating assessment,
and AI plagiarism detection on transcripts.
============================================
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

from services.llm_service import LLMService

router = APIRouter()

_llm_service: Optional[LLMService] = None


def get_llm_service() -> LLMService:
    global _llm_service
    if _llm_service is None:
        _llm_service = LLMService()
    return _llm_service


class ReportRequest(BaseModel):
    """All meeting data needed for report generation."""
    meeting_id: str
    meeting: dict
    participants: List[dict]
    evidence: List[dict]
    transcripts: List[dict]
    eye_alerts: List[dict]


@router.post("/generate-report")
async def generate_report(request: ReportRequest):
    """
    Generate a comprehensive post-meeting report.

    This endpoint:
    1. Sends all meeting data to the LLM for analysis
    2. Runs AI plagiarism detection on the transcript
    3. Returns a structured report with verdict and assessment

    Called by Electron main process after meeting:end.
    """
    llm = get_llm_service()

    # Build meeting data for the LLM
    meeting_data = {
        "meeting": request.meeting,
        "participants": request.participants,
        "evidence": request.evidence,
        "transcripts": request.transcripts,
        "eyeAlerts": request.eye_alerts,
    }

    # Step 1: Generate the full meeting report
    report = await llm.generate_report(meeting_data)

    # Step 2: AI plagiarism check on transcript text
    transcript_text = " ".join(
        t.get("text", "") for t in request.transcripts if t.get("text")
    )
    plagiarism = await llm.check_ai_plagiarism(transcript_text)

    # Step 3: Combine into final report
    return {
        "meetingId": request.meeting_id,
        "summary": report.get("summary", "No summary generated."),
        "candidateVerdict": report.get("candidateVerdict", "UNKNOWN"),
        "cheatingAssessment": report.get("cheatingAssessment", {}),
        "keyFindings": report.get("keyFindings", []),
        "recommendations": report.get("recommendations", []),
        "aiPlagiarismScore": plagiarism.get("score", 0),
        "aiPlagiarismDetails": plagiarism,
        "fullReport": report,
    }

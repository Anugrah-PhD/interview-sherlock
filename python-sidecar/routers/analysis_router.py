"""
============================================
Analysis Router - Evidence fusion, scoring
============================================
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

from services.scoring_service import ScoringService

router = APIRouter()

_scoring_service: Optional[ScoringService] = None

def get_scoring_service() -> ScoringService:
    global _scoring_service
    if _scoring_service is None:
        _scoring_service = ScoringService()
    return _scoring_service


class ScoringRequest(BaseModel):
    meeting_id: str
    participants: List[dict]
    evidence: List[dict]


@router.post("/compute-scores")
async def compute_scores(request: ScoringRequest):
    """Recompute candidate probabilities from accumulated evidence."""
    scoring_svc = get_scoring_service()
    results = scoring_svc.compute_probabilities(request.participants, request.evidence)
    return {"participants": results}


@router.post("/generate-explanation")
async def generate_explanation(request: ScoringRequest):
    """Generate human-readable explanation for candidate selection."""
    scoring_svc = get_scoring_service()
    explanation = scoring_svc.generate_explanation(request.participants, request.evidence)
    return {"explanation": explanation}

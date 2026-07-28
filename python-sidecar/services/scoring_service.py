"""
============================================
Scoring Service - Evidence Fusion & Candidate Scoring
============================================
"""

import math
from typing import List


# Evidence weights for candidate scoring
EVIDENCE_WEIGHTS = {
    "SELF_INTRODUCTION": 0.25,
    "NAME_MATCH": 0.15,
    "ANSWER_GIVEN": 0.05,
    "TECHNICAL_QUESTION": 0.08,
    "SCREEN_SHARE": 0.10,
    "CANDIDATE_NAME_MENTION": 0.07,
    "QUESTION_ASKED": -0.15,  # Asking questions = more likely interviewer
    "OBSERVER_STATEMENT": -0.10,
    "KNOWN_INTERVIEWER": -0.50,
}


class ScoringService:
    def compute_probabilities(self, participants: list, evidence: list) -> list:
        """Compute candidate probabilities using weighted evidence fusion."""
        if not participants:
            return []

        scores = {}
        for p in participants:
            pid = p.get("id", p.get("participant_id", ""))
            scores[pid] = 0.0

        # Accumulate evidence scores
        for e in evidence:
            pid = e.get("participantId", e.get("participant_id", ""))
            etype = e.get("type", e.get("eventType", ""))
            value = float(e.get("value", e.get("confidence", 0.5)))
            weight = EVIDENCE_WEIGHTS.get(etype, 0.05)

            if pid in scores:
                scores[pid] += weight * value

        # Softmax normalization to get probabilities
        probabilities = self._softmax(scores)

        # Update participants
        for p in participants:
            pid = p.get("id", p.get("participant_id", ""))
            cp = probabilities.get(pid, 0)
            p["candidate_probability"] = round(cp, 4)
            p["interviewer_probability"] = round(max(0, 1 - cp - 0.05), 4)
            p["observer_probability"] = round(max(0, 1 - cp - p["interviewer_probability"]), 4)

        return participants

    def generate_explanation(self, participants: list, evidence: list) -> dict:
        """Generate human-readable explanation for candidate selection."""
        if not participants:
            return {"candidate": None, "reasons": [], "warnings": []}

        best = max(participants, key=lambda p: p.get("candidate_probability", 0))
        pid = best.get("id", "")
        conf = best.get("candidate_probability", 0)

        reasons = []
        warnings = []

        participant_evidence = [e for e in evidence
                                if e.get("participantId", e.get("participant_id")) == pid]

        for e in participant_evidence:
            etype = e.get("type", e.get("eventType", ""))
            desc = e.get("description", etype)
            sc = e.get("score_change", e.get("scoreChange", 0))
            if sc > 0:
                reasons.append(f"✓ {desc}")
            elif sc < 0:
                warnings.append(f"⚠ {desc}")

        return {
            "candidate": pid,
            "confidence": conf,
            "reasons": reasons[:10],
            "warnings": warnings[:5],
        }

    @staticmethod
    def _softmax(scores: dict) -> dict:
        """Apply softmax to convert raw scores to probabilities."""
        if not scores:
            return {}
        values = list(scores.values())
        max_val = max(values) if values else 0
        exp_values = {k: math.exp(v - max_val) for k, v in scores.items()}
        total = sum(exp_values.values())
        if total == 0:
            return {k: 1.0 / len(scores) for k in scores}
        return {k: v / total for k, v in exp_values.items()}

"""
============================================
LLM Service (OpenRouter / Ollama)
============================================
Handles all LLM interactions:
  - Transcript event extraction
  - Post-meeting report generation
  - AI plagiarism detection
Uses the model configured in .env
============================================
"""

import json
import httpx
from config import get_config

# ── Prompt Templates ─────────────────────────────────────────────

EVENT_EXTRACTION_PROMPT = """You are an interview analysis AI. Extract structured events from the transcript.
Return a JSON array with objects containing: eventType, sourceParticipant, targetParticipant, confidence, details.
eventType options: SELF_INTRODUCTION, QUESTION_ASKED, ANSWER_GIVEN, TECHNICAL_QUESTION, CANDIDATE_NAME_MENTION, OBSERVER_STATEMENT
Only return valid JSON array, no explanation."""

REPORT_PROMPT = """You are a forensic interview analyst. Generate a comprehensive meeting report.

Analyze the provided meeting data and produce a JSON response with these exact fields:

{
  "summary": "2-3 paragraph summary of the meeting including: who was present, duration, key events, overall assessment",
  "candidateVerdict": "CLEAN | SUSPICIOUS | CHEATING_DETECTED — one word verdict with brief explanation",
  "cheatingAssessment": {
    "overallRisk": "LOW | MEDIUM | HIGH",
    "eyeTrackingIssues": "description of eye gaze anomalies if any",
    "suspiciousPatterns": ["list of suspicious behaviors detected"],
    "evidence": ["list of specific evidence items supporting the assessment"]
  },
  "keyFindings": ["bullet point findings about the candidate"],
  "recommendations": ["what the interviewer should do next"]
}

Only return valid JSON, no markdown or explanation."""

AI_PLAGIARISM_PROMPT = """You are an AI content detection expert. Analyze the following interview transcript and determine if the candidate's responses appear to be AI-generated or read from a screen vs. natural human speech.

Look for these AI indicators:
- Overly structured responses with bullet points or numbered lists in spoken form
- Unnaturally perfect grammar and vocabulary for spoken English
- Generic/templated answers that lack personal experience
- Responses that sound like they were read verbatim from a source
- Consistent tone without natural hesitations, filler words, or self-corrections
- Responses that are too comprehensive for the time given

Return a JSON response with:
{
  "score": 0.0 to 1.0 (0 = definitely human, 1 = definitely AI),
  "verdict": "HUMAN | LIKELY_HUMAN | UNCERTAIN | LIKELY_AI | AI_GENERATED",
  "reasons": ["specific reasons for the assessment"],
  "suspiciousSegments": ["quotes from the transcript that seem AI-generated"]
}

Only return valid JSON."""


class LLMService:
    """Handles all LLM API calls for analysis and report generation."""

    def __init__(self):
        self._config = get_config()
        self._client = httpx.AsyncClient(timeout=60.0)

    async def extract_events(self, transcript_text: str, meeting_id: str) -> list:
        """Extract structured conversation events from transcript text."""
        if not transcript_text.strip():
            return []
        prompt = f"Transcript:\n{transcript_text}\n\nExtract events:"
        try:
            return await self._call_llm(EVENT_EXTRACTION_PROMPT, prompt)
        except Exception as e:
            print(f"[LLMService] Event extraction error: {e}")
            return []

    async def generate_report(self, meeting_data: dict) -> dict:
        """
        Generate a comprehensive post-meeting report.

        Args:
            meeting_data: Dict containing meeting, participants, evidence,
                         transcripts, eyeAlerts.

        Returns:
            Report dict with summary, verdict, cheating assessment, etc.
        """
        # Build context for the LLM
        context_parts = []

        meeting = meeting_data.get("meeting", {})
        context_parts.append(f"Meeting ID: {meeting.get('id', 'N/A')}")
        context_parts.append(f"Candidate: {meeting.get('candidate_name_hint', 'Unknown')}")
        context_parts.append(f"Started: {meeting.get('started_at', 'N/A')}")
        context_parts.append(f"Ended: {meeting.get('ended_at', 'N/A')}")
        context_parts.append(f"Status: {meeting.get('status', 'N/A')}")

        # Participants
        participants = meeting_data.get("participants", [])
        context_parts.append(f"\nParticipants ({len(participants)}):")
        for p in participants:
            names = p.get("display_names", p.get("displayNames", []))
            if isinstance(names, str):
                try:
                    names = json.loads(names)
                except:
                    names = [names]
            prob = p.get("candidate_probability", p.get("candidateProbability", 0))
            context_parts.append(f"  - {p.get('id')}: names={names}, candidate_probability={prob:.2f}")

        # Evidence
        evidence = meeting_data.get("evidence", [])
        context_parts.append(f"\nEvidence ({len(evidence)} items):")
        for e in evidence[:20]:
            context_parts.append(f"  - [{e.get('type')}] {e.get('description', '')} (score_change: {e.get('score_change', 0)})")

        # Eye tracking alerts
        alerts = meeting_data.get("eyeAlerts", [])
        context_parts.append(f"\nEye Tracking Alerts ({len(alerts)}):")
        for a in alerts[:15]:
            context_parts.append(f"  - [{a.get('alert_type')}] participant={a.get('participant_id')}, severity={a.get('severity')}, duration={a.get('duration', 0):.1f}s")

        # Transcripts
        transcripts = meeting_data.get("transcripts", [])
        context_parts.append(f"\nTranscript ({len(transcripts)} segments):")
        for t in transcripts[:30]:
            context_parts.append(f"  [{t.get('start_time', 0):.1f}s] {t.get('text', '')}")

        context = "\n".join(context_parts)
        prompt = f"Meeting Data:\n{context}\n\nGenerate the full report:"

        try:
            result = await self._call_llm(REPORT_PROMPT, prompt)
            if isinstance(result, dict):
                return result
            elif isinstance(result, list) and result:
                return result[0] if isinstance(result[0], dict) else {}
            return {}
        except Exception as e:
            print(f"[LLMService] Report generation error: {e}")
            return {"summary": f"Report generation failed: {str(e)}", "candidateVerdict": "ERROR"}

    async def check_ai_plagiarism(self, transcript_text: str) -> dict:
        """
        Analyze transcript text for signs of AI-generated content.

        Returns:
            Dict with score (0-1), verdict, reasons, suspiciousSegments.
        """
        if not transcript_text.strip():
            return {
                "score": 0,
                "verdict": "NO_DATA",
                "reasons": ["No transcript available for analysis"],
                "suspiciousSegments": []
            }

        prompt = f"Interview Transcript:\n{transcript_text}\n\nAnalyze for AI content:"

        try:
            result = await self._call_llm(AI_PLAGIARISM_PROMPT, prompt)
            if isinstance(result, dict):
                return result
            return {
                "score": 0,
                "verdict": "PARSE_ERROR",
                "reasons": ["Could not parse LLM response"],
                "suspiciousSegments": []
            }
        except Exception as e:
            print(f"[LLMService] AI plagiarism check error: {e}")
            return {
                "score": 0,
                "verdict": "ERROR",
                "reasons": [str(e)],
                "suspiciousSegments": []
            }

    # ── Private LLM call methods ─────────────────────────────────

    async def _call_llm(self, system_prompt: str, user_prompt: str):
        """Route to the configured LLM provider."""
        if self._config.LLM_PROVIDER == "ollama":
            return await self._call_ollama(system_prompt, user_prompt)
        return await self._call_openrouter(system_prompt, user_prompt)

    async def _call_openrouter(self, system_prompt: str, user_prompt: str):
        """Call OpenRouter API with the configured model."""
        response = await self._client.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {self._config.OPENROUTER_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": self._config.OPENROUTER_MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": 0.1,
                "max_tokens": 2000,
            },
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        return self._parse_json(content)

    async def _call_ollama(self, system_prompt: str, user_prompt: str):
        """Call local Ollama instance."""
        response = await self._client.post(
            f"{self._config.OLLAMA_BASE_URL}/api/chat",
            json={
                "model": self._config.OLLAMA_MODEL,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "stream": False,
                "options": {"temperature": 0.1},
            },
        )
        response.raise_for_status()
        content = response.json().get("message", {}).get("content", "")
        return self._parse_json(content)

    @staticmethod
    def _parse_json(content: str):
        """Parse JSON from LLM response, handling markdown code blocks."""
        content = content.strip()
        # Remove markdown code fences
        if content.startswith("```"):
            lines = content.split("\n")
            # Remove first and last lines if they are fences
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].strip() == "```":
                lines = lines[:-1]
            content = "\n".join(lines).strip()

        try:
            parsed = json.loads(content)
            return parsed
        except json.JSONDecodeError:
            # Try to extract JSON from mixed content
            start = content.find("{")
            end = content.rfind("}") + 1
            if start >= 0 and end > start:
                try:
                    return json.loads(content[start:end])
                except json.JSONDecodeError:
                    pass
            # Try array
            start = content.find("[")
            end = content.rfind("]") + 1
            if start >= 0 and end > start:
                try:
                    return json.loads(content[start:end])
                except json.JSONDecodeError:
                    pass
            return []

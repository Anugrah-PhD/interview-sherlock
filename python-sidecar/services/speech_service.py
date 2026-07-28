"""
============================================
Speech Service
============================================
Transcribes audio by spawning a separate worker
process (to avoid PaddlePaddle signal handler
conflicts that crash the main server).
============================================
"""

import os
import json
import tempfile
import subprocess
from config import get_config


# Path to the worker script (same directory as this file)
_WORKER_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "transcribe_worker.py")
_VENV_PYTHON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "venv", "bin", "python")


class SpeechService:
    def __init__(self):
        self._config = get_config()

    def _load_model(self):
        """Preload just to verify faster-whisper is installed."""
        try:
            import faster_whisper
            print(f"[SpeechService] Whisper model loaded: {self._config.WHISPER_MODEL_SIZE}")
        except ImportError:
            print("[SpeechService] faster-whisper not installed")

    def transcribe_file(self, file_path: str) -> list:
        """
        Transcribe a recording file by spawning a separate Python process.
        This avoids PaddlePaddle's signal handlers crashing the main server.
        """
        if not os.path.exists(file_path):
            print(f"[SpeechService] File not found: {file_path}")
            return []

        file_size = os.path.getsize(file_path)
        print(f"[SpeechService] Transcribing: {file_path} ({file_size // 1024} KB)")

        # Create temp output file
        tmp_output = tempfile.NamedTemporaryFile(suffix=".json", delete=False)
        tmp_output.close()

        try:
            # Determine python executable
            python_exe = _VENV_PYTHON if os.path.exists(_VENV_PYTHON) else "python3"
            worker_script = os.path.abspath(_WORKER_SCRIPT)

            env = os.environ.copy()
            env["WHISPER_MODEL_SIZE"] = self._config.WHISPER_MODEL_SIZE

            print(f"[SpeechService] Running worker: {python_exe} {worker_script}")

            result = subprocess.run(
                [python_exe, worker_script, file_path, tmp_output.name],
                capture_output=True,
                timeout=300,  # 5 min timeout
                env=env,
            )

            # Print worker stdout
            if result.stdout:
                for line in result.stdout.decode().strip().split("\n"):
                    if line.strip():
                        print(f"[SpeechService] {line}")

            if result.stderr:
                stderr = result.stderr.decode().strip()
                # Only print real errors, not warnings
                for line in stderr.split("\n"):
                    if "error" in line.lower() or "fatal" in line.lower():
                        print(f"[SpeechService:ERR] {line}")

            # Read results
            if os.path.exists(tmp_output.name):
                with open(tmp_output.name, "r") as f:
                    data = json.load(f)

                if data.get("error"):
                    print(f"[SpeechService] Worker error: {data['error']}")
                    return []

                segments = data.get("segments", [])
                print(f"[SpeechService] Got {len(segments)} segments")
                return segments
            else:
                print("[SpeechService] No output file from worker")
                return []

        except subprocess.TimeoutExpired:
            print("[SpeechService] Worker timed out after 5 minutes")
            return []
        except Exception as e:
            print(f"[SpeechService] Error: {e}")
            return []
        finally:
            if os.path.exists(tmp_output.name):
                try:
                    os.unlink(tmp_output.name)
                except:
                    pass

    def transcribe_file_with_text(self, file_path: str) -> dict:
        """
        Transcribe a file and return both segments and full text.
        """
        segments = self.transcribe_file(file_path)
        full_text = " ".join(s["text"] for s in segments)
        return {
            "segments": segments,
            "full_text": full_text,
        }

    def transcribe(self, audio_base64: str, base_timestamp: float) -> list:
        """Live chunk transcription — best effort, likely fails for WebM fragments."""
        # Live chunks won't work reliably, just return empty
        # Full transcription happens after meeting ends via transcribe_file
        return []

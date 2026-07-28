#!/usr/bin/env python3
"""
Standalone transcription script.
Runs Whisper in a separate process to avoid PaddlePaddle signal handler conflicts.

Usage: python transcribe_worker.py <input_file> <output_json>
"""

import sys
import os
import json
import tempfile
import subprocess


def main():
    if len(sys.argv) < 3:
        print("Usage: transcribe_worker.py <input_file> <output_json>", file=sys.stderr)
        sys.exit(1)

    input_file = sys.argv[1]
    output_file = sys.argv[2]

    if not os.path.exists(input_file):
        json.dump({"error": f"File not found: {input_file}", "segments": []}, open(output_file, "w"))
        sys.exit(0)

    file_size = os.path.getsize(input_file)
    print(f"[TranscribeWorker] Input: {input_file} ({file_size // 1024} KB)")

    # Convert to WAV
    tmp_wav = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    tmp_wav.close()

    try:
        result = subprocess.run(
            ["ffmpeg", "-y", "-i", input_file,
             "-ar", "16000", "-ac", "1", "-f", "wav", tmp_wav.name],
            capture_output=True, timeout=120
        )

        if result.returncode != 0:
            err = result.stderr.decode()[-300:]
            json.dump({"error": f"ffmpeg failed: {err}", "segments": []}, open(output_file, "w"))
            sys.exit(0)

        wav_size = os.path.getsize(tmp_wav.name)
        print(f"[TranscribeWorker] WAV: {wav_size // 1024} KB")

        if wav_size < 5000:
            json.dump({"error": "WAV too small", "segments": []}, open(output_file, "w"))
            sys.exit(0)

        # Load Whisper
        from faster_whisper import WhisperModel

        model_size = os.environ.get("WHISPER_MODEL_SIZE", "small")
        print(f"[TranscribeWorker] Loading Whisper model: {model_size}")

        model = WhisperModel(model_size, device="cpu", compute_type="int8")

        print("[TranscribeWorker] Transcribing...")
        segments_iter, info = model.transcribe(
            tmp_wav.name,
            beam_size=5,
            vad_filter=True,
            vad_parameters=dict(
                min_silence_duration_ms=500,
                speech_pad_ms=200,
            )
        )

        segments = []
        for seg in segments_iter:
            text = seg.text.strip()
            if text:
                segments.append({
                    "startTime": seg.start,
                    "endTime": seg.end,
                    "text": text,
                    "confidence": seg.avg_logprob,
                    "participantId": None,
                })

        full_text = " ".join(s["text"] for s in segments)
        print(f"[TranscribeWorker] Done: {len(segments)} segments, {info.language}, {info.duration:.1f}s")

        json.dump({
            "segments": segments,
            "full_text": full_text,
            "language": info.language,
            "duration": info.duration,
        }, open(output_file, "w"))

    except Exception as e:
        print(f"[TranscribeWorker] Error: {e}")
        json.dump({"error": str(e), "segments": []}, open(output_file, "w"))
    finally:
        if os.path.exists(tmp_wav.name):
            os.unlink(tmp_wav.name)


if __name__ == "__main__":
    main()

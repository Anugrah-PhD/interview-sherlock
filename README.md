# Sherlock AI

**Real-time forensic interview analysis platform for candidate identification, behavioral monitoring, and integrity verification.**

Sherlock AI is a desktop application that captures and analyzes video conference interviews in real time. It performs face detection, eye-gaze tracking, speech transcription, and AI-generated plagiarism detection to produce comprehensive forensic reports on interview sessions.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Technology Stack](#technology-stack)
- [Responsibility Matrix](#responsibility-matrix)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Project Structure](#project-structure)
- [Dual Backend Architecture](#dual-backend-architecture)
- [Database Schema](#database-schema)
- [API Reference](#api-reference)
- [Data Storage](#data-storage)
- [Electron Template](#electron-template)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Architecture Overview

Sherlock AI operates as a dual-backend desktop application. The Electron frontend handles screen capture, audio recording, and UI rendering, while a Python FastAPI sidecar process handles all computationally intensive AI workloads including face detection, eye tracking, speech-to-text, and LLM-based analysis.

```
+-----------------------------------------------------------+
|                    Electron Application                    |
|                                                           |
|  +------------------+    +-----------------------------+  |
|  |   Main Process   |    |     Renderer Process        |  |
|  |   (Node.js)      |    |     (React + Vite)          |  |
|  |                  |    |                             |  |
|  |  - IPC Handlers  |    |  - Dashboard UI             |  |
|  |  - SQLite DB     |    |  - Meeting Setup            |  |
|  |  - Config Mgr    |    |  - History View             |  |
|  |  - File I/O      |    |  - Settings Panel           |  |
|  |  - Protocol Reg  |    |  - Zustand State Store      |  |
|  +--------+---------+    +--------+--------------------+  |
|           |                       |                       |
|           |    IPC Channels       |  desktopCapturer      |
|           +-----------+-----------+  getUserMedia          |
|                       |                                   |
+-----------------------------------------------------------+
                        | HTTP (localhost:8765)
                        v
+-----------------------------------------------------------+
|                 Python FastAPI Sidecar                     |
|                                                           |
|  +-------------+  +-------------+  +------------------+  |
|  | Face Service|  | Eye Service |  | Speech Service   |  |
|  | InsightFace |  | Head Pose   |  | faster-whisper   |  |
|  | ArcFace 512 |  | Gaze Est.   |  | (subprocess)     |  |
|  +-------------+  +-------------+  +------------------+  |
|  +-------------+  +-------------+  +------------------+  |
|  | OCR Service |  | LLM Service |  | Tracking Service |  |
|  | PaddleOCR   |  | OpenRouter  |  | Embedding Match  |  |
|  +-------------+  +-------------+  +------------------+  |
|  +-------------+  +--------------------------------------+|
|  | Screenshot  |  | Scoring / Report Generation          ||
|  | Service     |  | Evidence Fusion                      ||
|  +-------------+  +--------------------------------------+|
+-----------------------------------------------------------+
```

---

## Technology Stack

### Electron Application (Frontend + Orchestration)

| Component | Technology | Version |
|-----------|-----------|---------|
| Runtime | Electron | 39.x |
| Build System | electron-vite | 5.x |
| UI Framework | React | 19.x |
| State Management | Zustand | 5.x |
| Database | better-sqlite3 | 12.x |
| Routing | react-router-dom | 7.x |
| Charts | Recharts | 3.x |
| Configuration | dotenv | 17.x |

### Python Sidecar (AI Processing)

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Web Framework | FastAPI + Uvicorn | REST API server |
| Face Detection | InsightFace (buffalo_l) | 512-dim ArcFace embeddings |
| OCR | PaddleOCR | Display name extraction |
| Speech-to-Text | faster-whisper (small) | Audio transcription via subprocess |
| Eye Tracking | InsightFace 5-point KPS | Head pose and gaze estimation |
| LLM Integration | OpenRouter / Ollama | Report generation, AI plagiarism detection |
| Image Processing | OpenCV, Pillow, NumPy | Frame decoding, screenshot capture |
| HTTP Client | httpx | Async LLM API calls |

---

## Responsibility Matrix

The following table defines which backend handles each concern. This separation exists because Electron provides native access to screen capture and UI rendering, while Python provides superior AI model support with established libraries for face detection, OCR, and speech recognition.

| Concern | Electron (Node.js) | Python (FastAPI) | Primary Handler |
|---------|:------------------:|:----------------:|:---------------:|
| Screen/Audio Capture | Yes (desktopCapturer) | No | Electron |
| UI Dashboard | Yes (React + Vite) | No | Electron |
| Database (SQLite) | Yes (better-sqlite3) | No | Electron |
| Configuration Management | Yes (dotenv + IPC) | Yes (pydantic) | Both |
| Face Detection | No | Yes (InsightFace) | Python |
| Face Embeddings (512-dim) | No | Yes (ArcFace) | Python |
| Participant Tracking | No | Yes (cosine similarity + bbox) | Python |
| OCR Name Detection | No | Yes (PaddleOCR) | Python |
| Speech-to-Text | No | Yes (faster-whisper, subprocess) | Python |
| Eye Gaze Analysis | No | Yes (head pose from keypoints) | Python |
| Evidence Screenshot Capture | No | Yes (Pillow) | Python |
| LLM Report Generation | No | Yes (OpenRouter/Ollama) | Python |
| AI Plagiarism Detection | No | Yes (LLM analysis) | Python |
| Recording (WebM) | Yes (MediaRecorder API) | No | Electron |
| File Serving (Protocol) | Yes (sherlock-file://) | No | Electron |

---

## Prerequisites

Before installing Sherlock AI, ensure the following software is available on your system:

| Requirement | Version | Purpose |
|-------------|---------|---------|
| Node.js | 18.x or higher | Electron application runtime |
| npm | 9.x or higher | Package management |
| Python | 3.10 - 3.12 | AI model execution |
| pip | Latest | Python package management |
| ffmpeg | 6.x or higher | Audio format conversion (WebM to WAV) |
| Git | Any | Version control |

**Operating System Support:** Linux (primary), macOS, Windows.

Verify prerequisites:

```bash
node --version      # v18.x+
python3 --version   # 3.10 - 3.12
ffmpeg -version     # 6.x+
```

---

## Installation

### 1. Clone the Repository



### 2. Install Node.js Dependencies

```bash
npm install
```

This command installs all Electron and React dependencies. The `postinstall` script automatically rebuilds `better-sqlite3` for the Electron runtime.

### 3. Set Up the Python Backend

```bash
cd python-sidecar
python3 -m venv venv
source venv/bin/activate        # Linux/macOS
# venv\Scripts\activate          # Windows

pip install -r requirements.txt
cd ..
```

**Note:** The first run will download AI models automatically:
- InsightFace `buffalo_l` (~300 MB) for face detection
- Whisper `small` (~460 MB) for speech recognition
- PaddleOCR models (~100 MB) for text extraction

### 4. Configure Environment Variables

```bash
cp .env.example .env
```

Open `.env` and paste your OpenRouter API key:

```
OPENROUTER_API_KEY=sk-or-v1-your-key-here
```

That is the only required configuration change. All other defaults work out of the box.

### 5. Start the Application

```bash
npm run dev
```

This single command:
1. Builds the Electron main process and preload scripts
2. Starts the Vite development server for the renderer
3. Launches the Electron window
4. Automatically spawns the Python FastAPI sidecar on `127.0.0.1:8765`
5. Waits for all AI models to finish loading before marking the backend as ready

---

## Configuration

All configuration is managed through the `.env` file in the project root. Settings can also be overridden from the in-app Settings panel at runtime.

### Environment Variables Reference

```ini
# ============================================
# LLM Provider
# ============================================
# Determines which LLM backend is used for report generation
# and AI plagiarism detection.
#
# Options: openrouter | ollama
LLM_PROVIDER=openrouter

# ============================================
# OpenRouter Configuration
# ============================================
# Obtain an API key from https://openrouter.ai/keys
# This is the ONLY required configuration for basic operation.
OPENROUTER_API_KEY=sk-or-v1-your-key-here

# The model used for report generation and AI plagiarism analysis.
# Recommended: openai/gpt-4o-mini (cost-effective, fast)
# Alternative: anthropic/claude-3.5-sonnet (higher quality)
OPENROUTER_MODEL=openai/gpt-4o-mini

# ============================================
# Ollama Configuration (Local LLM)
# ============================================
# If LLM_PROVIDER=ollama, these settings are used instead of OpenRouter.
# Requires Ollama running locally: https://ollama.ai
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.1:8b

# ============================================
# Speech Recognition
# ============================================
# Whisper model size. Larger models are more accurate but slower.
# Options: tiny | base | small | medium | large
# Recommended: small (good accuracy-to-speed ratio on CPU)
WHISPER_MODEL_SIZE=small

# ============================================
# Face Detection
# ============================================
# InsightFace model pack. buffalo_l provides 512-dim ArcFace embeddings.
# Options: buffalo_l | buffalo_s | antelopev2
FACE_DETECTION_MODEL=buffalo_l

# ============================================
# OCR
# ============================================
# Language for PaddleOCR display name extraction.
OCR_LANGUAGE=en

# ============================================
# Capture Settings
# ============================================
# Frames per second sent to the Python backend for analysis.
CAPTURE_FPS=3

# Higher FPS used for critical capture moments.
FAST_CAPTURE_FPS=15

# ============================================
# Candidate Engine Thresholds
# ============================================
# Probability thresholds for candidate identification confidence levels.
CONFIDENCE_THRESHOLD_PROBABLE=0.50
CONFIDENCE_THRESHOLD_HIGH=0.75
CONFIDENCE_THRESHOLD_VERIFIED=0.90

# ============================================
# Eye Tracking
# ============================================
# Enable or disable eye gaze analysis.
EYE_TRACKING_ENABLED=true

# Ratio threshold above which gaze direction is flagged as suspicious.
EYE_SUSPICIOUS_THRESHOLD=0.7

# ============================================
# Python Backend
# ============================================
# Host and port for the FastAPI sidecar server.
PYTHON_BACKEND_HOST=127.0.0.1
PYTHON_BACKEND_PORT=8765
```

---

## Usage

### Starting a Meeting

1. Launch the application with `npm run dev`.
2. Wait for the status bar to show "AI Backend Online".
3. Click "New Meeting" in the sidebar.
4. Select the screen or window to monitor from the source picker.
5. Optionally enter the candidate name and interviewer names.
6. Click "Start Interview".

### During a Meeting

The live dashboard displays:
- **Participant list** with candidate probability scores updated in real time.
- **Evidence timeline** showing face detections, OCR name matches, and eye tracking alerts.
- **Eye gaze alerts** when suspicious looking patterns are detected (reading from another screen, looking at phone/paper, frequent gaze shifts).
- **Pause/Resume** controls to temporarily halt capture.

Audio is recorded continuously as a WebM file via the MediaRecorder API.

### After a Meeting

When the meeting is ended:
1. The recording file is saved to `data/recordings/{meeting-id}.webm`.
2. The full recording is transcribed using faster-whisper (runs as an isolated subprocess).
3. The complete transcript text is analyzed for AI-generated content via the configured LLM.
4. A comprehensive forensic report is generated covering all evidence, participant behavior, and transcript analysis.
5. All data is accessible from the "Meeting History" page.

### Reviewing History

The Meeting History page provides six tabs for each recorded session:
- **Report** -- LLM-generated forensic summary with verdict, cheating assessment, and AI plagiarism score.
- **Replay** -- Full video playback of the recorded session.
- **Timeline** -- Chronological event log merging evidence, alerts, and screenshots.
- **Participants** -- Detected participants with identification probability scores.
- **Transcripts** -- Complete speech-to-text output with AI plagiarism analysis.
- **Cheating Evidence** -- Eye tracking alerts and evidence screenshots with severity ratings.

---

## Project Structure

```
SherlockAI/
|
|-- src/                            # Electron application source
|   |-- main/                       # Main process (Node.js)
|   |   |-- index.js                # Application entry point, window creation, protocol registration
|   |   |-- config/
|   |   |   |-- configManager.js    # Environment variable loading, settings persistence
|   |   |-- database/
|   |   |   |-- db.js               # SQLite initialization, schema creation, migrations
|   |   |   |-- repositories/
|   |   |       |-- meetingRepo.js  # Data access layer for all database operations
|   |   |-- ipc/
|   |   |   |-- index.js            # IPC handler registration entry point
|   |   |   |-- meetingHandlers.js  # Meeting CRUD, frame/audio processing, report generation
|   |   |   |-- captureHandlers.js  # Screen source enumeration for desktopCapturer
|   |   |   |-- settingsHandlers.js # Settings read/write IPC handlers
|   |   |-- services/
|   |       |-- pythonBackend.js    # Python sidecar process lifecycle management
|   |
|   |-- preload/
|   |   |-- index.js                # Context bridge exposing IPC channels to renderer
|   |
|   |-- renderer/
|       |-- index.html              # HTML entry point
|       |-- src/
|           |-- main.jsx            # React application mount
|           |-- App.jsx             # Root component with page routing and sidebar
|           |-- assets/
|           |   |-- index.css       # Global styles, design system tokens, component styles
|           |-- components/
|           |   |-- layout/
|           |   |   |-- Sidebar.jsx         # Navigation sidebar with status indicators
|           |   |-- meeting/
|           |   |   |-- MeetingSetup.jsx    # Screen source picker and meeting creation form
|           |   |-- dashboard/
|           |   |   |-- Dashboard.jsx       # Live meeting control panel
|           |   |   |-- CandidateCard.jsx   # Candidate probability display card
|           |   |   |-- ParticipantList.jsx # Real-time participant roster
|           |   |   |-- EvidenceTimeline.jsx # Scrolling evidence event feed
|           |   |   |-- EyeAlerts.jsx       # Eye tracking alert display
|           |   |   |-- ExplanationPanel.jsx # Evidence explanation and scoring breakdown
|           |   |-- history/
|           |   |   |-- MeetingHistory.jsx  # Post-meeting review with six analysis tabs
|           |   |-- settings/
|           |       |-- SettingsPage.jsx    # Configuration editor for .env overrides
|           |-- services/
|           |   |-- captureService.js       # Screen + system audio capture, MediaRecorder, frame extraction
|           |   |-- audioService.js         # Audio-specific capture utilities
|           |-- stores/
|               |-- meetingStore.js         # Zustand global state for meeting lifecycle
|
|-- python-sidecar/                 # Python FastAPI backend
|   |-- app.py                      # FastAPI application entry, router registration, model preloading
|   |-- config.py                   # Pydantic settings model, environment variable parsing
|   |-- requirements.txt            # Python package dependencies
|   |-- setup_models.py             # One-time model download script
|   |-- transcribe_worker.py        # Standalone Whisper transcription subprocess
|   |-- routers/
|   |   |-- __init__.py
|   |   |-- health_router.py        # Health check endpoint (/health)
|   |   |-- vision_router.py        # Frame processing pipeline (/api/v1/process-frame)
|   |   |-- speech_router.py        # Audio transcription (/api/v1/process-audio, /api/v1/transcribe-recording)
|   |   |-- report_router.py        # Report generation (/api/v1/generate-report)
|   |   |-- analysis_router.py      # On-demand analysis endpoints
|   |-- services/
|   |   |-- __init__.py
|   |   |-- face_service.py         # InsightFace model loading and face detection
|   |   |-- eye_service.py          # Head pose estimation, gaze direction classification, suspicious pattern detection
|   |   |-- ocr_service.py          # PaddleOCR display name extraction from video frames
|   |   |-- speech_service.py       # Subprocess-based Whisper transcription management
|   |   |-- tracking_service.py     # Persistent participant identity tracking via face embeddings
|   |   |-- screenshot_service.py   # Evidence screenshot capture and storage
|   |   |-- scoring_service.py      # Candidate probability computation
|   |   |-- llm_service.py          # OpenRouter/Ollama API client for LLM operations
|   |-- models/                     # Downloaded AI model storage
|
|-- data/                           # Runtime data (git-ignored)
|   |-- recordings/                 # Meeting WebM recordings ({meeting-id}.webm)
|   |-- screenshots/                # Evidence screenshots ({meeting-id}/*.jpg)
|
|-- build/                          # Application icons and build assets
|-- resources/                      # Electron builder resources
|-- out/                            # Compiled output (generated by electron-vite build)
|-- .env                            # Environment configuration (not committed)
|-- .env.example                    # Configuration template
|-- package.json                    # Node.js dependencies and scripts
|-- electron-builder.yml            # Electron builder packaging configuration
|-- electron.vite.config.mjs        # Vite configuration for Electron
|-- LICENSE                         # MIT License
```

---

## Dual Backend Architecture

### Backend 1: Electron Main Process (Node.js)

The Electron main process serves as the orchestration layer. It manages the application lifecycle, handles IPC communication between the renderer and the system, maintains the SQLite database, and controls the Python sidecar process.

**Key Responsibilities:**

- **Window Management:** Creates and configures the BrowserWindow with appropriate security settings (`webSecurity: false` for local file protocol access).
- **Protocol Registration:** Registers the `sherlock-file://` custom protocol as a privileged scheme, enabling the renderer to stream local files (screenshots, recordings) directly without base64 encoding overhead.
- **Database Operations:** All database reads and writes occur in the main process via `better-sqlite3`. The renderer communicates through IPC channels exclusively.
- **Python Sidecar Lifecycle:** Spawns the Python FastAPI server as a child process during startup, monitors its health via periodic `/health` requests, and terminates it on application exit.
- **Post-Meeting Pipeline:** After a meeting ends, the main process orchestrates the transcription-report pipeline: saves the recording, calls the Python `/transcribe-recording` endpoint, stores transcript segments in the database, and triggers report generation.

**IPC Channel Map:**

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `meeting:create` | Renderer -> Main | Create a new meeting record |
| `meeting:end` | Renderer -> Main | End meeting, trigger transcription + report |
| `meeting:processFrame` | Renderer -> Main | Forward captured frame to Python for analysis |
| `meeting:processAudio` | Renderer -> Main | Forward audio chunk to Python (best-effort) |
| `meeting:saveRecording` | Renderer -> Main | Save WebM recording blob to disk |
| `meeting:getAllMeetings` | Renderer -> Main | Query all meeting records |
| `meeting:getMeetingDetails` | Renderer -> Main | Query full meeting data with evidence, transcripts, alerts |
| `meeting:getRecordingPath` | Renderer -> Main | Retrieve recording file path from metadata |
| `meeting:readFile` | Renderer -> Main | Read local file as base64 data URL |
| `meeting:update` | Main -> Renderer | Push real-time analysis results to dashboard |
| `meeting:reportStatus` | Main -> Renderer | Notify renderer of report generation progress |
| `capture:getSources` | Renderer -> Main | Enumerate available screen/window sources |

### Backend 2: Python FastAPI Sidecar

The Python backend handles all AI model inference. It runs as an independent HTTP server on `127.0.0.1:8765` and is spawned automatically by the Electron main process.

**Key Responsibilities:**

- **Frame Processing Pipeline:** Each captured frame passes through face detection, OCR, eye tracking, participant tracking, and evidence generation in sequence.
- **Speech Transcription:** Runs faster-whisper in a separate subprocess to avoid conflicts with PaddlePaddle signal handlers. Converts WebM recordings to WAV using ffmpeg, then transcribes with Whisper.
- **Participant Tracking:** Maintains persistent participant identities across frames using 512-dimensional face embeddings with cosine similarity matching, bounding box proximity fallback, and display name correlation.
- **Eye Gaze Analysis:** Estimates head pose from InsightFace 5-point keypoints (left eye, right eye, nose, mouth corners) and detects suspicious patterns such as sustained side-looking, looking down, and frequent gaze shifts.
- **Report Generation:** Aggregates all meeting data (participants, evidence, transcripts, eye alerts) and sends it to the configured LLM for comprehensive forensic analysis.
- **AI Plagiarism Detection:** Analyzes the full meeting transcript through the LLM to detect patterns indicative of AI-generated responses.

**Startup Sequence:**

```
1. Electron spawns: python app.py --host 127.0.0.1 --port 8765
2. FastAPI initializes and begins model preloading:
   a. InsightFace buffalo_l (face detection + embeddings)
   b. PaddleOCR (text extraction)
   c. Eye tracking service (no external model, uses InsightFace keypoints)
   d. faster-whisper small (speech recognition)
3. Health endpoint returns 200 OK
4. Electron marks backend as ready
5. UI status bar shows "AI Backend Online"
```

---

## Database Schema

The application uses SQLite via `better-sqlite3` with WAL mode enabled for concurrent read performance. The database is stored at `~/.config/sherlock-ai/data/sherlock.db`.

### Tables

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `meetings` | Session records | `id`, `started_at`, `ended_at`, `candidate_name_hint`, `status`, `metadata` (JSON, includes `recordingPath`) |
| `participants` | Tracked identities per meeting | `id`, `meeting_id`, `display_names` (JSON array), `candidate_probability`, `total_speaking_time` |
| `evidence` | Forensic evidence log | `meeting_id`, `timestamp`, `type` (FACE_DETECTED, OCR_NAME, etc.), `source`, `score_change` |
| `transcripts` | Speech-to-text segments | `meeting_id`, `start_time`, `end_time`, `text`, `confidence` |
| `eye_tracking_alerts` | Suspicious gaze events | `meeting_id`, `alert_type` (READING_SCREEN, PHONE_LOOK, FREQUENT_AWAY), `severity`, `screenshot_path` |
| `evidence_screenshots` | Captured frame images | `meeting_id`, `type` (timeline, eye_alert, ocr_name), `file_path` |
| `meeting_reports` | LLM-generated reports | `meeting_id`, `summary`, `ai_plagiarism_score`, `candidate_verdict`, `status` |
| `conversation_events` | Structured transcript events | `meeting_id`, `event_type`, `source_participant`, `target_participant` |
| `settings` | UI configuration overrides | `key`, `value` |

---

## API Reference

The Python sidecar exposes the following REST endpoints on `http://127.0.0.1:8765`:

### Health Check

```
GET /health
Response: { "status": "ok", "models_loaded": true }
```

### Frame Processing

```
POST /api/v1/process-frame
Body: { "meeting_id": "uuid", "frame": "data:image/jpeg;base64,...", "timestamp": 1234567890.0 }
Response: {
  "participants": [...],
  "evidence": [...],
  "eye_alerts": [...],
  "gaze_data": [...],
  "screenshots": [...],
  "faces_detected": 2,
  "frame_number": 42
}
```

### Audio Processing (Live Chunks)

```
POST /api/v1/process-audio
Body: { "meeting_id": "uuid", "audio": "base64...", "timestamp": 1234567890.0 }
Response: { "transcripts": [], "events": [] }
```

Note: Live audio chunk transcription is best-effort. Reliable transcription occurs post-meeting via the recording file endpoint.

### Recording Transcription (Post-Meeting)

```
POST /api/v1/transcribe-recording
Body: { "meeting_id": "uuid", "file_path": "/absolute/path/to/recording.webm" }
Response: {
  "transcripts": [ { "startTime": 0.0, "endTime": 5.2, "text": "...", "confidence": -0.3 } ],
  "full_text": "concatenated transcript...",
  "ai_plagiarism": { "score": 0.15, "verdict": "HUMAN", "reasons": [...] }
}
```

### Report Generation

```
POST /api/v1/generate-report
Body: { "meeting_id": "uuid", "meeting": {...}, "participants": [...], "evidence": [...], "transcripts": [...], "eye_alerts": [...] }
Response: {
  "summary": "...",
  "candidateVerdict": "CLEAN",
  "cheatingAssessment": { "overallRisk": "LOW", ... },
  "keyFindings": [...],
  "recommendations": [...]
}
```

---

## Data Storage

All runtime data is stored in the project's `data/` directory:

```
data/
  recordings/
    {meeting-id}.webm          # Full meeting video+audio recording
  screenshots/
    {meeting-id}/
      timeline_1234567890.jpg   # Periodic timeline captures
      eye_alert_1234567891.jpg  # Eye tracking alert evidence
      ocr_name_1234567892.jpg   # OCR detection evidence
```

The SQLite database is stored at `~/.config/sherlock-ai/data/sherlock.db`. To reset the application state, delete this file. It will be recreated on next launch.

---

## Electron Template

This project was scaffolded using the electron-vite React template. To create a new Electron application with the same foundation:

```bash
npm create @quick-start/electron@latest ./ -- --template react --skip-install
```

This generates a project structure with:
- Electron main process with electron-vite build configuration
- React renderer with Vite hot module replacement
- Preload scripts with context bridge isolation
- ESLint and Prettier configuration

---

## Troubleshooting

### Python backend fails to start

Ensure the virtual environment is activated and all dependencies are installed:

```bash
cd python-sidecar
source venv/bin/activate
pip install -r requirements.txt
```

### "AI Backend Offline" status

The Python sidecar is still loading models. InsightFace and Whisper models are large and may take 30-60 seconds on first launch. Subsequent launches use cached models.

### No transcripts generated

Verify that `ffmpeg` is installed and accessible:

```bash
ffmpeg -version
```

Transcription runs as a separate subprocess after the meeting ends. Check terminal output for `[TranscribeWorker]` logs.

### PaddleOCR warnings

PaddleOCR may display warnings about ccache or model downloads. These are informational and do not affect core functionality. If PaddleOCR fails to load, OCR-based name detection is disabled gracefully.

### Database errors after updates

If the schema has changed between versions, delete the database file to force recreation:

```bash
rm ~/.config/sherlock-ai/data/sherlock.db
```

### CUDA/GPU not available

The application defaults to CPU execution providers. GPU acceleration requires:
- NVIDIA GPU with CUDA support
- `onnxruntime-gpu` instead of `onnxruntime` in requirements.txt
- CUDA toolkit and cuDNN installed

---


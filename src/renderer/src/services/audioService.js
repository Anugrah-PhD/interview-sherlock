/**
 * ============================================
 * SHERLOCK AI - Audio Capture Service
 * ============================================
 * Captures microphone audio using MediaRecorder,
 * sends chunks to the Python backend for
 * Whisper transcription every N seconds.
 *
 * NOTE: System/desktop audio cannot be captured
 * separately in Electron. We capture the user's
 * microphone which picks up meeting audio.
 * ============================================
 */

let micStream = null
let recorder = null
let sendInterval = null
let _meetingId = null
let _onUpdate = null
let _chunks = []

const CHUNK_DURATION_MS = 6000 // Send audio every 6 seconds

/**
 * Start capturing microphone audio.
 * @param {string} _sourceId - Unused (kept for API compat)
 * @param {string} meetingId - Active meeting ID
 * @param {function} onUpdate - Callback for transcription results
 */
export async function startAudioCapture(_sourceId, meetingId, onUpdate) {
  stopAudioCapture()
  _meetingId = meetingId
  _onUpdate = onUpdate

  try {
    // Capture microphone audio only (safe in Electron)
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        sampleRate: 16000
      },
      video: false
    })

    if (!micStream || micStream.getAudioTracks().length === 0) {
      console.log('[Audio] No microphone available')
      return false
    }

    // Set up MediaRecorder
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm'

    recorder = new MediaRecorder(micStream, { mimeType })
    _chunks = []

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        _chunks.push(e.data)
      }
    }

    // Periodically send accumulated audio to backend
    sendInterval = setInterval(async () => {
      if (!recorder || recorder.state !== 'recording' || _chunks.length === 0) return

      const blob = new Blob(_chunks, { type: mimeType })
      _chunks = []

      if (blob.size < 2000) return // Skip silence/tiny chunks

      try {
        const buffer = await blob.arrayBuffer()
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        const base64 = btoa(binary)
        const timestamp = Date.now() / 1000

        const result = await window.sherlock.meeting.processAudio({
          meetingId: _meetingId,
          audioData: base64,
          timestamp
        })

        if (result && !result.error && _onUpdate) {
          _onUpdate(result)
        }
      } catch (err) {
        console.error('[Audio] Send error:', err.message)
      }
    }, CHUNK_DURATION_MS)

    recorder.start(1000) // Collect data every 1s
    console.log('[Audio] Microphone capture started')
    return true
  } catch (err) {
    console.warn('[Audio] Microphone unavailable:', err.message)
    stopAudioCapture()
    return false
  }
}

/**
 * Stop audio capture.
 */
export function stopAudioCapture() {
  if (sendInterval) {
    clearInterval(sendInterval)
    sendInterval = null
  }
  if (recorder && recorder.state !== 'inactive') {
    try { recorder.stop() } catch { /* ignore */ }
  }
  recorder = null
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop())
    micStream = null
  }
  _meetingId = null
  _onUpdate = null
  _chunks = []
  console.log('[Audio] Capture stopped')
}

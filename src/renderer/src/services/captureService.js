/**
 * ============================================
 * SHERLOCK AI - Screen + Audio Capture Service
 * ============================================
 * Captures screen frames AND system audio from
 * the same desktop source. System audio comes
 * directly from speakers/headphones — no mic needed.
 *
 * Features:
 *  - Screen capture with back-pressure
 *  - System audio capture (speakers/headphones)
 *  - Full video+audio recording for replay
 *  - Audio chunks sent for transcription
 * ============================================
 */

let mediaStream = null
let captureInterval = null
let videoElement = null
let canvas = null
let ctx = null
let _busy = false
let _recorder = null
let _recordedChunks = []
let _meetingId = null
let _audioRecorder = null
let _audioChunks = []
let _audioInterval = null
let _onUpdate = null

const AUDIO_CHUNK_MS = 6000 // Send audio every 6 seconds

/**
 * Start capturing screen frames + system audio.
 */
export async function startCapture(sourceId, meetingId, fps = 1, onUpdate) {
  stopCapture()
  _meetingId = meetingId
  _onUpdate = onUpdate

  try {
    // Capture BOTH video and system audio in one call
    mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId
        }
      },
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId,
          maxWidth: 1280,
          maxHeight: 720,
          maxFrameRate: 5
        }
      }
    })

    // Set up video element for frame capture
    videoElement = document.createElement('video')
    videoElement.srcObject = mediaStream
    videoElement.muted = true
    await videoElement.play()

    canvas = document.createElement('canvas')
    ctx = canvas.getContext('2d')

    // Start full video+audio recording for replay
    _startVideoRecording(mediaStream)

    // Start audio chunk capture for transcription
    _startAudioCapture(mediaStream)

    console.log(`[Capture] Started with system audio. Source: ${sourceId}`)
    await window.sherlock.capture.notifyStarted({ sourceId, meetingId })

    // Frame processing loop
    const intervalMs = Math.max(1000, Math.round(1000 / fps))
    let frameCount = 0
    _busy = false

    captureInterval = setInterval(async () => {
      if (!videoElement || videoElement.readyState < 2) return
      if (_busy) return
      _busy = true

      canvas.width = videoElement.videoWidth || 1280
      canvas.height = videoElement.videoHeight || 720
      ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height)

      const frameDataUrl = canvas.toDataURL('image/jpeg', 0.6)
      const timestamp = Date.now() / 1000
      frameCount++

      try {
        const result = await window.sherlock.meeting.processFrame({
          meetingId,
          frameDataUrl,
          timestamp
        })
        if (result && !result.error && onUpdate) onUpdate(result)
        if (frameCount % 20 === 0) console.log(`[Capture] ${frameCount} frames processed`)
      } catch (err) {
        console.error('[Capture] Frame error:', err.message)
      } finally {
        _busy = false
      }
    }, intervalMs)

    return true
  } catch (err) {
    console.error('[Capture] Failed:', err)

    // Fallback: try video-only if audio fails
    console.log('[Capture] Retrying without system audio...')
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: sourceId,
            maxWidth: 1280,
            maxHeight: 720,
            maxFrameRate: 5
          }
        }
      })
      videoElement = document.createElement('video')
      videoElement.srcObject = mediaStream
      videoElement.muted = true
      await videoElement.play()
      canvas = document.createElement('canvas')
      ctx = canvas.getContext('2d')
      _startVideoRecording(mediaStream)
      await window.sherlock.capture.notifyStarted({ sourceId, meetingId })

      const intervalMs = Math.max(1000, Math.round(1000 / fps))
      let frameCount = 0
      _busy = false
      captureInterval = setInterval(async () => {
        if (!videoElement || videoElement.readyState < 2 || _busy) return
        _busy = true
        canvas.width = videoElement.videoWidth || 1280
        canvas.height = videoElement.videoHeight || 720
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height)
        const frameDataUrl = canvas.toDataURL('image/jpeg', 0.6)
        try {
          const result = await window.sherlock.meeting.processFrame({ meetingId, frameDataUrl, timestamp: Date.now()/1000 })
          if (result && !result.error && onUpdate) onUpdate(result)
        } catch { /* skip */ } finally { _busy = false }
      }, intervalMs)

      console.log('[Capture] Started (video only, no system audio)')
      return true
    } catch (e2) {
      console.error('[Capture] Video-only also failed:', e2)
      stopCapture()
      return false
    }
  }
}

/**
 * Record full video+audio as WebM for replay.
 */
function _startVideoRecording(stream) {
  _recordedChunks = []
  try {
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm'

    _recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1000000 })
    _recorder.ondataavailable = (e) => { if (e.data.size > 0) _recordedChunks.push(e.data) }
    _recorder.onstop = () => {
      if (_recordedChunks.length > 0) {
        const blob = new Blob(_recordedChunks, { type: 'video/webm' })
        console.log(`[Capture] Recording: ${(blob.size / 1024 / 1024).toFixed(1)} MB`)
        _saveRecording(blob)
      }
    }
    _recorder.start(2000)
    console.log('[Capture] Video recording started')
  } catch (err) {
    console.warn('[Capture] Recording not supported:', err.message)
  }
}

/**
 * Capture audio chunks and send to backend for transcription.
 */
function _startAudioCapture(stream) {
  const audioTracks = stream.getAudioTracks()
  if (audioTracks.length === 0) {
    console.log('[Capture] No audio tracks in stream')
    return
  }

  // Create audio-only stream for the speech recorder
  const audioStream = new MediaStream(audioTracks)
  const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus' : 'audio/webm'

  _audioChunks = []
  _audioRecorder = new MediaRecorder(audioStream, { mimeType })
  _audioRecorder.ondataavailable = (e) => { if (e.data.size > 0) _audioChunks.push(e.data) }
  _audioRecorder.start(1000)

  // Periodically send audio to backend
  _audioInterval = setInterval(async () => {
    if (!_audioRecorder || _audioRecorder.state !== 'recording' || _audioChunks.length === 0) return

    const blob = new Blob(_audioChunks, { type: mimeType })
    _audioChunks = []

    if (blob.size < 2000) return

    try {
      const buffer = await blob.arrayBuffer()
      const bytes = new Uint8Array(buffer)
      let binary = ''
      const chunk = 8192
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)))
      }
      const base64 = btoa(binary)

      const result = await window.sherlock.meeting.processAudio({
        meetingId: _meetingId,
        audioData: base64,
        timestamp: Date.now() / 1000
      })

      if (result && !result.error && _onUpdate) _onUpdate(result)
    } catch (err) {
      console.error('[Capture] Audio send error:', err.message)
    }
  }, AUDIO_CHUNK_MS)

  console.log('[Capture] System audio capture started')
}

/**
 * Save recording to disk via IPC.
 */
async function _saveRecording(blob) {
  if (!blob || !_meetingId) return
  try {
    const buffer = await blob.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    let binary = ''
    const chunk = 8192
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)))
    }
    await window.sherlock.meeting.saveRecording({ meetingId: _meetingId, data: btoa(binary) })
    console.log('[Capture] Recording saved to disk')
  } catch (err) {
    console.error('[Capture] Save recording error:', err.message)
  }
}

/**
 * Stop all capture.
 */
export function stopCapture() {
  if (captureInterval) { clearInterval(captureInterval); captureInterval = null }
  if (_audioInterval) { clearInterval(_audioInterval); _audioInterval = null }
  if (_audioRecorder && _audioRecorder.state !== 'inactive') { try { _audioRecorder.stop() } catch {} }
  _audioRecorder = null
  if (_recorder && _recorder.state !== 'inactive') { try { _recorder.stop() } catch {} }
  if (mediaStream) { mediaStream.getTracks().forEach(t => t.stop()); mediaStream = null }
  if (videoElement) { videoElement.pause(); videoElement.srcObject = null; videoElement = null }
  canvas = null; ctx = null; _busy = false
  window.sherlock?.capture?.notifyStopped?.()
  console.log('[Capture] Stopped')
}

export function isCapturing() { return captureInterval !== null }

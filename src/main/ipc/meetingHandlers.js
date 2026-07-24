/**
 * ============================================
 * SHERLOCK AI - Meeting IPC Handlers
 * ============================================
 * Handles all meeting-related IPC communication
 * between renderer and main process.
 *
 * Includes:
 *  - Meeting CRUD (create, pause, resume, end)
 *  - Frame processing → Python backend
 *  - Post-meeting report generation
 *  - History queries
 * ============================================
 */

import { ipcMain } from 'electron'
import meetingRepo from '../database/repositories/meetingRepo.js'
import { isPythonRunning, getPythonBaseURL } from '../services/pythonBackend.js'

export function registerMeetingHandlers(mainWindow) {

  // ── Meeting Lifecycle ─────────────────────────────────────────

  ipcMain.handle('meeting:create', (_event, metadata) => {
    const meetingId = meetingRepo.createMeeting({
      candidateNameHint: metadata.candidateName,
      candidateEmailHint: metadata.candidateEmail,
      interviewerNames: metadata.interviewerNames
    })
    console.log(`[Meeting] Created meeting: ${meetingId}`)
    return { meetingId }
  })

  ipcMain.handle('meeting:getCurrent', () => {
    const meeting = meetingRepo.getActiveMeeting()
    if (!meeting) return null
    const participants = meetingRepo.getParticipants(meeting.id)
    const evidence = meetingRepo.getEvidence(meeting.id, { limit: 100 })
    const transcripts = meetingRepo.getTranscripts(meeting.id, { limit: 50 })
    const eyeAlerts = meetingRepo.getEyeTrackingAlerts(meeting.id, { limit: 50 })
    return { meeting, participants, evidence, transcripts, eyeAlerts }
  })

  ipcMain.handle('meeting:pause', (_event, meetingId) => {
    meetingRepo.pauseMeeting(meetingId)
    return { success: true }
  })

  ipcMain.handle('meeting:resume', (_event, meetingId) => {
    meetingRepo.resumeMeeting(meetingId)
    return { success: true }
  })

  ipcMain.handle('meeting:end', async (_event, meetingId) => {
    meetingRepo.endMeeting(meetingId)
    console.log(`[Meeting] Meeting ended: ${meetingId}`)

    // Kick off async report generation (don't block the UI)
    generateReport(meetingId, mainWindow).catch((err) => {
      console.error('[Meeting] Report generation failed:', err)
    })

    return { success: true }
  })

  // ── History Queries ───────────────────────────────────────────

  ipcMain.handle('meeting:getAllMeetings', () => {
    return meetingRepo.getAllMeetings()
  })

  ipcMain.handle('meeting:getMeetingDetails', (_event, meetingId) => {
    const meeting = meetingRepo.getMeeting(meetingId)
    if (!meeting) return null

    const participants = meetingRepo.getParticipants(meetingId)
    const evidence = meetingRepo.getEvidence(meetingId, { limit: 500 })
    const transcripts = meetingRepo.getTranscripts(meetingId, { limit: 500 })
    const eyeAlerts = meetingRepo.getEyeTrackingAlerts(meetingId, { limit: 200 })
    const report = meetingRepo.getReport(meetingId)
    const screenshots = meetingRepo.getScreenshots(meetingId)

    return { meeting, participants, evidence, transcripts, eyeAlerts, report, screenshots }
  })

  ipcMain.handle('meeting:deleteMeeting', (_event, meetingId) => {
    meetingRepo.deleteMeeting(meetingId)
    return { success: true }
  })

  ipcMain.handle('meeting:getReport', (_event, meetingId) => {
    return meetingRepo.getReport(meetingId)
  })

  ipcMain.handle('meeting:getScreenshots', (_event, meetingId) => {
    return meetingRepo.getScreenshots(meetingId)
  })

  ipcMain.handle('meeting:saveRecording', async (_event, { meetingId, data }) => {
    const { writeFileSync, existsSync, mkdirSync } = await import('fs')
    const { join } = await import('path')

    const recordingsDir = join(process.cwd(), 'data', 'recordings')
    if (!existsSync(recordingsDir)) mkdirSync(recordingsDir, { recursive: true })

    const filePath = join(recordingsDir, `${meetingId}.webm`)
    const buffer = Buffer.from(data, 'base64')
    writeFileSync(filePath, buffer)

    // Save path to DB
    const db = (await import('../database/db.js')).getDb()
    db.prepare(`UPDATE meetings SET metadata = json_set(COALESCE(metadata, '{}'), '$.recordingPath', ?) WHERE id = ?`)
      .run(filePath, meetingId)

    console.log(`[Recording] Saved: ${filePath} (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`)
    return { filePath }
  })

  ipcMain.handle('meeting:getRecordingPath', (_event, meetingId) => {
    const meeting = meetingRepo.getMeeting(meetingId)
    if (!meeting) return null
    const metadata = typeof meeting.metadata === 'string' ? JSON.parse(meeting.metadata) : (meeting.metadata || {})
    return metadata.recordingPath || null
  })

  // ── File Reader (returns base64 data URL for any local file) ──

  ipcMain.handle('meeting:readFile', async (_event, filePath) => {
    const { readFileSync, existsSync } = await import('fs')
    const { extname } = await import('path')

    if (!filePath || !existsSync(filePath)) return null

    const ext = extname(filePath).toLowerCase()
    const mimeMap = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webm': 'video/webm', '.mp4': 'video/mp4' }
    const mime = mimeMap[ext] || 'application/octet-stream'

    const data = readFileSync(filePath)
    return `data:${mime};base64,${data.toString('base64')}`
  })

  // ── Data Queries ──────────────────────────────────────────────

  ipcMain.handle('meeting:getParticipants', (_event, meetingId) => {
    return meetingRepo.getParticipants(meetingId)
  })

  ipcMain.handle('meeting:getEvidence', (_event, meetingId, options) => {
    return meetingRepo.getEvidence(meetingId, options)
  })

  ipcMain.handle('meeting:getTranscripts', (_event, meetingId, options) => {
    return meetingRepo.getTranscripts(meetingId, options)
  })

  ipcMain.handle('meeting:getEyeAlerts', (_event, meetingId, options) => {
    return meetingRepo.getEyeTrackingAlerts(meetingId, options)
  })

  // ── Python Backend Status ─────────────────────────────────────

  ipcMain.handle('meeting:getPythonStatus', () => {
    return { running: isPythonRunning(), url: getPythonBaseURL() }
  })

  // ── Frame Processing ──────────────────────────────────────────

  ipcMain.handle('meeting:processFrame', async (_event, { meetingId, frameDataUrl, timestamp }) => {
    if (!isPythonRunning()) {
      return { error: 'Python backend not running' }
    }

    try {
      const response = await fetch(`${getPythonBaseURL()}/api/v1/process-frame`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meeting_id: meetingId, frame: frameDataUrl, timestamp }),
      })

      const result = await response.json()

      // Save participants to DB
      if (result.participants) {
        for (const p of result.participants) {
          try { meetingRepo.upsertParticipant(meetingId, p) } catch { /* skip */ }
        }
      }

      // Save evidence to DB
      if (result.evidence) {
        for (const e of result.evidence) {
          try { meetingRepo.addEvidence(meetingId, e) } catch { /* skip duplicates */ }
        }
      }

      // Save eye tracking alerts to DB
      if (result.eye_alerts) {
        for (const a of result.eye_alerts) {
          try { meetingRepo.addEyeTrackingAlert(meetingId, a) } catch { /* skip */ }
        }
      }

      // Save screenshots to DB
      if (result.screenshots) {
        for (const s of result.screenshots) {
          try { meetingRepo.saveScreenshot(meetingId, s) } catch { /* skip */ }
        }
      }

      // Notify renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('meeting:update', result)
      }

      return result
    } catch (error) {
      console.error('[Meeting] Frame processing error:', error.message)
      return { error: error.message }
    }
  })

  // ── Audio Processing ──────────────────────────────────────────

  ipcMain.handle('meeting:processAudio', async (_event, { meetingId, audioData, timestamp }) => {
    if (!isPythonRunning()) {
      return { error: 'Python backend not running' }
    }

    try {
      const response = await fetch(`${getPythonBaseURL()}/api/v1/process-audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meeting_id: meetingId, audio: audioData, timestamp }),
      })

      const result = await response.json()

      // Save transcripts to DB
      if (result.transcripts) {
        for (const t of result.transcripts) {
          try { meetingRepo.addTranscript(meetingId, t) } catch { /* skip */ }
        }
      }

      // Save conversation events to DB
      if (result.events) {
        for (const ev of result.events) {
          try {
            meetingRepo.addConversationEvent(meetingId, {
              timestamp,
              eventType: ev.eventType,
              sourceParticipant: ev.sourceParticipant,
              targetParticipant: ev.targetParticipant,
              details: ev.details || {},
              confidence: ev.confidence || 0
            })
          } catch { /* skip */ }
        }
      }

      // Notify renderer
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('meeting:update', result)
      }

      return result
    } catch (error) {
      console.error('[Meeting] Audio processing error:', error.message)
      return { error: error.message }
    }
  })

  console.log('[IPC] Meeting handlers registered')
}

// ── Report Generation (async, runs after meeting ends) ──────────

async function generateReport(meetingId, mainWindow) {
  // Wait for recording to be saved
  await new Promise(r => setTimeout(r, 3000))

  // Direct health check
  let backendReady = false
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const healthResp = await fetch(`${getPythonBaseURL()}/health`, { signal: AbortSignal.timeout(3000) })
      if (healthResp.ok) { backendReady = true; break }
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 1000))
  }

  if (!backendReady) {
    console.log('[Report] Python backend unreachable, skipping')
    return
  }

  // Mark report as generating
  try { meetingRepo.createReport(meetingId) } catch { /* ignore if exists */ }
  meetingRepo.updateReportStatus(meetingId, 'generating')

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('meeting:reportStatus', { meetingId, status: 'generating' })
  }

  try {
    // ── Step 1: Transcribe the recording file ────────────────────
    const meeting = meetingRepo.getMeeting(meetingId)
    const metadata = typeof meeting?.metadata === 'string'
      ? JSON.parse(meeting.metadata)
      : (meeting?.metadata || {})
    const recordingPath = metadata.recordingPath

    if (recordingPath) {
      console.log(`[Report] Transcribing recording: ${recordingPath}`)
      try {
        const transcribeResp = await fetch(`${getPythonBaseURL()}/api/v1/transcribe-recording`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            meeting_id: meetingId,
            file_path: recordingPath
          }),
          signal: AbortSignal.timeout(180000) // 3 min timeout for long recordings
        })

        const transcribeResult = await transcribeResp.json()

        // Save transcript segments to DB
        if (transcribeResult.transcripts?.length > 0) {
          for (const t of transcribeResult.transcripts) {
            try { meetingRepo.addTranscript(meetingId, t) } catch { /* skip dups */ }
          }
          console.log(`[Report] Saved ${transcribeResult.transcripts.length} transcript segments`)
        } else {
          console.log('[Report] No speech detected in recording')
        }

        // Save AI plagiarism result to the meeting metadata
        if (transcribeResult.ai_plagiarism) {
          const { getDb } = await import('../database/db.js')
          const db = getDb()
          const existingMeta = metadata || {}
          existingMeta.aiPlagiarism = transcribeResult.ai_plagiarism
          existingMeta.fullTranscriptText = transcribeResult.full_text || ''
          db.prepare(`UPDATE meetings SET metadata = ? WHERE id = ?`)
            .run(JSON.stringify(existingMeta), meetingId)
          console.log(`[Report] AI plagiarism: ${transcribeResult.ai_plagiarism.verdict} (${transcribeResult.ai_plagiarism.score})`)
        }
      } catch (err) {
        console.error('[Report] Transcription failed:', err.message)
      }
    } else {
      console.log('[Report] No recording file found, skipping transcription')
    }

    // ── Step 2: Generate the full report ─────────────────────────
    console.log(`[Report] Generating report for meeting: ${meetingId}`)

    // Re-fetch data (now includes transcripts)
    const participants = meetingRepo.getParticipants(meetingId)
    const evidence = meetingRepo.getEvidence(meetingId, { limit: 200 })
    const transcripts = meetingRepo.getTranscripts(meetingId, { limit: 200 })
    const eyeAlerts = meetingRepo.getEyeTrackingAlerts(meetingId, { limit: 100 })

    const response = await fetch(`${getPythonBaseURL()}/api/v1/generate-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meeting_id: meetingId,
        meeting: meetingRepo.getMeeting(meetingId),
        participants,
        evidence,
        transcripts,
        eye_alerts: eyeAlerts
      }),
    })

    const report = await response.json()

    // Merge AI plagiarism data into the report
    const updatedMeta = typeof meetingRepo.getMeeting(meetingId)?.metadata === 'string'
      ? JSON.parse(meetingRepo.getMeeting(meetingId).metadata)
      : {}
    if (updatedMeta.aiPlagiarism) {
      report.ai_plagiarism_score = updatedMeta.aiPlagiarism.score || 0
      report.ai_plagiarism_details = updatedMeta.aiPlagiarism
    }

    // Save report to DB
    meetingRepo.saveReport(meetingId, report)
    console.log(`[Report] Report saved for meeting: ${meetingId}`)

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('meeting:reportStatus', { meetingId, status: 'completed', report })
    }
  } catch (error) {
    console.error(`[Report] Failed for meeting ${meetingId}:`, error.message)
    meetingRepo.updateReportStatus(meetingId, 'failed')

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('meeting:reportStatus', { meetingId, status: 'failed', error: error.message })
    }
  }
}

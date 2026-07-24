/**
 * ============================================
 * SHERLOCK AI - Meeting Repository
 * ============================================
 * CRUD operations for meetings, participants,
 * evidence, transcripts, reports, and screenshots.
 * ============================================
 */

import { getDb } from '../db.js'
import { v4 as uuidv4 } from 'uuid'

// ── Meeting Operations ──────────────────────────────────────────

export function createMeeting({ candidateNameHint, candidateEmailHint, interviewerNames }) {
  const db = getDb()
  const id = uuidv4()
  db.prepare(`
    INSERT INTO meetings (id, candidate_name_hint, candidate_email_hint, interviewer_names)
    VALUES (?, ?, ?, ?)
  `).run(id, candidateNameHint || null, candidateEmailHint || null, JSON.stringify(interviewerNames || []))
  return id
}

export function getMeeting(id) {
  const db = getDb()
  const row = db.prepare('SELECT * FROM meetings WHERE id = ?').get(id)
  if (row) {
    row.interviewer_names = JSON.parse(row.interviewer_names || '[]')
    row.metadata = JSON.parse(row.metadata || '{}')
  }
  return row
}

export function endMeeting(id) {
  const db = getDb()
  db.prepare(`
    UPDATE meetings SET status = 'ended', ended_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(id)
}

export function deleteMeeting(id) {
  const db = getDb()
  const deleteAll = db.transaction(() => {
    db.prepare('DELETE FROM meeting_reports WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM evidence_screenshots WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM eye_tracking_alerts WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM conversation_events WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM transcripts WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM evidence WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM participants WHERE meeting_id = ?').run(id)
    db.prepare('DELETE FROM meetings WHERE id = ?').run(id)
  })
  deleteAll()
}

export function pauseMeeting(id) {
  const db = getDb()
  db.prepare(`UPDATE meetings SET status = 'paused' WHERE id = ?`).run(id)
}

export function resumeMeeting(id) {
  const db = getDb()
  db.prepare(`UPDATE meetings SET status = 'active' WHERE id = ?`).run(id)
}

export function getActiveMeeting() {
  const db = getDb()
  return db.prepare("SELECT * FROM meetings WHERE status = 'active' ORDER BY started_at DESC LIMIT 1").get()
}

export function getAllMeetings() {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM meetings ORDER BY started_at DESC').all()
  return rows.map((row) => ({
    ...row,
    interviewer_names: JSON.parse(row.interviewer_names || '[]'),
    metadata: JSON.parse(row.metadata || '{}')
  }))
}

// ── Participant Operations ──────────────────────────────────────

export function upsertParticipant(meetingId, participant) {
  const db = getDb()
  db.prepare(`
    INSERT INTO participants (id, meeting_id, display_names, face_embedding, first_seen_at, last_seen_at, camera_on, current_bbox, candidate_probability, interviewer_probability, observer_probability)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id, meeting_id) DO UPDATE SET
      display_names = excluded.display_names,
      face_embedding = COALESCE(excluded.face_embedding, participants.face_embedding),
      last_seen_at = excluded.last_seen_at,
      camera_on = excluded.camera_on,
      current_bbox = excluded.current_bbox,
      candidate_probability = excluded.candidate_probability,
      interviewer_probability = excluded.interviewer_probability,
      observer_probability = excluded.observer_probability
  `).run(
    participant.id,
    meetingId,
    JSON.stringify(participant.displayNames || participant.display_names || []),
    participant.faceEmbedding || null,
    participant.firstSeenAt || participant.first_seen_at || null,
    participant.lastSeenAt || participant.last_seen_at || null,
    participant.cameraOn || participant.camera_on ? 1 : 0,
    JSON.stringify(participant.currentBbox || participant.current_bbox || []),
    participant.candidateProbability || participant.candidate_probability || 0,
    participant.interviewerProbability || participant.interviewer_probability || 0,
    participant.observerProbability || participant.observer_probability || 0
  )
}

export function updateParticipantProbabilities(meetingId, participantId, probs) {
  const db = getDb()
  db.prepare(`
    UPDATE participants SET
      candidate_probability = ?,
      interviewer_probability = ?,
      observer_probability = ?
    WHERE id = ? AND meeting_id = ?
  `).run(probs.candidate, probs.interviewer, probs.observer, participantId, meetingId)
}

export function updateParticipantSpeaking(meetingId, participantId, { speakingTime, questionsAsked, answersGiven }) {
  const db = getDb()
  db.prepare(`
    UPDATE participants SET
      total_speaking_time = COALESCE(?, total_speaking_time),
      questions_asked = COALESCE(?, questions_asked),
      answers_given = COALESCE(?, answers_given)
    WHERE id = ? AND meeting_id = ?
  `).run(speakingTime, questionsAsked, answersGiven, participantId, meetingId)
}

export function getParticipants(meetingId) {
  const db = getDb()
  const rows = db.prepare('SELECT * FROM participants WHERE meeting_id = ? ORDER BY first_seen_at').all(meetingId)
  return rows.map((row) => ({
    ...row,
    display_names: JSON.parse(row.display_names || '[]'),
    current_bbox: JSON.parse(row.current_bbox || '[]'),
    camera_on: !!row.camera_on
  }))
}

// ── Evidence Operations ─────────────────────────────────────────

export function addEvidence(meetingId, evidence) {
  const db = getDb()
  const id = evidence.id || uuidv4()
  db.prepare(`
    INSERT INTO evidence (id, meeting_id, participant_id, timestamp, type, value, source, description, score_change, screenshot_path)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    meetingId,
    evidence.participantId || evidence.participant_id || null,
    evidence.timestamp,
    evidence.type,
    String(evidence.value || ''),
    evidence.source,
    evidence.description || '',
    evidence.scoreChange || evidence.score_change || 0,
    evidence.screenshotPath || evidence.screenshot_path || null
  )
  return id
}

export function getEvidence(meetingId, { participantId, limit } = {}) {
  const db = getDb()
  let query = 'SELECT * FROM evidence WHERE meeting_id = ?'
  const params = [meetingId]

  if (participantId) {
    query += ' AND participant_id = ?'
    params.push(participantId)
  }

  query += ' ORDER BY timestamp DESC'

  if (limit) {
    query += ' LIMIT ?'
    params.push(limit)
  }

  return db.prepare(query).all(...params)
}

// ── Transcript Operations ───────────────────────────────────────

export function addTranscript(meetingId, segment) {
  const db = getDb()
  db.prepare(`
    INSERT INTO transcripts (meeting_id, participant_id, start_time, end_time, text, confidence)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(meetingId, segment.participantId || null, segment.startTime, segment.endTime, segment.text, segment.confidence || 0)
}

export function getTranscripts(meetingId, { limit } = {}) {
  const db = getDb()
  let query = 'SELECT * FROM transcripts WHERE meeting_id = ? ORDER BY start_time ASC'
  const params = [meetingId]

  if (limit) {
    query += ' LIMIT ?'
    params.push(limit)
  }

  return db.prepare(query).all(...params)
}

// ── Conversation Event Operations ───────────────────────────────

export function addConversationEvent(meetingId, event) {
  const db = getDb()
  db.prepare(`
    INSERT INTO conversation_events (meeting_id, timestamp, event_type, source_participant, target_participant, details, confidence)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(meetingId, event.timestamp, event.eventType, event.sourceParticipant || null, event.targetParticipant || null, JSON.stringify(event.details || {}), event.confidence || 0)
}

export function getConversationEvents(meetingId, { limit } = {}) {
  const db = getDb()
  let query = 'SELECT * FROM conversation_events WHERE meeting_id = ? ORDER BY timestamp DESC'
  const params = [meetingId]

  if (limit) {
    query += ' LIMIT ?'
    params.push(limit)
  }

  return db.prepare(query).all(...params)
}

// ── Eye Tracking Alert Operations ───────────────────────────────

export function addEyeTrackingAlert(meetingId, alert) {
  const db = getDb()
  db.prepare(`
    INSERT INTO eye_tracking_alerts (meeting_id, participant_id, timestamp, alert_type, gaze_direction, duration, severity, screenshot_path)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    meetingId,
    alert.participantId || alert.participant_id || '',
    alert.timestamp,
    alert.alertType || alert.alert_type,
    JSON.stringify(alert.gazeDirection || alert.gaze_direction || {}),
    alert.duration || 0,
    alert.severity || 'low',
    alert.screenshotPath || alert.screenshot_path || null
  )
}

export function getEyeTrackingAlerts(meetingId, { participantId, limit } = {}) {
  const db = getDb()
  let query = 'SELECT * FROM eye_tracking_alerts WHERE meeting_id = ?'
  const params = [meetingId]

  if (participantId) {
    query += ' AND participant_id = ?'
    params.push(participantId)
  }

  query += ' ORDER BY timestamp DESC'

  if (limit) {
    query += ' LIMIT ?'
    params.push(limit)
  }

  return db.prepare(query).all(...params)
}

// ── Report Operations ───────────────────────────────────────────

export function createReport(meetingId) {
  const db = getDb()
  db.prepare(`
    INSERT OR IGNORE INTO meeting_reports (meeting_id, status) VALUES (?, 'pending')
  `).run(meetingId)
}

export function updateReportStatus(meetingId, status) {
  const db = getDb()
  db.prepare(`
    UPDATE meeting_reports SET status = ? WHERE meeting_id = ?
  `).run(status, meetingId)
}

export function saveReport(meetingId, report) {
  const db = getDb()
  db.prepare(`
    INSERT INTO meeting_reports (meeting_id, summary, ai_plagiarism_score, ai_plagiarism_details, cheating_assessment, candidate_verdict, full_report, status, generated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', CURRENT_TIMESTAMP)
    ON CONFLICT(meeting_id) DO UPDATE SET
      summary = excluded.summary,
      ai_plagiarism_score = excluded.ai_plagiarism_score,
      ai_plagiarism_details = excluded.ai_plagiarism_details,
      cheating_assessment = excluded.cheating_assessment,
      candidate_verdict = excluded.candidate_verdict,
      full_report = excluded.full_report,
      status = 'completed',
      generated_at = CURRENT_TIMESTAMP
  `).run(
    meetingId,
    report.summary || '',
    report.aiPlagiarismScore || 0,
    JSON.stringify(report.aiPlagiarismDetails || {}),
    JSON.stringify(report.cheatingAssessment || {}),
    report.candidateVerdict || '',
    JSON.stringify(report.fullReport || {})
  )
}

export function getReport(meetingId) {
  const db = getDb()
  const row = db.prepare('SELECT * FROM meeting_reports WHERE meeting_id = ?').get(meetingId)
  if (row) {
    row.ai_plagiarism_details = JSON.parse(row.ai_plagiarism_details || '{}')
    row.cheating_assessment = JSON.parse(row.cheating_assessment || '{}')
    row.full_report = JSON.parse(row.full_report || '{}')
  }
  return row
}

// ── Screenshot Operations ───────────────────────────────────────

export function saveScreenshot(meetingId, screenshot) {
  const db = getDb()
  db.prepare(`
    INSERT INTO evidence_screenshots (meeting_id, timestamp, type, file_path, description)
    VALUES (?, ?, ?, ?, ?)
  `).run(meetingId, screenshot.timestamp, screenshot.type, screenshot.filePath, screenshot.description || '')
}

export function getScreenshots(meetingId, { type, limit } = {}) {
  const db = getDb()
  let query = 'SELECT * FROM evidence_screenshots WHERE meeting_id = ?'
  const params = [meetingId]

  if (type) {
    query += ' AND type = ?'
    params.push(type)
  }

  query += ' ORDER BY timestamp ASC'

  if (limit) {
    query += ' LIMIT ?'
    params.push(limit)
  }

  return db.prepare(query).all(...params)
}

export default {
  createMeeting, getMeeting, endMeeting, deleteMeeting, pauseMeeting, resumeMeeting, getActiveMeeting, getAllMeetings,
  upsertParticipant, updateParticipantProbabilities, updateParticipantSpeaking, getParticipants,
  addEvidence, getEvidence,
  addTranscript, getTranscripts,
  addConversationEvent, getConversationEvents,
  addEyeTrackingAlert, getEyeTrackingAlerts,
  createReport, updateReportStatus, saveReport, getReport,
  saveScreenshot, getScreenshots
}

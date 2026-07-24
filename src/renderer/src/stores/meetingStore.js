/**
 * ============================================
 * SHERLOCK AI - Zustand Meeting Store
 * ============================================
 * Central state management for the meeting
 * dashboard. Handles real-time updates from
 * the main process.
 * ============================================
 */

import { create } from 'zustand'

const useMeetingStore = create((set, get) => ({
  // ── Meeting State ─────────────────────────────────────
  meetingId: null,
  meetingStatus: 'idle', // idle | setup | active | paused | ended
  candidateNameHint: '',
  candidateEmailHint: '',
  interviewerNames: [],

  // ── Participants ──────────────────────────────────────
  participants: [],

  // ── Evidence ──────────────────────────────────────────
  evidence: [],

  // ── Transcripts ───────────────────────────────────────
  transcripts: [],

  // ── Eye Tracking Alerts ───────────────────────────────
  eyeAlerts: [],
  gazeData: [],

  // ── Candidate ─────────────────────────────────────────
  candidateId: null,
  candidateConfidence: 0,
  confidenceStatus: 'UNKNOWN', // UNKNOWN | PROBABLE | HIGH_CONFIDENCE | VERIFIED

  // ── Python Backend ────────────────────────────────────
  pythonRunning: false,

  // ── Capture ───────────────────────────────────────────
  selectedSourceId: null,
  selectedSourceName: '',
  isCapturing: false,

  // ── UI State ──────────────────────────────────────────
  currentPage: 'setup', // setup | dashboard | history | settings

  // ── Actions ───────────────────────────────────────────

  setCurrentPage: (page) => set({ currentPage: page }),

  setMeetingStatus: (status) => set({ meetingStatus: status }),

  setPythonRunning: (running) => set({ pythonRunning: running }),

  setSelectedSource: (sourceId, sourceName) => set({
    selectedSourceId: sourceId,
    selectedSourceName: sourceName
  }),

  setCapturing: (isCapturing) => set({ isCapturing }),

  setMetadata: (metadata) => set({
    candidateNameHint: metadata.candidateName || '',
    candidateEmailHint: metadata.candidateEmail || '',
    interviewerNames: metadata.interviewerNames || []
  }),

  startMeeting: (meetingId) => set({
    meetingId,
    meetingStatus: 'active',
    currentPage: 'dashboard',
    participants: [],
    evidence: [],
    transcripts: [],
    eyeAlerts: [],
    candidateId: null,
    candidateConfidence: 0,
    confidenceStatus: 'UNKNOWN'
  }),

  endMeeting: () => set({
    meetingStatus: 'ended',
    isCapturing: false
  }),

  // Update from Python backend processing results
  handleMeetingUpdate: (data) => {
    const state = get()

    if (data.participants) {
      // Merge participant updates
      const existingMap = new Map(state.participants.map((p) => [p.id, p]))
      for (const p of data.participants) {
        existingMap.set(p.id, { ...existingMap.get(p.id), ...p })
      }
      const participants = Array.from(existingMap.values())

      // Determine candidate (highest candidate_probability)
      let candidateId = null
      let candidateConfidence = 0
      for (const p of participants) {
        const prob = p.candidate_probability || p.candidateProbability || 0
        if (prob > candidateConfidence) {
          candidateConfidence = prob
          candidateId = p.id
        }
      }

      // Determine confidence status
      let confidenceStatus = 'UNKNOWN'
      if (candidateConfidence >= 0.9) confidenceStatus = 'VERIFIED'
      else if (candidateConfidence >= 0.75) confidenceStatus = 'HIGH_CONFIDENCE'
      else if (candidateConfidence >= 0.5) confidenceStatus = 'PROBABLE'

      set({ participants, candidateId, candidateConfidence, confidenceStatus })
    }

    if (data.evidence) {
      set({ evidence: [...data.evidence, ...state.evidence].slice(0, 200) })
    }

    if (data.transcripts) {
      set({ transcripts: [...data.transcripts, ...state.transcripts].slice(0, 100) })
    }

    if (data.eye_alerts || data.eyeAlerts) {
      const newAlerts = data.eye_alerts || data.eyeAlerts
      set({ eyeAlerts: [...newAlerts, ...state.eyeAlerts].slice(0, 50) })
    }

    if (data.gaze_data) {
      set({ gazeData: data.gaze_data })
    }
  },

  // Load full meeting state from database
  loadMeetingState: (data) => {
    if (!data) return

    const { meeting, participants, evidence, transcripts, eyeAlerts } = data

    let candidateId = null
    let candidateConfidence = 0
    for (const p of participants || []) {
      const prob = p.candidate_probability || 0
      if (prob > candidateConfidence) {
        candidateConfidence = prob
        candidateId = p.id
      }
    }

    let confidenceStatus = 'UNKNOWN'
    if (candidateConfidence >= 0.9) confidenceStatus = 'VERIFIED'
    else if (candidateConfidence >= 0.75) confidenceStatus = 'HIGH_CONFIDENCE'
    else if (candidateConfidence >= 0.5) confidenceStatus = 'PROBABLE'

    set({
      meetingId: meeting.id,
      meetingStatus: meeting.status,
      candidateNameHint: meeting.candidate_name_hint || '',
      participants: participants || [],
      evidence: evidence || [],
      transcripts: transcripts || [],
      eyeAlerts: eyeAlerts || [],
      candidateId,
      candidateConfidence,
      confidenceStatus,
      currentPage: meeting.status === 'active' ? 'dashboard' : 'setup'
    })
  }
}))

export default useMeetingStore

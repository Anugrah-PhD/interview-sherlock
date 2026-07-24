/**
 * ============================================
 * SHERLOCK AI - Preload Script
 * ============================================
 * Exposes safe IPC channels to the renderer
 * via contextBridge. This is the ONLY bridge
 * between renderer and main process.
 * ============================================
 */

import { contextBridge, ipcRenderer } from 'electron'

/**
 * Sherlock API exposed to the renderer process.
 * All methods are async and return Promises.
 */
const sherlockAPI = {
  // ── Settings ──────────────────────────────────────────
  settings: {
    getAll: () => ipcRenderer.invoke('settings:getAll'),
    get: (key) => ipcRenderer.invoke('settings:get', key),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
    reset: (key) => ipcRenderer.invoke('settings:reset', key),
    getOverrides: () => ipcRenderer.invoke('settings:getOverrides')
  },

  // ── Capture ───────────────────────────────────────────
  capture: {
    getSources: () => ipcRenderer.invoke('capture:getSources'),
    getAudioDevices: () => ipcRenderer.invoke('capture:getAudioDevices'),
    notifyStarted: (data) => ipcRenderer.invoke('capture:started', data),
    notifyStopped: () => ipcRenderer.invoke('capture:stopped')
  },

  // ── Meeting ───────────────────────────────────────────
  meeting: {
    create: (metadata) => ipcRenderer.invoke('meeting:create', metadata),
    getCurrent: () => ipcRenderer.invoke('meeting:getCurrent'),
    pause: (meetingId) => ipcRenderer.invoke('meeting:pause', meetingId),
    resume: (meetingId) => ipcRenderer.invoke('meeting:resume', meetingId),
    end: (meetingId) => ipcRenderer.invoke('meeting:end', meetingId),
    getParticipants: (meetingId) => ipcRenderer.invoke('meeting:getParticipants', meetingId),
    getEvidence: (meetingId, options) => ipcRenderer.invoke('meeting:getEvidence', meetingId, options),
    getTranscripts: (meetingId, options) => ipcRenderer.invoke('meeting:getTranscripts', meetingId, options),
    getEyeAlerts: (meetingId, options) => ipcRenderer.invoke('meeting:getEyeAlerts', meetingId, options),
    getPythonStatus: () => ipcRenderer.invoke('meeting:getPythonStatus'),
    processFrame: (data) => ipcRenderer.invoke('meeting:processFrame', data),
    processAudio: (data) => ipcRenderer.invoke('meeting:processAudio', data),
    getAllMeetings: () => ipcRenderer.invoke('meeting:getAllMeetings'),
    getMeetingDetails: (meetingId) => ipcRenderer.invoke('meeting:getMeetingDetails', meetingId),
    deleteMeeting: (meetingId) => ipcRenderer.invoke('meeting:deleteMeeting', meetingId),
    getReport: (meetingId) => ipcRenderer.invoke('meeting:getReport', meetingId),
    getScreenshots: (meetingId) => ipcRenderer.invoke('meeting:getScreenshots', meetingId),
    saveRecording: (data) => ipcRenderer.invoke('meeting:saveRecording', data),
    getRecordingPath: (meetingId) => ipcRenderer.invoke('meeting:getRecordingPath', meetingId),
    readFile: (filePath) => ipcRenderer.invoke('meeting:readFile', filePath)
  },

  // ── Event Listeners (Main → Renderer) ─────────────────
  on: {
    meetingUpdate: (callback) => {
      const handler = (_event, data) => callback(data)
      ipcRenderer.on('meeting:update', handler)
      return () => ipcRenderer.removeListener('meeting:update', handler)
    },
    pythonStatus: (callback) => {
      const handler = (_event, data) => callback(data)
      ipcRenderer.on('python:status', handler)
      return () => ipcRenderer.removeListener('python:status', handler)
    },
    reportStatus: (callback) => {
      const handler = (_event, data) => callback(data)
      ipcRenderer.on('meeting:reportStatus', handler)
      return () => ipcRenderer.removeListener('meeting:reportStatus', handler)
    }
  }
}

// Expose to renderer via contextBridge
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('sherlock', sherlockAPI)
  } catch (error) {
    console.error('[Preload] Failed to expose API:', error)
  }
} else {
  window.sherlock = sherlockAPI
}

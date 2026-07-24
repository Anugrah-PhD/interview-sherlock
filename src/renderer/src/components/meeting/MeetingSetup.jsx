import { useState, useEffect } from 'react'
import useMeetingStore from '../../stores/meetingStore'
import { startCapture } from '../../services/captureService'

export default function MeetingSetup() {
  const [sources, setSources] = useState([])
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [candidateName, setCandidateName] = useState('')
  const [candidateEmail, setCandidateEmail] = useState('')
  const [interviewerNames, setInterviewerNames] = useState('')

  const selectedSourceId = useMeetingStore((s) => s.selectedSourceId)
  const setSelectedSource = useMeetingStore((s) => s.setSelectedSource)
  const startMeeting = useMeetingStore((s) => s.startMeeting)
  const setMetadata = useMeetingStore((s) => s.setMetadata)
  const setCapturing = useMeetingStore((s) => s.setCapturing)
  const handleMeetingUpdate = useMeetingStore((s) => s.handleMeetingUpdate)
  const pythonRunning = useMeetingStore((s) => s.pythonRunning)

  const loadSources = async () => {
    setLoading(true)
    try {
      const srcs = await window.sherlock?.capture?.getSources()
      setSources(srcs || [])
    } catch (err) {
      console.error('Failed to load sources:', err)
    }
    setLoading(false)
  }

  useEffect(() => { loadSources() }, [])

  const handleStart = async () => {
    if (!selectedSourceId || starting) return
    setStarting(true)

    const metadata = {
      candidateName: candidateName.trim(),
      candidateEmail: candidateEmail.trim(),
      interviewerNames: interviewerNames.split(',').map((n) => n.trim()).filter(Boolean)
    }

    setMetadata(metadata)

    try {
      // 1. Create meeting in database
      const { meetingId } = await window.sherlock.meeting.create(metadata)

      // 2. Start the meeting in store (switches to dashboard)
      startMeeting(meetingId)

      // 3. Start the actual screen capture loop (1 FPS to prevent overload)
      const captureStarted = await startCapture(
        selectedSourceId,
        meetingId,
        1,
        (result) => handleMeetingUpdate(result)
      )

      if (captureStarted) {
        setCapturing(true)
        console.log('[Setup] Capture started (video + system audio)')
      } else {
        console.error('[Setup] Failed to start capture')
      }
    } catch (err) {
      console.error('Failed to start meeting:', err)
    }

    setStarting(false)
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: 900, margin: '0 auto' }}>
      <div className="page-header">
        <h2>🎯 Meeting Setup</h2>
        <p>Select a meeting window to observe and optionally provide candidate information.</p>
      </div>

      {!pythonRunning && (
        <div className="alert-card warning" style={{ marginBottom: 'var(--space-lg)' }}>
          <span className="alert-icon">⚠️</span>
          <div className="alert-content">
            <div className="alert-title">AI Backend Offline</div>
            <div className="alert-desc">The Python backend is not running. Set up the python-sidecar directory and restart the app to enable AI processing.</div>
          </div>
        </div>
      )}

      {/* Source Selection */}
      <div className="glass-card" style={{ marginBottom: 'var(--space-lg)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 600 }}>📺 Select Meeting Window</h3>
          <button className="btn btn-secondary btn-sm" onClick={loadSources} disabled={loading}>
            {loading ? '⟳ Scanning...' : '🔄 Refresh'}
          </button>
        </div>

        {sources.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📺</div>
            <h3>No sources found</h3>
            <p>Open your meeting application and click Refresh to find available windows.</p>
          </div>
        ) : (
          <div className="source-grid">
            {sources.map((source) => (
              <div
                key={source.id}
                className={`source-card ${selectedSourceId === source.id ? 'selected' : ''}`}
                onClick={() => setSelectedSource(source.id, source.name)}
              >
                <img src={source.thumbnail} alt={source.name} />
                <div className="name">{source.name}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Metadata (Optional) */}
      <div className="glass-card" style={{ marginBottom: 'var(--space-lg)' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: 'var(--space-md)' }}>📋 Interview Metadata <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span></h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
          <div className="form-group">
            <label className="label">Candidate Name</label>
            <input className="input" placeholder="e.g. Rahul Sharma" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="label">Candidate Email</label>
            <input className="input" placeholder="e.g. rahul@example.com" value={candidateEmail} onChange={(e) => setCandidateEmail(e.target.value)} />
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="label">Interviewer Names (comma-separated)</label>
            <input className="input" placeholder="e.g. John Smith, Jane Doe" value={interviewerNames} onChange={(e) => setInterviewerNames(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Start Button */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button className="btn btn-primary btn-lg" onClick={handleStart} disabled={!selectedSourceId || starting}
          style={{ opacity: selectedSourceId ? 1 : 0.5, minWidth: 260 }}>
          {starting ? '⏳ Starting...' : '🚀 Start Candidate Detection'}
        </button>
      </div>
    </div>
  )
}

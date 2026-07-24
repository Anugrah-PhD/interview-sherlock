import useMeetingStore from '../../stores/meetingStore'
import { stopCapture, startCapture } from '../../services/captureService'
import CandidateCard from './CandidateCard'
import ParticipantList from './ParticipantList'
import EvidenceTimeline from './EvidenceTimeline'
import EyeAlerts from './EyeAlerts'
import ExplanationPanel from './ExplanationPanel'

export default function Dashboard() {
  const meetingStatus = useMeetingStore((s) => s.meetingStatus)
  const meetingId = useMeetingStore((s) => s.meetingId)
  const setMeetingStatus = useMeetingStore((s) => s.setMeetingStatus)
  const setCurrentPage = useMeetingStore((s) => s.setCurrentPage)
  const setCapturing = useMeetingStore((s) => s.setCapturing)

  const handleEnd = async () => {
    stopCapture()
    setCapturing(false)

    if (meetingId) {
      await window.sherlock?.meeting?.end(meetingId)
    }

    setMeetingStatus('ended')
    setCurrentPage('history')
  }

  const handlePause = async () => {
    if (meetingId) {
      stopCapture()
      setCapturing(false)
      await window.sherlock?.meeting?.pause(meetingId)
      setMeetingStatus('paused')
    }
  }

  const handleResume = async () => {
    if (meetingId) {
      const handleMeetingUpdate = useMeetingStore.getState().handleMeetingUpdate
      const selectedSourceId = useMeetingStore.getState().selectedSourceId

      await window.sherlock?.meeting?.resume(meetingId)
      setMeetingStatus('active')

      if (selectedSourceId) {
        await startCapture(selectedSourceId, meetingId, 1, (result) => handleMeetingUpdate(result))
        setCapturing(true)
      }
    }
  }

  return (
    <div className="animate-fade-in">
      {/* Header with controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h2>📊 Live Analysis</h2>
          <p>Real-time candidate identification in progress</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          {meetingStatus === 'active' ? (
            <button className="btn btn-secondary btn-sm" onClick={handlePause}>⏸ Pause</button>
          ) : meetingStatus === 'paused' ? (
            <button className="btn btn-primary btn-sm" onClick={handleResume}>▶ Resume</button>
          ) : null}
          <button className="btn btn-danger btn-sm" onClick={handleEnd}>⏹ End Meeting</button>
        </div>
      </div>

      {/* Dashboard Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 'var(--space-lg)' }}>
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
          <CandidateCard />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-lg)' }}>
            <ParticipantList />
            <ExplanationPanel />
          </div>
        </div>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
          <EvidenceTimeline />
          <EyeAlerts />
        </div>
      </div>
    </div>
  )
}

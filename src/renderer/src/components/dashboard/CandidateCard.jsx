import useMeetingStore from '../../stores/meetingStore'

export default function CandidateCard() {
  const candidateId = useMeetingStore((s) => s.candidateId)
  const candidateConfidence = useMeetingStore((s) => s.candidateConfidence)
  const confidenceStatus = useMeetingStore((s) => s.confidenceStatus)
  const participants = useMeetingStore((s) => s.participants)

  const candidate = participants.find((p) => p.id === candidateId)
  const displayName = candidate?.display_names?.[candidate.display_names.length - 1] || candidate?.id || '—'
  const pct = Math.round(candidateConfidence * 100)

  const getStatusColor = () => {
    if (confidenceStatus === 'VERIFIED') return 'var(--accent-emerald)'
    if (confidenceStatus === 'HIGH_CONFIDENCE') return 'var(--accent-blue)'
    if (confidenceStatus === 'PROBABLE') return 'var(--accent-amber)'
    return 'var(--text-muted)'
  }

  const strokeColor = getStatusColor()
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (candidateConfidence * circumference)

  return (
    <div className="glass-card" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xl)' }}>
      {/* Confidence Ring */}
      <div className="confidence-ring" style={{ width: 140, height: 140, flexShrink: 0 }}>
        <svg width="140" height="140">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--bg-tertiary)" strokeWidth="8" />
          <circle cx="70" cy="70" r={radius} fill="none" stroke={strokeColor} strokeWidth="8"
            strokeDasharray={circumference} strokeDashoffset={offset}
            strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s ease, stroke 0.5s ease' }} />
        </svg>
        <span className="value" style={{ color: strokeColor }}>{pct}%</span>
      </div>

      {/* Candidate Info */}
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: '1px', marginBottom: '4px' }}>
          Identified Candidate
        </div>
        <div style={{ fontSize: '24px', fontWeight: 700, marginBottom: '8px' }}>
          {candidateId ? displayName : 'Analyzing...'}
        </div>
        <span className={`badge ${confidenceStatus === 'VERIFIED' ? 'badge-success' : confidenceStatus === 'HIGH_CONFIDENCE' ? 'badge-info' : confidenceStatus === 'PROBABLE' ? 'badge-warning' : 'badge-purple'}`}>
          {confidenceStatus === 'UNKNOWN' ? '● Gathering Evidence' : `● ${confidenceStatus.replace('_', ' ')}`}
        </span>
        {candidateId && (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
            Track ID: {candidateId} • Camera: {candidate?.camera_on ? '🟢 On' : '🔴 Off'}
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div style={{ display: 'flex', gap: 'var(--space-lg)', flexShrink: 0 }}>
        {candidateId && candidate && (
          <>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{candidate.answers_given || 0}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Answers</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{Math.round(candidate.total_speaking_time || 0)}s</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Speaking</div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

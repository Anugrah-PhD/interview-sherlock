import useMeetingStore from '../../stores/meetingStore'

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316']

export default function ParticipantList() {
  const participants = useMeetingStore((s) => s.participants)
  const candidateId = useMeetingStore((s) => s.candidateId)

  const getRoleLabel = (p) => {
    const cp = p.candidate_probability || 0
    const ip = p.interviewer_probability || 0
    const op = p.observer_probability || 0
    if (cp >= ip && cp >= op) return 'Candidate'
    if (ip >= cp && ip >= op) return 'Interviewer'
    return 'Observer'
  }

  const sorted = [...participants].sort((a, b) => (b.candidate_probability || 0) - (a.candidate_probability || 0))

  return (
    <div className="glass-card" style={{ maxHeight: 360, display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: 'var(--space-md)', color: 'var(--text-secondary)' }}>
        👥 Participants ({participants.length})
      </h3>

      {sorted.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
          <div className="icon">👤</div>
          <h3>No participants detected</h3>
          <p>Waiting for face detection results...</p>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {sorted.map((p, idx) => {
            const name = p.display_names?.[p.display_names.length - 1] || p.id
            const prob = Math.round((p.candidate_probability || 0) * 100)
            const isCandidate = p.id === candidateId
            const barColor = isCandidate ? 'var(--accent-emerald)' : prob > 50 ? 'var(--accent-blue)' : 'var(--text-muted)'

            return (
              <div key={p.id} className={`participant-item ${isCandidate ? 'is-candidate' : ''}`}>
                <div className="participant-avatar" style={{ background: COLORS[idx % COLORS.length] }}>
                  {name.charAt(0).toUpperCase()}
                </div>
                <div className="participant-info">
                  <div className="participant-name">{name} {isCandidate && '⭐'}</div>
                  <div className="participant-role">{getRoleLabel(p)} • {p.camera_on ? '📷' : '📷❌'}</div>
                  <div className="prob-bar-container" style={{ marginTop: '4px' }}>
                    <div className="prob-bar">
                      <div className="prob-bar-fill" style={{ width: `${prob}%`, background: barColor }} />
                    </div>
                    <span className="prob-bar-value" style={{ color: barColor }}>{prob}%</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

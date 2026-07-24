import useMeetingStore from '../../stores/meetingStore'

function formatTime(seconds) {
  if (!seconds && seconds !== 0) return '--:--'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function EvidenceTimeline() {
  const evidence = useMeetingStore((s) => s.evidence)

  return (
    <div className="glass-card" style={{ maxHeight: 400, display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: 'var(--space-md)', color: 'var(--text-secondary)' }}>
        📜 Evidence Timeline
      </h3>

      {evidence.length === 0 ? (
        <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
          <div className="icon">📋</div>
          <h3>No evidence yet</h3>
          <p>Evidence will appear as the system analyzes the meeting.</p>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {evidence.slice(0, 50).map((e, idx) => (
            <div key={e.id || idx} className="timeline-item">
              <span className="timeline-time">{formatTime(e.timestamp)}</span>
              <div className="timeline-content">
                <div className="timeline-desc">{e.description || e.type}</div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '2px' }}>
                  <span className="badge badge-info" style={{ fontSize: '10px' }}>{e.participant_id || e.participantId}</span>
                  {e.score_change !== undefined && e.score_change !== 0 && (
                    <span className={`timeline-score ${(e.score_change || e.scoreChange) > 0 ? 'positive' : 'negative'}`}>
                      {(e.score_change || e.scoreChange) > 0 ? '+' : ''}{Math.round((e.score_change || e.scoreChange) * 100)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

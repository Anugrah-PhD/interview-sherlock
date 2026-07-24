import useMeetingStore from '../../stores/meetingStore'

export default function ExplanationPanel() {
  const candidateId = useMeetingStore((s) => s.candidateId)
  const participants = useMeetingStore((s) => s.participants)
  const evidence = useMeetingStore((s) => s.evidence)
  const candidateNameHint = useMeetingStore((s) => s.candidateNameHint)

  const candidate = participants.find((p) => p.id === candidateId)
  const candidateEvidence = evidence.filter((e) => (e.participant_id || e.participantId) === candidateId)

  const positiveEvidence = candidateEvidence.filter((e) => (e.score_change || e.scoreChange || 0) > 0)
  const negativeEvidence = candidateEvidence.filter((e) => (e.score_change || e.scoreChange || 0) < 0)

  const displayName = candidate?.display_names?.[candidate.display_names.length - 1] || candidateId
  const nameMatches = candidateNameHint && displayName && candidateNameHint.toLowerCase() !== displayName.toLowerCase()

  return (
    <div className="glass-card" style={{ maxHeight: 360, display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: 'var(--space-md)', color: 'var(--text-secondary)' }}>
        🧠 Why This Candidate?
      </h3>

      {!candidateId ? (
        <div className="empty-state" style={{ padding: 'var(--space-lg)' }}>
          <div className="icon">🤔</div>
          <h3>Analyzing...</h3>
          <p>Explanation will appear once a candidate is identified.</p>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {/* Positive evidence */}
          {positiveEvidence.length > 0 && (
            <div style={{ marginBottom: 'var(--space-md)' }}>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '6px' }}>✓ Supporting Evidence</div>
              {positiveEvidence.slice(0, 8).map((e, i) => (
                <div key={i} style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '3px 0', display: 'flex', gap: '6px' }}>
                  <span style={{ color: 'var(--accent-emerald)' }}>✓</span>
                  <span>{e.description || e.type}</span>
                </div>
              ))}
            </div>
          )}

          {/* Warnings */}
          {(nameMatches || negativeEvidence.length > 0) && (
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '6px' }}>⚠ Uncertainties</div>
              {nameMatches && (
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '3px 0', display: 'flex', gap: '6px' }}>
                  <span style={{ color: 'var(--accent-amber)' }}>⚠</span>
                  <span>Display name "{displayName}" doesn't match expected "{candidateNameHint}"</span>
                </div>
              )}
              {negativeEvidence.slice(0, 4).map((e, i) => (
                <div key={i} style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '3px 0', display: 'flex', gap: '6px' }}>
                  <span style={{ color: 'var(--accent-amber)' }}>⚠</span>
                  <span>{e.description || e.type}</span>
                </div>
              ))}
            </div>
          )}

          {positiveEvidence.length === 0 && negativeEvidence.length === 0 && (
            <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              Collecting evidence... Confidence will build as the interview progresses.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

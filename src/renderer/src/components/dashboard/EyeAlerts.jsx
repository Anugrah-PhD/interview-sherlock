import useMeetingStore from '../../stores/meetingStore'

export default function EyeAlerts() {
  const eyeAlerts = useMeetingStore((s) => s.eyeAlerts)
  const gazeData = useMeetingStore((s) => s.gazeData)

  const getAlertLabel = (type) => {
    switch (type) {
      case 'READING_SCREEN': return 'Reading from another screen'
      case 'PHONE_LOOK': return 'Looking down (phone/paper)'
      case 'FREQUENT_AWAY': return 'Frequent gaze shifts'
      case 'EXTERNAL_HELP': return 'External assistance suspected'
      default: return type
    }
  }

  const getDirectionStyle = (dir) => {
    const colors = { center: 'var(--accent-emerald)', left: 'var(--accent-amber)', right: 'var(--accent-amber)', down: 'var(--accent-red)' }
    return { color: colors[dir] || 'var(--text-muted)', fontWeight: 600 }
  }

  return (
    <div className="glass-card" style={{ maxHeight: 320, display: 'flex', flexDirection: 'column' }}>
      <h3 style={{ fontSize: '13px', fontWeight: 600, marginBottom: 'var(--space-md)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        Eye Tracking
      </h3>

      {/* Live gaze indicator */}
      {gazeData.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', marginBottom: 'var(--space-md)', flexWrap: 'wrap' }}>
          {gazeData.map((g, i) => (
            <div key={i} style={{ padding: '6px 12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-tertiary)', border: `1px solid ${g.direction === 'center' ? 'var(--accent-emerald)' : g.direction === 'down' ? 'var(--accent-red)' : 'var(--accent-amber)'}`, fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '14px' }}>{g.direction === 'center' ? '●' : g.direction === 'left' ? '◄' : g.direction === 'right' ? '►' : '▼'}</span>
              <span style={getDirectionStyle(g.direction)}>
                {g.direction.toUpperCase()}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Alerts list */}
      {eyeAlerts.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 'var(--space-md)', color: 'var(--text-muted)', fontSize: '13px' }}>
          <p>Monitoring active. No alerts yet.</p>
        </div>
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {eyeAlerts.slice(0, 20).map((alert, idx) => (
            <div key={idx} style={{
              padding: '8px 12px', borderRadius: 'var(--radius-sm)',
              borderLeft: `3px solid ${alert.severity === 'high' ? 'var(--accent-red)' : 'var(--accent-amber)'}`,
              background: alert.severity === 'high' ? 'rgba(239,68,68,0.06)' : 'rgba(245,158,11,0.06)'
            }}>
              <div style={{ fontSize: '13px', fontWeight: 500 }}>
                {getAlertLabel(alert.alertType || alert.alert_type)}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', gap: '8px' }}>
                <span>{alert.participantId || alert.participant_id}</span>
                {alert.duration > 0 && <span>{alert.duration.toFixed(1)}s</span>}
                <span style={{
                  padding: '1px 6px', borderRadius: '3px', fontSize: '10px',
                  background: alert.severity === 'high' ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)',
                  color: alert.severity === 'high' ? 'var(--accent-red)' : 'var(--accent-amber)'
                }}>{alert.severity}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

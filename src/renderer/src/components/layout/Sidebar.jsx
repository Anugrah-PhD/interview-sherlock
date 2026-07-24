import useMeetingStore from '../../stores/meetingStore'

export default function Sidebar() {
  const currentPage = useMeetingStore((s) => s.currentPage)
  const setCurrentPage = useMeetingStore((s) => s.setCurrentPage)
  const meetingStatus = useMeetingStore((s) => s.meetingStatus)
  const pythonRunning = useMeetingStore((s) => s.pythonRunning)

  const navItems = [
    { id: 'setup', label: 'New Meeting', icon: '🎯' },
    { id: 'history', label: 'Meeting History', icon: '📁' },
    { id: 'settings', label: 'Settings', icon: '⚙️' }
  ]

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="icon">🔍</span>
        <h1>Sherlock AI</h1>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {navItems.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
            onClick={() => setCurrentPage(item.id)}
          >
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 0' }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: pythonRunning ? 'var(--accent-emerald)' : 'var(--accent-red)', boxShadow: pythonRunning ? 'var(--shadow-glow-emerald)' : 'none' }} />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            AI Backend {pythonRunning ? 'Online' : 'Offline'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0' }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: meetingStatus === 'active' ? 'var(--accent-emerald)' : meetingStatus === 'paused' ? 'var(--accent-amber)' : 'var(--text-muted)' }} />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {meetingStatus === 'active' ? '● Recording' : meetingStatus === 'paused' ? '● Paused' : 'No Active Meeting'}
          </span>
        </div>
      </div>
    </aside>
  )
}

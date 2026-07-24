import './assets/main.css'
import { useEffect } from 'react'
import useMeetingStore from './stores/meetingStore'
import Sidebar from './components/layout/Sidebar'
import MeetingSetup from './components/meeting/MeetingSetup'
import Dashboard from './components/dashboard/Dashboard'
import SettingsPanel from './components/settings/SettingsPanel'
import MeetingHistory from './components/history/MeetingHistory'

function App() {
  const currentPage = useMeetingStore((s) => s.currentPage)
  const setPythonRunning = useMeetingStore((s) => s.setPythonRunning)
  const handleMeetingUpdate = useMeetingStore((s) => s.handleMeetingUpdate)
  const loadMeetingState = useMeetingStore((s) => s.loadMeetingState)

  useEffect(() => {
    // Listen for Python backend status
    const unsubPython = window.sherlock?.on?.pythonStatus?.((data) => {
      setPythonRunning(data.running)
    })

    // Listen for real-time meeting updates
    const unsubMeeting = window.sherlock?.on?.meetingUpdate?.((data) => {
      handleMeetingUpdate(data)
    })

    // Check for existing active meeting
    window.sherlock?.meeting?.getCurrent?.().then((data) => {
      if (data) loadMeetingState(data)
    })

    // Check Python status
    window.sherlock?.meeting?.getPythonStatus?.().then((data) => {
      if (data) setPythonRunning(data.running)
    })

    return () => {
      unsubPython?.()
      unsubMeeting?.()
    }
  }, [])

  const renderPage = () => {
    switch (currentPage) {
      case 'setup': return <MeetingSetup />
      case 'dashboard': return <Dashboard />
      case 'settings': return <SettingsPanel />
      case 'history': return <MeetingHistory />
      default: return <MeetingSetup />
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        {renderPage()}
      </main>
    </div>
  )
}

export default App

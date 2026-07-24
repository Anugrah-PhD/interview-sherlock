import { useState, useEffect } from 'react'

/**
 * Convert a local file path to a sherlock-file:// URL.
 * This protocol is registered in the main process to serve local files.
 */
function fileUrl(filePath) {
  if (!filePath) return null
  return `sherlock-file://media${filePath}`
}

export default function MeetingHistory() {
  const [meetings, setMeetings] = useState([])
  const [details, setDetails] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [activeTab, setActiveTab] = useState('report')
  const [recordingPath, setRecordingPath] = useState(null)

  useEffect(() => { loadMeetings() }, [])

  useEffect(() => {
    const unsub = window.sherlock?.on?.reportStatus?.((data) => {
      if (data.status === 'completed' && data.meetingId === selectedId) loadDetails(selectedId)
    })
    return () => unsub?.()
  }, [selectedId])

  const loadMeetings = async () => {
    setLoading(true)
    setMeetings(await window.sherlock?.meeting?.getAllMeetings?.() || [])
    setLoading(false)
  }

  const loadDetails = async (id) => {
    setSelectedId(id)
    setActiveTab('report')
    const d = await window.sherlock?.meeting?.getMeetingDetails?.(id)
    setDetails(d)
    setRecordingPath(await window.sherlock?.meeting?.getRecordingPath?.(id))
  }

  const handleDelete = async (id) => {
    await window.sherlock?.meeting?.deleteMeeting?.(id)
    setConfirmDelete(null)
    if (selectedId === id) { setSelectedId(null); setDetails(null) }
    loadMeetings()
  }

  const fmt = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '--'
  const dur = (s, e) => { if (!s||!e) return '--'; const m = Math.floor((new Date(e)-new Date(s))/60000); return m > 0 ? `${m} min` : '< 1 min' }
  const fmtTs = (s) => { if (!s||s<0) return '0:00'; const m=Math.floor(s/60); const sec=Math.floor(s%60); return `${m}:${sec.toString().padStart(2,'0')}` }

  const tabs = [
    { id:'report', label:'Report' },
    { id:'replay', label:'Replay' },
    { id:'timeline', label:'Timeline' },
    { id:'participants', label:'Participants' },
    { id:'transcripts', label:'Transcripts' },
    { id:'cheating', label:'Cheating Evidence' },
  ]

  return (
    <div className="animate-fade-in" style={{ maxWidth:1200, margin:'0 auto' }}>
      <div className="page-header"><h2>Meeting History</h2><p>Review past meetings, forensic reports, and cheating evidence.</p></div>
      <div style={{ display:'grid', gridTemplateColumns:'300px 1fr', gap:'var(--space-lg)' }}>
        {/* Sidebar */}
        <div className="glass-card" style={{ maxHeight:'calc(100vh - 160px)', display:'flex', flexDirection:'column' }}>
          <h3 style={sectionTitle}>Past Meetings ({meetings.length})</h3>
          {loading ? <p style={{color:'var(--text-muted)',fontSize:'13px'}}>Loading...</p> : meetings.length === 0 ? (
            <EmptyMsg>No meetings recorded yet.</EmptyMsg>
          ) : (
            <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', gap:'4px' }}>
              {meetings.map((m) => (
                <div key={m.id} style={{ position:'relative' }}>
                  <div onClick={() => loadDetails(m.id)} style={{
                    padding:'10px 12px', borderRadius:'var(--radius-sm)', cursor:'pointer',
                    border: selectedId===m.id ? '1px solid var(--accent-blue)' : '1px solid var(--border-default)',
                    background: selectedId===m.id ? 'rgba(59,130,246,0.08)' : 'var(--bg-tertiary)',
                  }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'2px' }}>
                      <span style={{ fontSize:'13px', fontWeight:600 }}>{m.candidate_name_hint || 'Unknown'}</span>
                      <button onClick={(e) => {e.stopPropagation(); setConfirmDelete(m.id)}} style={{ background:'none', border:'none', cursor:'pointer', opacity:0.3, fontSize:'11px', color:'var(--text-muted)' }}>&#10005;</button>
                    </div>
                    <div style={{ fontSize:'11px', color:'var(--text-muted)' }}>{fmt(m.started_at)} &middot; {dur(m.started_at, m.ended_at)}</div>
                  </div>
                  {confirmDelete === m.id && (
                    <div style={{ position:'absolute', inset:0, borderRadius:'var(--radius-sm)', background:'rgba(239,68,68,0.95)', display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', zIndex:10 }}>
                      <span style={{ fontSize:'12px', color:'white' }}>Delete?</span>
                      <button onClick={() => handleDelete(m.id)} style={confirmBtn}>Yes</button>
                      <button onClick={() => setConfirmDelete(null)} style={{...confirmBtn, background:'transparent', border:'1px solid white'}}>No</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detail */}
        {!details ? (
          <div className="glass-card" style={{ display:'flex', alignItems:'center', justifyContent:'center', minHeight:400, color:'var(--text-muted)' }}>
            <p>Select a meeting to view its report.</p>
          </div>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:'var(--space-md)' }}>
            <div className="glass-card">
              <h3 style={{ fontSize:'15px', fontWeight:600, marginBottom:'var(--space-sm)' }}>{details.meeting?.candidate_name_hint || 'Meeting'} &mdash; {fmt(details.meeting?.started_at)}</h3>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:'var(--space-md)', marginBottom:'var(--space-md)' }}>
                {[
                  { val:details.participants?.length||0, label:'Participants', color:'var(--accent-blue)' },
                  { val:details.evidence?.length||0, label:'Evidence', color:'var(--accent-emerald)' },
                  { val:details.eyeAlerts?.length||0, label:'Alerts', color:'var(--accent-red)' },
                  { val:details.transcripts?.length||0, label:'Transcripts', color:'var(--accent-purple)' },
                ].map((s,i) => (
                  <div key={i} style={{textAlign:'center'}}>
                    <div style={{ fontSize:'22px', fontWeight:700, fontFamily:'var(--font-mono)', color:s.color }}>{s.val}</div>
                    <div style={{ fontSize:'11px', color:'var(--text-muted)' }}>{s.label}</div>
                  </div>
                ))}
              </div>
              <div style={{ display:'flex', gap:'2px', borderBottom:'1px solid var(--border-default)' }}>
                {tabs.map(t => (
                  <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
                    padding:'8px 14px', fontSize:'12px', fontWeight:activeTab===t.id?600:400, cursor:'pointer',
                    background:'none', border:'none', borderBottom: activeTab===t.id ? '2px solid var(--accent-blue)' : '2px solid transparent',
                    color: activeTab===t.id ? 'var(--text-primary)' : 'var(--text-muted)',
                  }}>{t.label}</button>
                ))}
              </div>
            </div>

            <div className="glass-card" style={{ flex:1, maxHeight:'calc(100vh - 360px)', overflowY:'auto' }}>
              {activeTab === 'report' && <ReportTab report={details.report} />}
              {activeTab === 'replay' && <ReplayTab recordingPath={recordingPath} />}
              {activeTab === 'timeline' && <TimelineTab details={details} fmtTs={fmtTs} />}
              {activeTab === 'participants' && <ParticipantsTab participants={details.participants} />}
              {activeTab === 'transcripts' && <TranscriptsTab transcripts={details.transcripts} report={details.report} fmtTs={fmtTs} />}
              {activeTab === 'cheating' && <CheatingTab eyeAlerts={details.eyeAlerts} screenshots={details.screenshots} />}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Tab Components ── */

function ReportTab({ report }) {
  if (!report) return <EmptyMsg>Report is being generated...</EmptyMsg>
  if (report.status === 'generating') return <EmptyMsg>Generating report...</EmptyMsg>
  if (report.status === 'failed') return <EmptyMsg>Report generation failed. Check API key.</EmptyMsg>

  const cheating = report.cheating_assessment || {}
  const plagiarism = report.ai_plagiarism_details || {}
  const vc = report.candidate_verdict?.includes('CLEAN') ? 'var(--accent-emerald)' : report.candidate_verdict?.includes('CHEAT') ? 'var(--accent-red)' : 'var(--accent-amber)'

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'var(--space-lg)' }}>
      <div style={{ padding:'16px', borderRadius:'var(--radius-md)', background:`${vc}11`, border:`1px solid ${vc}` }}>
        <div style={{ fontSize:'11px', fontWeight:600, textTransform:'uppercase', color:'var(--text-muted)', marginBottom:'4px' }}>Verdict</div>
        <div style={{ fontSize:'16px', fontWeight:700 }}>{report.candidate_verdict || 'Pending'}</div>
      </div>
      <Section title="Summary"><p style={textBlock}>{report.summary || 'No summary.'}</p></Section>
      <Section title="AI Plagiarism Analysis">
        <div style={{ display:'flex', alignItems:'center', gap:'12px', marginBottom:'12px' }}>
          <div style={{ fontSize:'28px', fontWeight:700, fontFamily:'var(--font-mono)', color: report.ai_plagiarism_score > 0.6 ? 'var(--accent-red)' : report.ai_plagiarism_score > 0.3 ? 'var(--accent-amber)' : 'var(--accent-emerald)' }}>{Math.round((report.ai_plagiarism_score||0)*100)}%</div>
          <div><div style={{ fontSize:'13px', fontWeight:600 }}>{plagiarism.verdict || 'N/A'}</div><div style={{ fontSize:'11px', color:'var(--text-muted)' }}>AI Content Probability</div></div>
        </div>
        {plagiarism.reasons?.length > 0 && <ul style={listStyle}>{plagiarism.reasons.map((r,i) => <li key={i}>{r}</li>)}</ul>}
      </Section>
      <Section title="Cheating Assessment">
        <p style={{ fontSize:'13px' }}>Risk: <strong style={{ color: cheating.overallRisk === 'HIGH' ? 'var(--accent-red)' : cheating.overallRisk === 'MEDIUM' ? 'var(--accent-amber)' : 'var(--accent-emerald)' }}>{cheating.overallRisk || 'N/A'}</strong></p>
        {cheating.suspiciousPatterns?.length > 0 && <ul style={listStyle}>{cheating.suspiciousPatterns.map((p,i) => <li key={i}>{p}</li>)}</ul>}
      </Section>
    </div>
  )
}

function ReplayTab({ recordingPath }) {
  if (!recordingPath) return <EmptyMsg>No recording available. Recording starts automatically on new meetings.</EmptyMsg>

  const videoSrc = fileUrl(recordingPath)

  return (
    <Section title="Meeting Replay">
      <video
        controls
        autoPlay={false}
        style={{ width:'100%', borderRadius:'var(--radius-md)', background:'#000', maxHeight: 500 }}
        src={videoSrc}
      />
      <p style={{ fontSize:'11px', color:'var(--text-muted)', marginTop:'8px' }}>
        {recordingPath}
      </p>
    </Section>
  )
}

function TimelineTab({ details, fmtTs }) {
  const st = details.meeting?.started_at ? new Date(details.meeting.started_at).getTime()/1000 : 0

  // Merge evidence, alerts, and screenshots into unified timeline
  const items = []
  for (const e of (details.evidence||[])) {
    items.push({ time:e.timestamp||0, rel:(e.timestamp||0)-st, type:'evidence', title:e.description||e.type })
  }
  for (const a of (details.eyeAlerts||[])) {
    items.push({ time:a.timestamp||0, rel:(a.timestamp||0)-st, type:'alert', title:`${a.alert_type} (${a.severity})`, severity:a.severity, screenshot:a.screenshot_path, duration:a.duration })
  }
  for (const s of (details.screenshots||[])) {
    items.push({ time:s.timestamp||0, rel:(s.timestamp||0)-st, type:'screenshot', title:s.description || s.type, screenshot:s.file_path })
  }
  items.sort((a,b) => a.time - b.time)

  // Deduplicate by combining items within 2 seconds
  const deduped = []
  for (const item of items) {
    const last = deduped[deduped.length - 1]
    if (last && Math.abs(item.time - last.time) < 2 && item.type === last.type) continue
    deduped.push(item)
  }

  if (!deduped.length) return <EmptyMsg>No events recorded.</EmptyMsg>

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'4px' }}>
      {deduped.map((item,i) => (
        <div key={i} style={{ display:'flex', gap:'12px', padding:'10px 12px', borderRadius:'var(--radius-sm)', background: item.type==='alert' ? 'rgba(239,68,68,0.06)' : 'var(--bg-tertiary)', borderLeft:`3px solid ${item.type==='alert'?'var(--accent-red)':item.type==='screenshot'?'var(--accent-purple)':'var(--accent-blue)'}` }}>
          <div style={{ minWidth:50, fontFamily:'var(--font-mono)', fontSize:'12px', color:'var(--accent-blue)', fontWeight:600 }}>{fmtTs(item.rel)}</div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:'13px', fontWeight:500 }}>{item.title}</div>
            {item.duration > 0 && <div style={{ fontSize:'11px', color:'var(--text-muted)' }}>Duration: {item.duration.toFixed(1)}s</div>}
            {item.screenshot && <img src={fileUrl(item.screenshot)} alt="Evidence" style={evidenceImg} onError={(e) => e.target.style.display='none'} />}
          </div>
        </div>
      ))}
    </div>
  )
}

function ParticipantsTab({ participants }) {
  if (!participants?.length) return <EmptyMsg>No participants detected.</EmptyMsg>
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
      {participants.map((p,i) => {
        const names = p.display_names||[]; const name = names[0] || p.id; const prob = Math.round((p.candidate_probability||0)*100)
        return (
          <div key={i} style={{ display:'flex', alignItems:'center', gap:'12px', padding:'12px', borderRadius:'var(--radius-sm)', background:'var(--bg-tertiary)' }}>
            <div style={{ width:40, height:40, borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', background:prob>50?'var(--accent-blue)':'var(--bg-secondary)', color:'white', fontWeight:600, fontSize:'15px' }}>{name.charAt(0).toUpperCase()}</div>
            <div style={{ flex:1 }}><div style={{ fontSize:'14px', fontWeight:600 }}>{name}</div></div>
            <div style={{ textAlign:'right' }}>
              <div style={{ fontSize:'18px', fontWeight:700, fontFamily:'var(--font-mono)', color:prob>70?'var(--accent-emerald)':prob>40?'var(--accent-amber)':'var(--text-muted)' }}>{prob}%</div>
              <div style={{ fontSize:'11px', color:'var(--text-muted)' }}>Candidate</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TranscriptsTab({ transcripts, report, fmtTs }) {
  const plag = report?.ai_plagiarism_details || {}
  return (
    <div>
      {plag.verdict && (
        <div style={{ padding:'12px', borderRadius:'var(--radius-sm)', marginBottom:'12px', background:plag.score>0.5?'rgba(239,68,68,0.06)':'rgba(16,185,129,0.06)', border:`1px solid ${plag.score>0.5?'var(--accent-red)':'var(--accent-emerald)'}` }}>
          <span style={{ fontSize:'12px', fontWeight:600 }}>AI Detection: {plag.verdict}</span>
          <span style={{ fontSize:'12px', color:'var(--text-muted)', marginLeft:'8px' }}>({Math.round((plag.score||0)*100)}%)</span>
        </div>
      )}
      {!transcripts?.length ? <EmptyMsg>No transcripts recorded. Make sure audio is playing through speakers during the meeting.</EmptyMsg> : (
        <div style={{ display:'flex', flexDirection:'column', gap:'4px' }}>
          {transcripts.map((t,i) => (
            <div key={i} style={{ display:'flex', gap:'12px', padding:'8px 12px', borderRadius:'var(--radius-sm)', background:'var(--bg-tertiary)' }}>
              <div style={{ minWidth:50, fontFamily:'var(--font-mono)', fontSize:'11px', color:'var(--accent-blue)', fontWeight:600 }}>{fmtTs(t.start_time)}</div>
              <div style={{ fontSize:'13px', color:'var(--text-secondary)', lineHeight:1.5 }}>{t.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CheatingTab({ eyeAlerts, screenshots }) {
  const allShots = screenshots || []
  if (!eyeAlerts?.length && !allShots.length) return <EmptyMsg>No cheating evidence detected.</EmptyMsg>
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'var(--space-md)' }}>
      {eyeAlerts?.length > 0 && (
        <Section title={`Eye Tracking Alerts (${eyeAlerts.length})`}>
          <div style={{ display:'flex', flexDirection:'column', gap:'6px' }}>
            {eyeAlerts.map((a,i) => (
              <div key={i} style={{ padding:'10px 12px', borderRadius:'var(--radius-sm)', background:a.severity==='high'?'rgba(239,68,68,0.06)':'rgba(245,158,11,0.06)', borderLeft:`3px solid ${a.severity==='high'?'var(--accent-red)':'var(--accent-amber)'}` }}>
                <div style={{ display:'flex', justifyContent:'space-between' }}>
                  <span style={{ fontSize:'13px', fontWeight:500 }}>{alertLabel(a.alert_type)}</span>
                  <span style={{ fontSize:'11px', padding:'2px 8px', borderRadius:'3px', background:a.severity==='high'?'rgba(239,68,68,0.15)':'rgba(245,158,11,0.15)', color:a.severity==='high'?'var(--accent-red)':'var(--accent-amber)' }}>{a.severity}</span>
                </div>
                <div style={{ fontSize:'11px', color:'var(--text-muted)', marginTop:'4px' }}>Duration: {(a.duration||0).toFixed(1)}s</div>
                {a.screenshot_path && <img src={fileUrl(a.screenshot_path)} alt="Evidence" style={evidenceImg} onError={(e) => e.target.style.display='none'} />}
              </div>
            ))}
          </div>
        </Section>
      )}
      {allShots.length > 0 && (
        <Section title={`Evidence Screenshots (${allShots.length})`}>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:'8px' }}>
            {allShots.map((s,i) => (
              <div key={i} style={{ borderRadius:'var(--radius-sm)', overflow:'hidden', border:'1px solid var(--border-default)' }}>
                <img src={fileUrl(s.file_path)} alt={s.description} style={{ width:'100%', display:'block' }} onError={(e) => e.target.style.display='none'} />
                <div style={{ padding:'6px 8px', fontSize:'11px', color:'var(--text-muted)', background:'var(--bg-tertiary)' }}>{s.description}</div>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

/* ── Shared ── */

function alertLabel(type) {
  const map = { READING_SCREEN:'Reading from screen', PHONE_LOOK:'Looking at phone/paper', FREQUENT_AWAY:'Frequent gaze shifts' }
  return map[type] || type
}

function Section({ title, children }) {
  return <div style={{ marginBottom:'var(--space-sm)' }}><h4 style={sectionTitle}>{title}</h4>{children}</div>
}

function EmptyMsg({ children }) {
  return <div style={{ textAlign:'center', padding:'var(--space-xl)', color:'var(--text-muted)', fontSize:'13px' }}><p>{children}</p></div>
}

const sectionTitle = { fontSize:'13px', fontWeight:600, color:'var(--text-secondary)', marginBottom:'10px', textTransform:'uppercase', letterSpacing:'0.5px' }
const textBlock = { fontSize:'13px', lineHeight:1.7, color:'var(--text-secondary)', whiteSpace:'pre-wrap' }
const listStyle = { fontSize:'12px', color:'var(--text-secondary)', paddingLeft:'16px', margin:0 }
const evidenceImg = { marginTop:'6px', maxWidth:'100%', maxHeight:250, borderRadius:'var(--radius-sm)', border:'1px solid var(--border-default)' }
const confirmBtn = { background:'white', color:'#ef4444', fontSize:'11px', padding:'3px 10px', border:'none', borderRadius:'4px', cursor:'pointer' }

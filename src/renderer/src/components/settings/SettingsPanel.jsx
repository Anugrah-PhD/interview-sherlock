import { useState, useEffect } from 'react'

export default function SettingsPanel() {
  const [settings, setSettings] = useState({})
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    window.sherlock?.settings?.getAll?.().then((s) => {
      if (s) setSettings(s)
    })
  }, [])

  const updateSetting = async (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
    await window.sherlock?.settings?.set?.(key, value)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const resetSetting = async (key) => {
    const result = await window.sherlock?.settings?.reset?.(key)
    if (result) setSettings((prev) => ({ ...prev, [key]: result.value }))
  }

  return (
    <div className="animate-fade-in" style={{ maxWidth: 900, margin: '0 auto' }}>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>⚙️ Settings</h2>
            <p>Configure AI models, providers, and detection parameters. UI settings override .env defaults.</p>
          </div>
          {saved && <span className="badge badge-success animate-fade-in">✓ Saved</span>}
        </div>
      </div>

      <div className="settings-grid">
        {/* LLM Provider */}
        <div className="glass-card settings-section">
          <h3>🤖 LLM Provider</h3>
          <div className="form-group">
            <label className="label">Provider</label>
            <select className="select" value={settings.LLM_PROVIDER || 'openrouter'} onChange={(e) => updateSetting('LLM_PROVIDER', e.target.value)}>
              <option value="openrouter">OpenRouter (Cloud)</option>
              <option value="ollama">Ollama (Local)</option>
            </select>
          </div>

          {(settings.LLM_PROVIDER || 'openrouter') === 'openrouter' ? (
            <>
              <div className="form-group">
                <label className="label">API Key</label>
                <input className="input" type="password" value={settings.OPENROUTER_API_KEY || ''} onChange={(e) => updateSetting('OPENROUTER_API_KEY', e.target.value)} placeholder="sk-or-v1-..." />
              </div>
              <div className="form-group">
                <label className="label">Model</label>
                <select className="select" value={settings.OPENROUTER_MODEL || 'anthropic/claude-sonnet-4'} onChange={(e) => updateSetting('OPENROUTER_MODEL', e.target.value)}>
                  <option value="anthropic/claude-sonnet-4">Claude Sonnet 4</option>
                  <option value="anthropic/claude-3.5-sonnet">Claude 3.5 Sonnet</option>
                  <option value="openai/gpt-4o">GPT-4o</option>
                  <option value="openai/gpt-4o-mini">GPT-4o Mini</option>
                  <option value="google/gemini-2.5-flash">Gemini 2.5 Flash</option>
                  <option value="meta-llama/llama-3.1-70b-instruct">Llama 3.1 70B</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="form-group">
                <label className="label">Ollama URL</label>
                <input className="input" value={settings.OLLAMA_BASE_URL || 'http://localhost:11434'} onChange={(e) => updateSetting('OLLAMA_BASE_URL', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">Model</label>
                <input className="input" value={settings.OLLAMA_MODEL || 'llama3.1:8b'} onChange={(e) => updateSetting('OLLAMA_MODEL', e.target.value)} placeholder="e.g. llama3.1:8b" />
              </div>
            </>
          )}
        </div>

        {/* Speech Recognition */}
        <div className="glass-card settings-section">
          <h3>🎤 Speech Recognition</h3>
          <div className="form-group">
            <label className="label">Whisper Model Size</label>
            <select className="select" value={settings.WHISPER_MODEL_SIZE || 'small'} onChange={(e) => updateSetting('WHISPER_MODEL_SIZE', e.target.value)}>
              <option value="tiny">Tiny (fastest, lowest accuracy)</option>
              <option value="base">Base</option>
              <option value="small">Small (recommended)</option>
              <option value="medium">Medium</option>
              <option value="large">Large (slowest, highest accuracy)</option>
            </select>
          </div>
          <div className="form-group">
            <label className="label">Face Detection Model</label>
            <select className="select" value={settings.FACE_DETECTION_MODEL || 'buffalo_l'} onChange={(e) => updateSetting('FACE_DETECTION_MODEL', e.target.value)}>
              <option value="buffalo_l">Buffalo Large (recommended)</option>
              <option value="buffalo_s">Buffalo Small (faster)</option>
              <option value="antelopev2">Antelope V2 (highest accuracy)</option>
            </select>
          </div>
        </div>

        {/* Capture Settings */}
        <div className="glass-card settings-section">
          <h3>📸 Capture</h3>
          <div className="form-group">
            <label className="label">Slow Pipeline FPS (OCR, layout detection)</label>
            <select className="select" value={settings.CAPTURE_FPS || 3} onChange={(e) => updateSetting('CAPTURE_FPS', e.target.value)}>
              {[1, 2, 3, 5].map((v) => <option key={v} value={v}>{v} FPS</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="label">Fast Pipeline FPS (lip/eye tracking)</label>
            <select className="select" value={settings.FAST_CAPTURE_FPS || 15} onChange={(e) => updateSetting('FAST_CAPTURE_FPS', e.target.value)}>
              {[10, 15, 20, 25].map((v) => <option key={v} value={v}>{v} FPS</option>)}
            </select>
          </div>
        </div>

        {/* Eye Tracking */}
        <div className="glass-card settings-section">
          <h3>👁️ Eye Tracking</h3>
          <div className="form-group">
            <label className="label">Enable Eye Tracking</label>
            <div className="toggle-container">
              <div className={`toggle ${settings.EYE_TRACKING_ENABLED !== false && settings.EYE_TRACKING_ENABLED !== 'false' ? 'active' : ''}`}
                onClick={() => updateSetting('EYE_TRACKING_ENABLED', !(settings.EYE_TRACKING_ENABLED !== false && settings.EYE_TRACKING_ENABLED !== 'false'))} />
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {settings.EYE_TRACKING_ENABLED !== false && settings.EYE_TRACKING_ENABLED !== 'false' ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </div>
          <div className="form-group">
            <label className="label">Suspicious Threshold</label>
            <input className="input" type="number" step="0.05" min="0.3" max="0.95"
              value={settings.EYE_SUSPICIOUS_THRESHOLD || 0.7}
              onChange={(e) => updateSetting('EYE_SUSPICIOUS_THRESHOLD', e.target.value)} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Ratio of off-screen gaze time that triggers an alert</span>
          </div>

          <h3 style={{ marginTop: 'var(--space-md)' }}>🎯 Confidence Thresholds</h3>
          <div className="form-group">
            <label className="label">Probable ({'>'}= this %)</label>
            <input className="input" type="number" step="0.05" min="0.3" max="0.9"
              value={settings.CONFIDENCE_THRESHOLD_PROBABLE || 0.5}
              onChange={(e) => updateSetting('CONFIDENCE_THRESHOLD_PROBABLE', e.target.value)} />
          </div>
          <div className="form-group">
            <label className="label">High Confidence ({'>'}= this %)</label>
            <input className="input" type="number" step="0.05" min="0.5" max="0.95"
              value={settings.CONFIDENCE_THRESHOLD_HIGH || 0.75}
              onChange={(e) => updateSetting('CONFIDENCE_THRESHOLD_HIGH', e.target.value)} />
          </div>
        </div>
      </div>
    </div>
  )
}

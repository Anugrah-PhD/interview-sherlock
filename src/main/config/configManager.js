/**
 * ============================================
 * SHERLOCK AI - Configuration Manager
 * ============================================
 * Centralized configuration system with priority:
 * UI Settings (SQLite) > .env file > hardcoded defaults
 *
 * All modules import config from here. Never read
 * .env directly in other files.
 * ============================================
 */

import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { app } from 'electron'

// ── Hardcoded defaults (lowest priority) ────────────────────────
const DEFAULTS = {
  // LLM Provider
  LLM_PROVIDER: 'openrouter',
  OPENROUTER_API_KEY: '',
  OPENROUTER_MODEL: 'anthropic/claude-sonnet-4',
  OLLAMA_BASE_URL: 'http://localhost:11434',
  OLLAMA_MODEL: 'llama3.1:8b',

  // Speech Recognition
  WHISPER_MODEL_SIZE: 'small',

  // Face Detection
  FACE_DETECTION_MODEL: 'buffalo_l',

  // OCR
  OCR_LANGUAGE: 'en',

  // Capture
  CAPTURE_FPS: 3,
  FAST_CAPTURE_FPS: 15,

  // Confidence Thresholds
  CONFIDENCE_THRESHOLD_PROBABLE: 0.5,
  CONFIDENCE_THRESHOLD_HIGH: 0.75,
  CONFIDENCE_THRESHOLD_VERIFIED: 0.9,

  // Eye Tracking
  EYE_TRACKING_ENABLED: true,
  EYE_SUSPICIOUS_THRESHOLD: 0.7,

  // Python Backend
  PYTHON_BACKEND_PORT: 8765,
  PYTHON_BACKEND_HOST: '127.0.0.1'
}

// ── Parse .env file ─────────────────────────────────────────────
function parseEnvFile() {
  const envPaths = [
    join(process.cwd(), '.env'),
    join(app?.getAppPath?.() || process.cwd(), '.env')
  ]

  for (const envPath of envPaths) {
    if (existsSync(envPath)) {
      const content = readFileSync(envPath, 'utf-8')
      const parsed = {}

      for (const line of content.split('\n')) {
        const trimmed = line.trim()
        // Skip comments and empty lines
        if (!trimmed || trimmed.startsWith('#')) continue

        const eqIndex = trimmed.indexOf('=')
        if (eqIndex === -1) continue

        const key = trimmed.slice(0, eqIndex).trim()
        let value = trimmed.slice(eqIndex + 1).trim()

        // Remove surrounding quotes
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1)
        }

        parsed[key] = value
      }

      return parsed
    }
  }

  return {}
}

// ── Type coercion helpers ───────────────────────────────────────
function coerceValue(value, defaultValue) {
  if (value === undefined || value === null || value === '') {
    return defaultValue
  }

  if (typeof defaultValue === 'number') {
    const num = Number(value)
    return isNaN(num) ? defaultValue : num
  }

  if (typeof defaultValue === 'boolean') {
    if (value === 'true' || value === '1' || value === true) return true
    if (value === 'false' || value === '0' || value === false) return false
    return defaultValue
  }

  return String(value)
}

// ── Main Config Class ───────────────────────────────────────────
class ConfigManager {
  constructor() {
    this._envValues = {}
    this._uiOverrides = {}
    this._dbGetter = null // Will be set when DB is ready
  }

  /**
   * Initialize config by loading .env file.
   * Called once during app startup.
   */
  initialize() {
    this._envValues = parseEnvFile()
  }

  /**
   * Connect to database for UI overrides.
   * Called after DB initialization.
   * @param {Function} getter - function(key) => value from settings table
   */
  connectDatabase(getter) {
    this._dbGetter = getter
  }

  /**
   * Set a UI override (saved to SQLite via IPC).
   * @param {string} key - Setting key
   * @param {*} value - Setting value
   */
  setUIOverride(key, value) {
    this._uiOverrides[key] = value
  }

  /**
   * Get a configuration value with priority resolution:
   * UI Override > .env > Default
   *
   * @param {string} key - Config key (e.g., 'LLM_PROVIDER')
   * @returns {*} Resolved value
   */
  get(key) {
    const defaultVal = DEFAULTS[key]

    // Priority 1: UI overrides (in-memory cache of SQLite settings)
    if (this._uiOverrides[key] !== undefined) {
      return coerceValue(this._uiOverrides[key], defaultVal)
    }

    // Priority 2: Database stored UI settings
    if (this._dbGetter) {
      try {
        const dbVal = this._dbGetter(key)
        if (dbVal !== undefined && dbVal !== null) {
          return coerceValue(dbVal, defaultVal)
        }
      } catch {
        // DB not ready yet, fall through
      }
    }

    // Priority 3: .env file
    if (this._envValues[key] !== undefined) {
      return coerceValue(this._envValues[key], defaultVal)
    }

    // Priority 4: Hardcoded default
    return defaultVal
  }

  /**
   * Get all config values as a flat object.
   * Useful for sending to renderer.
   */
  getAll() {
    const result = {}
    for (const key of Object.keys(DEFAULTS)) {
      result[key] = this.get(key)
    }
    return result
  }

  /**
   * Get all available config keys.
   */
  getKeys() {
    return Object.keys(DEFAULTS)
  }

  /**
   * Get the Python backend base URL.
   */
  getPythonBackendURL() {
    const host = this.get('PYTHON_BACKEND_HOST')
    const port = this.get('PYTHON_BACKEND_PORT')
    return `http://${host}:${port}`
  }
}

// ── Singleton export ────────────────────────────────────────────
const config = new ConfigManager()
export default config

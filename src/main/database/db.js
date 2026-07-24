/**
 * ============================================
 * SHERLOCK AI - Database Manager
 * ============================================
 * Local SQLite database using better-sqlite3.
 * Handles schema creation, migrations, and
 * provides repository access for all modules.
 * ============================================
 */

import Database from 'better-sqlite3'
import { join } from 'path'
import { app } from 'electron'
import { existsSync, mkdirSync } from 'fs'

let db = null

/**
 * Get the database file path.
 * Stored in the app's user data directory.
 */
function getDbPath() {
  const dataDir = join(app.getPath('userData'), 'data')
  if (!existsSync(dataDir)) {
    mkdirSync(dataDir, { recursive: true })
  }
  return join(dataDir, 'sherlock.db')
}

/**
 * Get the screenshots directory path for a meeting.
 * Stored in the project's data folder for easy access.
 */
export function getScreenshotDir(meetingId) {
  const baseDir = join(app.getPath('userData'), 'data', 'screenshots', meetingId)
  if (!existsSync(baseDir)) {
    mkdirSync(baseDir, { recursive: true })
  }
  return baseDir
}

/**
 * Initialize the database and create all tables.
 * Called once during app startup.
 */
export function initializeDatabase() {
  const dbPath = getDbPath()
  db = new Database(dbPath)

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  createTables()
  runMigrations()

  console.log(`[DB] Database initialized at: ${dbPath}`)
  return db
}

/**
 * Create all required tables if they don't exist.
 */
function createTables() {
  db.exec(`
    -- ── Meeting Sessions ──────────────────────────────────
    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ended_at DATETIME,
      candidate_name_hint TEXT,
      candidate_email_hint TEXT,
      interviewer_names TEXT DEFAULT '[]',
      status TEXT DEFAULT 'active' CHECK(status IN ('active', 'paused', 'ended')),
      metadata TEXT DEFAULT '{}'
    );

    -- ── Tracked Participants ──────────────────────────────
    CREATE TABLE IF NOT EXISTS participants (
      id TEXT NOT NULL,
      meeting_id TEXT NOT NULL,
      display_names TEXT NOT NULL DEFAULT '[]',
      face_embedding BLOB,
      first_seen_at REAL,
      last_seen_at REAL,
      camera_on INTEGER DEFAULT 1,
      total_speaking_time REAL DEFAULT 0,
      questions_asked INTEGER DEFAULT 0,
      answers_given INTEGER DEFAULT 0,
      candidate_probability REAL DEFAULT 0,
      interviewer_probability REAL DEFAULT 0,
      observer_probability REAL DEFAULT 0,
      current_bbox TEXT DEFAULT '[]',
      PRIMARY KEY (id, meeting_id),
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Evidence Log ──────────────────────────────────────
    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL,
      participant_id TEXT,
      timestamp REAL NOT NULL,
      type TEXT NOT NULL,
      value TEXT,
      source TEXT NOT NULL,
      description TEXT,
      score_change REAL DEFAULT 0,
      screenshot_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Transcript Segments ───────────────────────────────
    CREATE TABLE IF NOT EXISTS transcripts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id TEXT NOT NULL,
      participant_id TEXT,
      start_time REAL NOT NULL,
      end_time REAL NOT NULL,
      text TEXT NOT NULL,
      confidence REAL DEFAULT 0,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Conversation Events ───────────────────────────────
    CREATE TABLE IF NOT EXISTS conversation_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id TEXT NOT NULL,
      timestamp REAL NOT NULL,
      event_type TEXT NOT NULL,
      source_participant TEXT,
      target_participant TEXT,
      details TEXT DEFAULT '{}',
      confidence REAL DEFAULT 0,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Eye Tracking Alerts ───────────────────────────────
    CREATE TABLE IF NOT EXISTS eye_tracking_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      timestamp REAL NOT NULL,
      alert_type TEXT NOT NULL,
      gaze_direction TEXT DEFAULT '{}',
      duration REAL DEFAULT 0,
      severity TEXT DEFAULT 'low' CHECK(severity IN ('low', 'medium', 'high')),
      screenshot_path TEXT,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Meeting Reports (LLM-generated) ──────────────────
    CREATE TABLE IF NOT EXISTS meeting_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id TEXT NOT NULL UNIQUE,
      summary TEXT,
      ai_plagiarism_score REAL DEFAULT 0,
      ai_plagiarism_details TEXT DEFAULT '{}',
      cheating_assessment TEXT DEFAULT '{}',
      candidate_verdict TEXT,
      full_report TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'generating', 'completed', 'failed')),
      generated_at DATETIME,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── Evidence Screenshots ─────────────────────────────
    CREATE TABLE IF NOT EXISTS evidence_screenshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meeting_id TEXT NOT NULL,
      timestamp REAL NOT NULL,
      type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      description TEXT,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    );

    -- ── User Settings (UI overrides) ──────────────────────
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- ── Indexes for performance ───────────────────────────
    CREATE INDEX IF NOT EXISTS idx_evidence_meeting ON evidence(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_evidence_participant ON evidence(participant_id);
    CREATE INDEX IF NOT EXISTS idx_transcripts_meeting ON transcripts(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_events_meeting ON conversation_events(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_eye_alerts_meeting ON eye_tracking_alerts(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_participants_meeting ON participants(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_screenshots_meeting ON evidence_screenshots(meeting_id);
    CREATE INDEX IF NOT EXISTS idx_reports_meeting ON meeting_reports(meeting_id);
  `)
}

/**
 * Run safe migrations for schema changes.
 * Each migration checks before applying.
 */
function runMigrations() {
  // Add screenshot_path to evidence if missing
  try {
    const cols = db.prepare("PRAGMA table_info(evidence)").all()
    if (!cols.find(c => c.name === 'screenshot_path')) {
      db.exec("ALTER TABLE evidence ADD COLUMN screenshot_path TEXT")
    }
  } catch { /* table may not exist yet */ }

  // Add screenshot_path to eye_tracking_alerts if missing
  try {
    const cols = db.prepare("PRAGMA table_info(eye_tracking_alerts)").all()
    if (!cols.find(c => c.name === 'screenshot_path')) {
      db.exec("ALTER TABLE eye_tracking_alerts ADD COLUMN screenshot_path TEXT")
    }
  } catch { /* table may not exist yet */ }

  // Remove CHECK constraint on alert_type (allow any string)
  // SQLite doesn't support DROP CONSTRAINT, but new rows will work
  // because we removed it from CREATE TABLE above
}

/**
 * Get the database instance.
 * Throws if not initialized.
 */
export function getDb() {
  if (!db) {
    throw new Error('[DB] Database not initialized. Call initializeDatabase() first.')
  }
  return db
}

/**
 * Close the database connection gracefully.
 */
export function closeDatabase() {
  if (db) {
    db.close()
    db = null
    console.log('[DB] Database connection closed.')
  }
}

export default { initializeDatabase, getDb, closeDatabase, getScreenshotDir }

/**
 * ============================================
 * SHERLOCK AI - Settings Repository
 * ============================================
 * CRUD operations for the settings table.
 * Stores UI-level configuration overrides.
 * ============================================
 */

import { getDb } from '../db.js'

/**
 * Get a setting value by key.
 * @param {string} key - Setting key
 * @returns {string|null} Setting value or null
 */
export function getSetting(key) {
  const db = getDb()
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
  return row ? row.value : null
}

/**
 * Set a setting value (upsert).
 * @param {string} key - Setting key
 * @param {*} value - Setting value (will be stringified)
 */
export function setSetting(key, value) {
  const db = getDb()
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = CURRENT_TIMESTAMP
  `).run(key, String(value))
}

/**
 * Get all settings as a key-value object.
 * @returns {Object} All settings
 */
export function getAllSettings() {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all()
  const result = {}
  for (const row of rows) {
    result[row.key] = row.value
  }
  return result
}

/**
 * Delete a setting (revert to .env/default).
 * @param {string} key - Setting key to delete
 */
export function deleteSetting(key) {
  const db = getDb()
  db.prepare('DELETE FROM settings WHERE key = ?').run(key)
}

export default { getSetting, setSetting, getAllSettings, deleteSetting }

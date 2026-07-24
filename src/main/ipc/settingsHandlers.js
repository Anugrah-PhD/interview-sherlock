/**
 * ============================================
 * SHERLOCK AI - Settings IPC Handlers
 * ============================================
 * Handles settings read/write between
 * renderer and main process.
 * ============================================
 */

import { ipcMain } from 'electron'
import config from '../config/configManager.js'
import { getSetting, setSetting, getAllSettings, deleteSetting } from '../database/repositories/settingsRepo.js'

export function registerSettingsHandlers() {
  // Get all resolved config (with priority resolution)
  ipcMain.handle('settings:getAll', () => {
    return config.getAll()
  })

  // Get a single config value
  ipcMain.handle('settings:get', (_event, key) => {
    return config.get(key)
  })

  // Save a UI override (persisted to SQLite)
  ipcMain.handle('settings:set', (_event, key, value) => {
    setSetting(key, value)
    config.setUIOverride(key, value)
    return { success: true }
  })

  // Reset a setting to .env/default value
  ipcMain.handle('settings:reset', (_event, key) => {
    deleteSetting(key)
    config.setUIOverride(key, undefined)
    return { success: true, value: config.get(key) }
  })

  // Get all UI overrides from SQLite
  ipcMain.handle('settings:getOverrides', () => {
    return getAllSettings()
  })
}

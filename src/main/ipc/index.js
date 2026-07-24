/**
 * ============================================
 * SHERLOCK AI - IPC Handlers Registration
 * ============================================
 * Central place to register all IPC handlers.
 * Each domain has its own handler file.
 * ============================================
 */

import { registerSettingsHandlers } from './settingsHandlers.js'
import { registerCaptureHandlers } from './captureHandlers.js'
import { registerMeetingHandlers } from './meetingHandlers.js'

/**
 * Register all IPC handlers for main ↔ renderer communication.
 * @param {BrowserWindow} mainWindow - The main browser window
 */
export function registerAllHandlers(mainWindow) {
  registerSettingsHandlers()
  registerCaptureHandlers(mainWindow)
  registerMeetingHandlers(mainWindow)

  console.log('[IPC] All handlers registered')
}

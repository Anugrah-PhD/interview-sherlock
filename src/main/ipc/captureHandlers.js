/**
 * ============================================
 * SHERLOCK AI - Capture IPC Handlers
 * ============================================
 * Handles screen/audio source selection and
 * capture management.
 * ============================================
 */

import { ipcMain, desktopCapturer, systemPreferences } from 'electron'

export function registerCaptureHandlers(mainWindow) {
  // Get available screen/window sources
  ipcMain.handle('capture:getSources', async () => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['window', 'screen'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: true
      })

      return sources.map((source) => ({
        id: source.id,
        name: source.name,
        thumbnail: source.thumbnail.toDataURL(),
        appIcon: source.appIcon ? source.appIcon.toDataURL() : null,
        displayId: source.display_id || ''
      }))
    } catch (error) {
      console.error('[Capture] Failed to get sources:', error)
      return []
    }
  })

  // Get available audio devices (for manual fallback)
  ipcMain.handle('capture:getAudioDevices', async () => {
    // Audio devices are enumerated from the renderer via navigator.mediaDevices
    // This handler is a passthrough for any permission checks needed
    try {
      if (process.platform === 'darwin') {
        const status = systemPreferences.getMediaAccessStatus('microphone')
        if (status !== 'granted') {
          await systemPreferences.askForMediaAccess('microphone')
        }
      }
      return { permissionGranted: true }
    } catch (error) {
      console.error('[Capture] Audio permission error:', error)
      return { permissionGranted: false, error: error.message }
    }
  })

  // Notify main process that capture has started
  ipcMain.handle('capture:started', (_event, { sourceId, meetingId }) => {
    console.log(`[Capture] Started capturing source: ${sourceId} for meeting: ${meetingId}`)
    return { success: true }
  })

  // Notify main process that capture has stopped
  ipcMain.handle('capture:stopped', () => {
    console.log('[Capture] Capture stopped')
    return { success: true }
  })
}

/**
 * ============================================
 * SHERLOCK AI - Main Process Entry Point
 * ============================================
 * Electron main process that:
 * 1. Initializes the config manager
 * 2. Creates the database
 * 3. Spawns the Python FastAPI backend
 * 4. Creates the main BrowserWindow
 * 5. Registers all IPC handlers
 * 6. Manages the app lifecycle
 * ============================================
 */

import { app, shell, BrowserWindow, protocol, net } from 'electron'
import { join } from 'path'
import { existsSync } from 'fs'
import { pathToFileURL } from 'url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import config from './config/configManager.js'
import { initializeDatabase, closeDatabase } from './database/db.js'
import { getSetting } from './database/repositories/settingsRepo.js'
import { registerAllHandlers } from './ipc/index.js'
import { startPythonBackend, stopPythonBackend } from './services/pythonBackend.js'

let mainWindow = null

/**
 * Create the main application window.
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0a0e1a',
    titleBarStyle: 'hiddenInset',
    frame: process.platform !== 'darwin',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  })

  // Smooth show after content loads
  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Open external links in browser
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Load the renderer
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}

/**
 * Register custom protocol as privileged (needed to serve local files in renderer).
 * Must be called BEFORE app.whenReady().
 */
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sherlock-file',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true }
  }
])

/**
 * Application startup sequence.
 */
app.whenReady().then(async () => {
  // 0. Register protocol handler for serving local files (screenshots, recordings)
  protocol.handle('sherlock-file', (request) => {
    // URL format: sherlock-file://media/absolute/path/to/file
    const url = new URL(request.url)
    const filePath = decodeURIComponent(url.pathname)
    return net.fetch(pathToFileURL(filePath).href)
  })

  // 1. Set app user model id for Windows
  electronApp.setAppUserModelId('com.sherlock.ai')

  // 2. Initialize configuration
  config.initialize()
  console.log('[App] Configuration loaded')

  // 3. Initialize database
  initializeDatabase()
  console.log('[App] Database initialized')

  // 4. Connect config to database for UI overrides
  config.connectDatabase(getSetting)

  // 5. Dev tools shortcut management
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 6. Create the main window
  const window = createWindow()

  // 7. Register all IPC handlers
  registerAllHandlers(window)

  // 8. Start Python backend (async, non-blocking)
  startPythonBackend().then((running) => {
    if (running) {
      console.log('[App] Python backend is ready')
    } else {
      console.warn('[App] Python backend not available. Set up python-sidecar/ to enable AI processing.')
    }
    // Notify renderer about backend status
    if (window && !window.isDestroyed()) {
      window.webContents.send('python:status', { running })
    }
  })

  // macOS: Re-create window when dock icon clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })

  console.log('[App] Sherlock AI started successfully')
})

// Quit when all windows are closed (except macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Graceful shutdown
app.on('will-quit', () => {
  console.log('[App] Shutting down...')
  stopPythonBackend()
  closeDatabase()
})

/**
 * ============================================
 * SHERLOCK AI - Python Backend Manager
 * ============================================
 * Manages the Python FastAPI sidecar process.
 * Spawns on app start, kills on app quit.
 * Handles health checks and auto-restart.
 * ============================================
 */

import { spawn } from 'child_process'
import { join } from 'path'
import { existsSync } from 'fs'
import config from '../config/configManager.js'

let pythonProcess = null
let isRunning = false
let healthCheckInterval = null
let healthFailCount = 0

/**
 * Find the Python executable path.
 * Checks for virtual environment first, then system Python.
 */
function findPythonPath() {
  const projectRoot = process.cwd()
  const venvPaths = [
    join(projectRoot, 'python-sidecar', 'venv', 'bin', 'python'),
    join(projectRoot, 'python-sidecar', 'venv', 'Scripts', 'python.exe'),
    join(projectRoot, 'python-sidecar', '.venv', 'bin', 'python'),
    join(projectRoot, 'python-sidecar', '.venv', 'Scripts', 'python.exe')
  ]

  for (const p of venvPaths) {
    if (existsSync(p)) return p
  }

  // Fallback to system Python
  return process.platform === 'win32' ? 'python' : 'python3'
}

/**
 * Start the Python FastAPI backend.
 * @returns {Promise<boolean>} Whether the backend started successfully
 */
export async function startPythonBackend() {
  if (isRunning) {
    console.log('[Python] Backend already running')
    return true
  }

  const pythonPath = findPythonPath()
  const appPath = join(process.cwd(), 'python-sidecar', 'app.py')
  const port = config.get('PYTHON_BACKEND_PORT')
  const host = config.get('PYTHON_BACKEND_HOST')

  if (!existsSync(appPath)) {
    console.warn('[Python] Backend not found at:', appPath)
    console.warn('[Python] Please set up the Python sidecar first.')
    return false
  }

  console.log(`[Python] Starting backend on ${host}:${port}...`)

  pythonProcess = spawn(pythonPath, [
    '-u', // Unbuffered output
    appPath,
    '--host', host,
    '--port', String(port)
  ], {
    cwd: join(process.cwd(), 'python-sidecar'),
    env: {
      ...process.env,
      PYTHONUNBUFFERED: '1',
      SHERLOCK_PORT: String(port),
      SHERLOCK_HOST: host
    },
    stdio: ['pipe', 'pipe', 'pipe']
  })

  pythonProcess.stdout.on('data', (data) => {
    console.log(`[Python] ${data.toString().trim()}`)
  })

  pythonProcess.stderr.on('data', (data) => {
    console.error(`[Python:ERR] ${data.toString().trim()}`)
  })

  pythonProcess.on('close', (code) => {
    console.log(`[Python] Process exited with code ${code}`)
    isRunning = false
    pythonProcess = null
  })

  pythonProcess.on('error', (err) => {
    console.error('[Python] Failed to start:', err.message)
    isRunning = false
  })

  // Wait forever until backend is healthy (all models loaded)
  console.log('[Python] Waiting for backend to finish loading models (no timeout)...')
  await waitForHealth(host, port)
  isRunning = true
  startHealthCheck(host, port)
  console.log('[Python] Backend is ready!')

  return true
}

/**
 * Stop the Python backend.
 */
export function stopPythonBackend() {
  if (healthCheckInterval) {
    clearInterval(healthCheckInterval)
    healthCheckInterval = null
  }

  if (pythonProcess) {
    console.log('[Python] Stopping backend...')
    pythonProcess.kill('SIGTERM')

    // Force kill after 5 seconds
    setTimeout(() => {
      if (pythonProcess) {
        pythonProcess.kill('SIGKILL')
        pythonProcess = null
      }
    }, 5000)
  }

  isRunning = false
}

/**
 * Check if the Python backend is running.
 */
export function isPythonRunning() {
  return isRunning
}

/**
 * Wait for the backend health endpoint to respond.
 * No timeout — waits forever until the server is up.
 */
async function waitForHealth(host, port) {
  const url = `http://${host}:${port}/health`

  while (true) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) })
      if (response.ok) return true
    } catch {
      // Server still loading models, keep waiting
    }
    await new Promise((r) => setTimeout(r, 2000))
  }
}

/**
 * Periodic health check with auto-restart.
 */
function startHealthCheck(host, port) {
  healthCheckInterval = setInterval(async () => {
    try {
      const response = await fetch(`http://${host}:${port}/health`, {
        signal: AbortSignal.timeout(5000)
      })
      if (response.ok) {
        healthFailCount = 0
        if (!isRunning) {
          isRunning = true
          console.log('[Python] Backend reconnected')
        }
      } else {
        healthFailCount++
      }
    } catch {
      healthFailCount++
    }
    // Only mark offline after 3 consecutive failures
    if (healthFailCount >= 3) {
      console.warn('[Python] Backend offline after 3 failed checks')
      isRunning = false
    }
  }, 30000)
}

/**
 * Get the Python backend API base URL.
 */
export function getPythonBaseURL() {
  return config.getPythonBackendURL()
}

export default {
  startPythonBackend,
  stopPythonBackend,
  isPythonRunning,
  getPythonBaseURL
}

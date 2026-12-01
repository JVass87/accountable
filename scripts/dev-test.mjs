// `npm run dev:test`: ui-check's own copy of the app, in test mode (decision 12) on ports 5175 and 8002,
// with fresh sample data in data/ui-check.db and no browser opened. It runs in the background, so the
// command returns once the copy answers. `npm run dev:test -- --stop` stops it, and it stops itself
// after an hour in case nobody does. It never reads .env, so it can't reach the team's data.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import waitOn from 'wait-on'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const data = join(root, 'data')
const pidFile = join(data, 'ui-check.pid')
const WEB_PORT = 5175
const API_PORT = 8002
const ONE_HOUR = 60 * 60 * 1000
const TEST_MODE = {
  ACCOUNTABLE_TESTING: '1',
  ACCOUNTABLE_DB: 'data/ui-check.db',
  ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
  ACCOUNTABLE_API_PORT: String(API_PORT),
  ACCOUNTABLE_NO_OPEN: '1',
}

if (process.argv.includes('--stop')) stopCopy()
else if (process.argv.includes('--supervise')) supervise()
else await startCopy()

async function startCopy() {
  stopCopy({ quiet: true })
  mkdirSync(data, { recursive: true })
  rmSync(join(data, 'ui-check.db'), { force: true })
  const log = openSync(join(data, 'ui-check.log'), 'w')
  const supervisor = spawn(process.execPath, [fileURLToPath(import.meta.url), '--supervise'], {
    cwd: root,
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, ...TEST_MODE },
  })
  supervisor.unref()
  try {
    await waitOn({ resources: [`http-get://127.0.0.1:${WEB_PORT}/api/health`], interval: 250, timeout: 5 * 60 * 1000 })
  } catch {
    stopCopy({ quiet: true })
    console.error('The test copy did not start within 5 minutes. data/ui-check.log says why.')
    process.exit(1)
  }
  console.log(
    `Accountable's test copy is running at http://localhost:${WEB_PORT}, with fresh sample data.\n` +
      'Sign in as maya.ito@example.com with the password teammate. Stop it with npm run dev:test -- --stop.',
  )
}

// Runs detached: starts `npm run dev` in test mode, and stops it after an hour.
function supervise() {
  writeFileSync(pidFile, String(process.pid))
  const app = spawn('npm run dev', { cwd: root, stdio: 'inherit', shell: true, windowsHide: true })
  const timer = setTimeout(() => stopCopy({ quiet: true }), ONE_HOUR)
  app.on('exit', () => {
    clearTimeout(timer)
    rmSync(pidFile, { force: true })
    process.exit(0)
  })
}

function stopCopy({ quiet = false } = {}) {
  const pid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) : null
  if (pid) killTree(pid)
  rmSync(pidFile, { force: true })
  if (!quiet) console.log(pid ? 'Stopped the test copy.' : "The test copy wasn't running.")
}

function killTree(pid) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  try {
    process.kill(-pid, 'SIGTERM') // the supervisor leads its own process group
  } catch {
    // Already stopped.
  }
}

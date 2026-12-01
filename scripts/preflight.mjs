// Runs before `npm run dev` and `npm start` with --env, which checks the Supabase settings in .env,
// and before `npm test` with --no-ports (the tests use ports of their own, so they can run while the
// app is open). `npm start` passes --api-only, since it serves everything from the backend's port.
// Uses only Node's built-in modules, because it may run before the npm packages are installed.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import net from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function stop(message) {
  console.error(`\n${message}\n`)
  process.exit(1)
}

// 1. Node.js 24 or later.
const nodeMajor = Number(process.versions.node.split('.')[0])
if (nodeMajor < 24) {
  stop(
    `Accountable needs Node.js 24 or later, and this computer has ${process.version}.\n` +
      'Install the current LTS version from https://nodejs.org, then run npm run dev again.',
  )
}

// 2. uv on the PATH.
const uv = spawnSync('uv', ['--version'], { stdio: 'ignore' })
if (uv.error || uv.status !== 0) {
  stop(
    'Accountable needs uv, which runs its Python backend, and it was not found.\n' +
      'Install it by following "How to run" in docs/STATUS.md, open a new terminal window, then run npm run dev again.',
  )
}

// 3. The Supabase settings (spec section 2). Test mode never reads them (decision 12).
const SUPABASE_SETTINGS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY']

function missingSupabaseSettings() {
  const envFile = join(root, '.env')
  const fromFile = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {}
  return SUPABASE_SETTINGS.filter((name) => !(process.env[name] || fromFile[name] || '').trim())
}

if (process.argv.includes('--env') && process.env.ACCOUNTABLE_TESTING !== '1') {
  const missing = missingSupabaseSettings()
  if (missing.length > 0) {
    stop(
      'Accountable needs its Supabase settings in .env: DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. ' +
        `Missing: ${missing.join(', ')}. "How to run" in docs/STATUS.md says where to find them.`,
    )
  }
}

// 4. The npm packages, when they're missing or older than package-lock.json.
const marker = join(root, 'node_modules', '.package-lock.json')
const lock = join(root, 'package-lock.json')
const needsInstall = !existsSync(marker) || (existsSync(lock) && statSync(lock).mtimeMs > statSync(marker).mtimeMs)
if (needsInstall) {
  console.log('Installing the npm packages. The first time, this takes a minute or two...')
  const install = spawnSync('npm install --no-audit --no-fund', { cwd: root, stdio: 'inherit', shell: true })
  if (install.status !== 0) {
    stop('Installing the npm packages failed. Check your internet connection, then run npm run dev again.')
  }
}

if (process.argv.includes('--no-ports')) process.exit(0)

// 5. The ports free: both, or with --api-only the backend's.
function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
}

const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT || 5173)
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT || 8000)
for (const port of process.argv.includes('--api-only') ? [apiPort] : [webPort, apiPort]) {
  if (!(await portIsFree(port))) {
    stop(`Port ${port} is already in use. Is Accountable already running in another window?`)
  }
}

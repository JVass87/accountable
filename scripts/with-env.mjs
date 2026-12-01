// Runs a command with the Supabase settings from .env, for `npm run dev` and `npm start`.
// Settings already in the environment win over the file. In test mode (ACCOUNTABLE_TESTING=1)
// the file isn't read at all, so the tests and ui-check can never reach the team's data (decision 12).
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const envFile = join(root, '.env')

if (process.env.ACCOUNTABLE_TESTING !== '1' && existsSync(envFile)) {
  process.loadEnvFile(envFile)
}

// Quoted for the shell, which both cmd.exe and sh read the same way for these simple arguments.
const command = process.argv
  .slice(2)
  .map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg))
  .join(' ')
const child = spawn(command, { cwd: root, stdio: 'inherit', shell: true })
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 1)))

// Runs checks in turn, carrying on after one fails so you see every failure in one go,
// then prints a summary. Exits with 1 when any check failed. Used by `npm test` and `npm run check`.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

export const testChecks = [
  { name: 'Type check, frontend (tsc)', command: 'npm run typecheck' },
  { name: 'Backend tests (pytest), 80% coverage', command: 'npm run test:backend' },
  { name: 'Frontend tests (Vitest), 80% coverage', command: 'npm run test:frontend' },
  { name: 'End-to-end tests (Playwright)', command: 'npm run test:e2e', endToEnd: true },
]

export function runChecks(checks) {
  const results = checks.map(runCheck)
  printSummary(results)
  if (results.some((result) => !result.passed)) process.exit(1)
}

function runCheck(check) {
  console.log(`\n=== ${check.name}: ${check.command} ===\n`)
  const started = Date.now()
  const run = spawnSync(check.command, { cwd: root, stdio: 'inherit', shell: true })
  if (run.signal) process.exit(1) // stopped with Ctrl+C
  return { ...check, passed: run.status === 0, seconds: Math.round((Date.now() - started) / 1000) }
}

function printSummary(results) {
  const width = Math.max(...results.map((result) => result.name.length))
  console.log('\n=== Summary ===\n')
  for (const result of results) {
    console.log(`  ${result.passed ? 'PASS' : 'FAIL'}  ${result.name.padEnd(width)}  ${result.seconds}s`)
  }

  const failed = results.filter((result) => !result.passed)
  if (failed.length === 0) {
    console.log(`\nAll ${results.length} checks passed.\n`)
  } else {
    const names = failed.map((result) => result.name).join(', ')
    console.error(`\n${failed.length} of ${results.length} checks failed: ${names}.\n`)
  }
}

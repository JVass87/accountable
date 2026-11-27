// `npm test`: runs every check in turn, carrying on after one fails so you see every
// failure in one go, then prints a summary. Exits with 1 when any check failed.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const checks = [
  { name: 'Type check (tsc)', script: 'typecheck' },
  { name: 'Backend tests (pytest)', script: 'test:backend' },
  { name: 'Frontend tests (Vitest)', script: 'test:frontend' },
  { name: 'End-to-end tests (Playwright)', script: 'test:e2e' },
]

const results = []
for (const check of checks) {
  console.log(`\n=== ${check.name}: npm run ${check.script} ===\n`)
  const started = Date.now()
  const run = spawnSync(`npm run ${check.script}`, { cwd: root, stdio: 'inherit', shell: true })
  if (run.signal) process.exit(1) // stopped with Ctrl+C
  results.push({ ...check, passed: run.status === 0, seconds: Math.round((Date.now() - started) / 1000) })
}

const width = Math.max(...checks.map((check) => check.name.length))
console.log('\n=== Summary ===\n')
for (const result of results) {
  console.log(`  ${result.passed ? 'PASS' : 'FAIL'}  ${result.name.padEnd(width)}  ${result.seconds}s`)
}

const failed = results.filter((result) => !result.passed)
if (failed.length === 0) {
  console.log(`\nAll ${results.length} checks passed.\n`)
} else {
  console.error(`\n${failed.length} of ${results.length} checks failed: ${failed.map((result) => result.name).join(', ')}.\n`)
  process.exit(1)
}

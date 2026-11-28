// Claude Code's Stop hook (.claude/settings.json): when Claude finishes a turn, runs `npm run check:quick`.
// If a check fails, it keeps Claude working and hands it the failures to fix. It does this once: when Claude
// finishes again, it lets it stop, so a failure it can't fix doesn't keep it going forever.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const linesPerCheck = 120

const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
// Claude Code sets stop_hook_active when Claude is finishing again after this hook kept it working.
if (input.stop_hook_active) process.exit(0)

const run = spawnSync('npm run check:quick 2>&1', {
  cwd: root,
  shell: true,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
})
if (run.status === 0) process.exit(0)

const reason =
  'npm run check:quick failed when you finished. Fix what it found without loosening any rule, ' +
  `then run it again before you finish.\n\n${failures(stripVTControlCharacters(run.stdout ?? ''))}`
console.log(JSON.stringify({ decision: 'block', reason }))

/** The output of each check that failed, then the summary. The end of the output if no check ran. */
function failures(output) {
  const summaryAt = output.lastIndexOf('\n=== Summary ===')
  if (summaryAt === -1) return lastLines(output.trim())
  const summary = output.slice(summaryAt).trim()
  // Each check's output starts with the header scripts/run-checks.mjs prints: "=== <name>: <command> ===".
  const checks = [...summary.matchAll(/^ {2}(PASS|FAIL) {2}(.+?) {2,}\d+s\r?$/gm)].map(([, result, name]) => ({
    failed: result === 'FAIL',
    at: output.indexOf(`\n=== ${name}: `),
  }))
  const starts = [...checks.map((check) => check.at), summaryAt].filter((at) => at !== -1).sort((a, b) => a - b)
  const outputOf = (check) => {
    const end = starts.find((at) => at > check.at)
    return output.slice(check.at, end).trim()
  }
  const failed = checks.filter((check) => check.failed && check.at !== -1).map((check) => lastLines(outputOf(check)))
  return [...failed, summary].join('\n\n')
}

/** The first line, which names the check, and the last lines, where the tools sum up what failed. */
function lastLines(text) {
  const lines = text.split(/\r?\n/)
  if (lines.length <= linesPerCheck) return text
  return [lines[0], `(${lines.length - linesPerCheck} lines left out)`, ...lines.slice(1 - linesPerCheck)].join('\n')
}

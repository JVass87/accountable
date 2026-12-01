// Claude Code's PreToolUse hook for the ui-check subagent (.claude/agents/ui-check.md): its shell may only
// start and stop its own test copy of the app. Claude Code can't limit a subagent's shell to some commands
// through its tool list, so this hook does it, and refuses every other command.
import { readFileSync } from 'node:fs'

const ALLOWED = new Set(['npm run dev:test', 'npm run dev:test -- --stop'])

const input = JSON.parse(readFileSync(0, 'utf8'))
const command = String(input.tool_input?.command ?? '')
  .trim()
  .replace(/\s+/g, ' ')

if (!ALLOWED.has(command)) {
  const reason =
    'ui-check may only run `npm run dev:test` to start its test copy of the app, and ' +
    '`npm run dev:test -- --stop` to stop it.'
  const decision = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: decision }))
}

// Claude Code's PreToolUse hook (.claude/settings.json): stops Claude from editing .env, where the app's
// secrets live, and .env.local and the like, but not .env.example. It refuses a file edit to one of them,
// and any shell command that names one, because a hook can't tell whether a shell command reads a file or
// writes it.
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const isSecretsFile = (name) => /^\.env(\..+)?$/i.test(name) && name.toLowerCase() !== '.env.example'

// ".env" or ".env.something" as a word of its own, so "frontend/.env" counts but "settings.env" doesn't.
const namedInCommand = (command) =>
  (command.match(/(?<![\w.-])\.env(?:\.[\w-]+)*(?![\w-])/gi) ?? []).filter(isSecretsFile)

function refuse(reason) {
  const decision = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: decision }))
  process.exit(0)
}

const { tool_input: input = {} } = JSON.parse(readFileSync(0, 'utf8'))
const askInstead = "Don't try another way to change it: tell the user what to change, and they'll edit it themselves."

const path = input.file_path ?? input.notebook_path
if (typeof path === 'string' && isSecretsFile(basename(path))) {
  refuse(`${path} holds the app's secrets, so it is not edited by Claude. ${askInstead}`)
}

if (typeof input.command === 'string') {
  const named = namedInCommand(input.command)
  if (named.length > 0) {
    refuse(
      `This command names ${named[0]}, which holds the app's secrets, so it is not run. ${askInstead} ` +
        'If the command only mentions it, in text you are writing to another file say, write that file with the file tools.',
    )
  }
}

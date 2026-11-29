// Claude Code's PreToolUse hook for the reviewer subagent (.claude/agents/reviewer.md): refuses any shell
// command that could change something, so a review only reads. Claude Code can't limit a subagent's shell to
// some commands through its tool list, so this hook does it. It lets through only commands from a short list
// of readers, such as git diff, git log, git show, git grep and grep, joined by pipes, `&&`, `||` or `;`,
// with no output written to a file and no command run inside another. Anything it can't follow is refused.
import { readFileSync } from 'node:fs'

const READERS = new Set([
  'basename',
  'cat',
  'cd',
  'cut',
  'diff',
  'dirname',
  'echo',
  'find',
  'git',
  'grep',
  'head',
  'ls',
  'pwd',
  'realpath',
  'rg',
  'sed',
  'sort',
  'stat',
  'tail',
  'tr',
  'true',
  'uniq',
  'wc',
])

const GIT_READERS = new Set([
  'blame',
  'branch',
  'cat-file',
  'describe',
  'diff',
  'diff-tree',
  'grep',
  'log',
  'ls-files',
  'ls-tree',
  'merge-base',
  'name-rev',
  'rev-list',
  'rev-parse',
  'shortlog',
  'show',
  'show-ref',
  'status',
  'whatchanged',
])

// `git branch` creates, renames or deletes a branch when it's given a name, so here it may only list.
const BRANCH_LISTING = new Set(['--show-current', '--list', '-l', '-a', '--all', '-r', '--remotes', '-v', '-vv'])

// Options that write a file or run another program.
const GIT_REFUSED = /^(--output|-O|--open-files-in-pager|--ext-diff)/
const SORT_REFUSED = /^(-o|--output|--compress-program)/
const FIND_REFUSED = new Set([
  '-delete',
  '-exec',
  '-execdir',
  '-ok',
  '-okdir',
  '-fprint',
  '-fprint0',
  '-fprintf',
  '-fls',
])
const SED_PRINT = /^(\d+|\$)(,(\d+|\$))?p$/

/** Splits a shell command into commands made of words, honouring quotes. Throws on anything it won't run. */
function parse(command) {
  if (/\$\(|`|<\(|>\(/.test(command)) throw new Error('it runs a command inside another')
  const state = { commands: [[]], word: null, quote: null }
  for (let i = 0; i < command.length; i++) i = step(state, command, i)
  endWord(state)
  return state.commands.filter((words) => words.length > 0)
}

/** Reads the character at `i`, and returns the index of the last character it used. */
function step(state, command, i) {
  if (state.quote) return inQuote(state, command, i)
  const char = command[i]
  if (char === "'" || char === '"') return startQuote(state, char, i)
  if (char === '\\') return escape(state, command, i)
  if (char === '#' && state.word === null) return skipComment(command, i)
  if (char === '\n' || !/\s/.test(char)) return wordOrOperator(state, command, i)
  return endWord(state, i)
}

function wordOrOperator(state, command, i) {
  const char = command[i]
  if ('|&;\n'.includes(char)) return separator(state, command, i)
  if (char === '>' || char === '<') return redirect(state, command, i)
  state.word = (state.word ?? '') + char
  return i
}

function inQuote(state, command, i) {
  const char = command[i]
  if (char === state.quote) state.quote = null
  else if (state.quote === '"' && char === '\\' && i + 1 < command.length) state.word += command[++i]
  else state.word += char
  return i
}

function startQuote(state, char, i) {
  state.quote = char
  state.word = state.word ?? ''
  return i
}

function escape(state, command, i) {
  if (command[i + 1] !== '\n') state.word = (state.word ?? '') + (command[i + 1] ?? '')
  return i + 1
}

function skipComment(command, i) {
  const end = command.indexOf('\n', i)
  return end === -1 ? command.length : end - 1
}

function endWord(state, i) {
  if (state.quote) throw new Error('a quote is never closed')
  if (state.word !== null) state.commands.at(-1).push(state.word)
  state.word = null
  return i
}

/** `|`, `||`, `&&`, `;` or a new line starts the next command. A lone `&` would run one in the background. */
function separator(state, command, i) {
  endWord(state, i)
  const char = command[i]
  if (char === '&' && command[i + 1] === '>') return redirect(state, command, i + 1)
  const doubled = command[i + 1] === char && (char === '|' || char === '&')
  if (char === '&' && !doubled) throw new Error('it runs a command in the background')
  state.commands.push([])
  return doubled ? i + 1 : i
}

/** Reading from a file is fine. Output may only be thrown away (`>/dev/null`) or joined (`2>&1`). */
function redirect(state, command, i) {
  // A lone digit before the arrow is the stream being redirected, not a word.
  if (/^\d$/.test(state.word ?? '')) state.word = null
  else endWord(state, i)
  if (command[i] === '<') {
    if (command[i + 1] === '<') throw new Error('it uses a here-document')
    return i
  }
  const target = command.slice(i).match(/^>>?\s*(&[12]|\/dev\/null)(?=[\s;|&]|$)/)
  if (!target) throw new Error('it writes to a file')
  return i + target[0].length - 1
}

/** Why a command could change something, or null if it only reads. */
function refusal([name, ...args]) {
  if (name.includes('=')) return `it sets ${name.split('=')[0]} for the command, which can change what it runs`
  if (!READERS.has(name)) return `${name} isn't on the reviewer's list of commands that only read`
  if (name === 'git') return gitRefusal(args)
  if (name === 'sed') return sedRefusal(args)
  if (name === 'find' && args.some((arg) => FIND_REFUSED.has(arg))) return 'find can delete files or run commands'
  if (name === 'sort' && args.some((arg) => SORT_REFUSED.test(arg))) return 'that option of sort writes a file'
  if (name === 'uniq' && args.filter((arg) => !arg.startsWith('-')).length > 1) return 'uniq writes its second file'
  if (name === 'rg' && args.some((arg) => arg.startsWith('--pre'))) return 'rg --pre runs another program'
  return null
}

function gitRefusal(args) {
  const [subcommand, ...rest] = args[0] === '--no-pager' ? args.slice(1) : args
  if (!GIT_READERS.has(subcommand)) return `git ${subcommand ?? ''} isn't one of the git commands that only read`
  if (rest.some((arg) => GIT_REFUSED.test(arg))) return 'that option writes a file or runs another program'
  if (subcommand === 'branch' && !rest.every((arg) => BRANCH_LISTING.has(arg))) {
    return 'git branch may only list branches here'
  }
  return null
}

/** sed only prints a range of lines, as in `sed -n 10,40p file`, because its scripts can write and run things. */
function sedRefusal(args) {
  const [script, ...files] = args.filter((arg) => arg !== '-n')
  const printsLines = args.includes('-n') && SED_PRINT.test(script ?? '') && files.every((f) => !f.startsWith('-'))
  return printsLines ? null : 'sed is only used here to print lines, as in sed -n 10,40p file'
}

function refuse(reason) {
  const decision = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: decision }))
  process.exit(0)
}

const { tool_input: input = {} } = JSON.parse(readFileSync(0, 'utf8'))
const howTo =
  'The reviewer only runs commands that read: git diff, log, show, grep, status, blame and the like, ' +
  'and grep, rg, ls, cat, head, tail, wc, find and sed -n to print lines, with no output written to a file. ' +
  'Use the Read, Grep and Glob tools for files, or say in the report what you couldn’t check.'

try {
  const reason = parse(typeof input.command === 'string' ? input.command : '')
    .map(refusal)
    .find(Boolean)
  if (reason) refuse(`Refused, because ${reason}. ${howTo}`)
} catch (error) {
  refuse(`Refused, because ${error.message}. ${howTo}`)
}

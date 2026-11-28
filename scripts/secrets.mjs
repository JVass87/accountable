// The secrets check in `npm run check`: gitleaks over every commit on every branch, then over the
// files git would commit next. Files git ignores, such as .env, stay out of the second scan, and if
// one is ever committed the first scan finds it. gitleaks can't skip ignored files by itself, so the
// second scan reads a copy of the files that aren't ignored.
// With --staged, the pre-commit hook's check: only the changes staged for this commit.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function gitleaks(args, cwd) {
  // --verbose says where each leak is; --redact keeps the secret itself out of the output.
  const run = spawnSync('gitleaks', [...args, '--no-banner', '--redact', '--verbose'], { cwd, stdio: 'inherit' })
  if (run.error) {
    console.error(
      '\ngitleaks was not found. Install it, then open a new terminal window and run the check again:\n' +
        '  Windows: winget install Gitleaks.Gitleaks\n' +
        '  Mac:     brew install gitleaks\n' +
        '  Linux:   download it from https://github.com/gitleaks/gitleaks/releases\n',
    )
    process.exit(1)
  }
  return run.status === 0
}

function filesGitWouldCommit() {
  const list = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
  })
  return list.stdout.split('\0').filter((file) => file && existsSync(join(root, file)))
}

function scanWorkingTree() {
  const copy = mkdtempSync(join(tmpdir(), 'accountable-secrets-'))
  try {
    for (const file of filesGitWouldCommit()) cpSync(join(root, file), join(copy, file))
    return gitleaks(['dir', '.'], copy)
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
}

if (process.argv.includes('--staged')) {
  console.log('The changes staged for this commit:')
  process.exit(gitleaks(['git', '--pre-commit', '--staged'], root) ? 0 : 1)
}

console.log('Every commit on every branch:')
const historyIsClean = gitleaks(['git', '--log-opts=--all'], root)
console.log('\nThe files git would commit next, with changes not yet committed:')
const workingTreeIsClean = scanWorkingTree()
process.exit(historyIsClean && workingTreeIsClean ? 0 : 1)

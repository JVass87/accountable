// `npm run check`: formatting, lint, complexity, types and secrets, then everything `npm test` runs.
// `npm run check:quick` passes --quick, which leaves out the end-to-end tests.
import { runChecks, testChecks } from './run-checks.mjs'

const quick = process.argv.includes('--quick')

const staticChecks = [
  { name: 'Formatting, frontend (Prettier)', command: 'npx prettier --check .' },
  { name: 'Formatting, backend (ruff format)', command: 'uv run ruff format --check' },
  { name: 'Lint and complexity, frontend (ESLint)', command: 'npx eslint . --max-warnings 0' },
  { name: 'Lint and complexity, backend (ruff check)', command: 'uv run ruff check' },
  { name: 'Type check, backend (ty)', command: 'uv run ty check' },
  { name: 'Secrets (gitleaks)', command: 'node scripts/secrets.mjs' },
]

runChecks([...staticChecks, ...testChecks.filter((check) => !(quick && check.endToEnd))])

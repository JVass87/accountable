# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It's a short summary of the whole product as it stands today, with an index of the area files in `docs/specs/` that hold the detail, such as `docs/specs/deals.md`. Then read only the area files the current change touches.

- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: how code is written in this repo. Read it before you write or change code
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: each change has a folder named after its branch (`git branch --show-current`), with its `intent.md` (what the change is for) and `plan.md` (how it's built). Read only the current change's folder. The others record past changes, so don't read them

Update `docs/STATUS.md` when you finish a piece of work. Keep the spec up to date in the same change: if the work adds to the spec or departs from it, update each area file it affects, including the tests that `docs/specs/testing.md` lists, and `docs/spec.md` too when the summary or the index changes. A new area file goes in the index. A section or decision keeps its number when it moves, because the code cites it

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md` to improve the harness

## Commands

- `npm run dev`: checks the Supabase settings in `.env` (`DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; `.env.example` lists them), installs what's missing, starts the backend (port 8000) and the frontend (port 5173) against Supabase, and opens the app. It works on the team's live data, so anything typed while trying a change is real for everyone
- `npm start`: builds the frontend and runs the app the way Render does, from the backend alone at `http://localhost:8000`, against Supabase
- `npm run dev:test`: a test-mode copy of the app (a SQLite file of its own and a sign-in of the backend's own, never Supabase) on ports 5175 and 8002, for ui-check. `npm run dev:test -- --stop` stops it
- `npm run check`: runs every check: formatting (Prettier, ruff format), lint (ESLint, ruff check) with a cyclomatic complexity of at most 15 per function, types (tsc, ty), secrets (gitleaks, which must be installed), then everything `npm test` runs, with at least 80% unit test coverage. It carries on after a failure so you see them all, prints a summary, and exits with 1 if any check failed. Run it before you call a piece of work done; it must pass
  - `npm run check:quick`: the same without the end-to-end tests
  - `npm run format`: fixes the formatting (Prettier for the frontend, ruff format for the backend)
  - Fix what a check finds. Don't loosen a rule, skip a check, lower the coverage, or add a comment that switches a check off; if a rule doesn't suit this project, ask first
- `npm test`: the type check (tsc), the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright), with the same summary. The unit tests fail under 80% coverage
  - One check at a time: `npm run typecheck`, `npm run test:backend`, `npm run test:frontend`, `npm run test:e2e`
  - The end-to-end tests start their own copy of the app on ports 5174 and 8001 with `data/e2e.db`, so they can run while the app is open. They need Google Chrome installed
  - A test left focused with `.only` fails the run, because it would skip every other test
- `npm run seed`: resets the test data (`data/e2e.db`) to the sample data, in test mode only (`ACCOUNTABLE_TESTING=1`), after asking for `yes` (`npm run seed -- --yes` skips the question). It never touches Supabase
- The tests and ui-check never use `.env` or reach Supabase: they run in test mode

## Hooks

- **Pre-commit (lefthook, `lefthook.yml`), which `npm install` installs:** each `git commit` formats the staged files (Prettier, ruff format) and stages the result, then runs ESLint and ruff check on the staged files, tsc and ty on the whole project, and gitleaks on the staged changes. It leaves out the tests to stay quick. If it fails, fix what it found; don't skip it with `--no-verify`
- **Claude Code (`.claude/settings.json`, scripts in `.claude/hooks/`):**
  - When Claude finishes a turn, `npm run check:quick` runs. If it fails, Claude gets the failures and keeps working, once: the next time it finishes, it stops whatever the result
  - Edits to `.env` and `.env.local` and the like (not `.env.example`) are refused, and so is any shell command that names one. Tell the user what to change, and they edit it themselves

## Subagents

Two project subagents in `.claude/agents/`, both on Sonnet. Claude Code loads them when a session starts, so restart it after adding or changing one

- **reviewer:** reviews a branch, a commit or a range against `docs/REVIEW.md` and reports its findings by severity. It reads files and runs only commands that read: a hook in its own file (`.claude/hooks/read-only-bash.mjs`) refuses any other shell command. Use it at Deploy for the review
- **ui-check:** checks the app in the browser with the Playwright MCP server, page by page in light and dark mode, against the brand skill and the spec, and reports anything off-brand or broken. It starts and stops its own test-mode copy with `npm run dev:test`, and signs in as a made-up teammate; a hook in its own file (`.claude/hooks/ui-check-bash.mjs`) refuses any other shell command. Its screenshots go in `.playwright-mcp/`, which git ignores, and it has no tools that change code

## CI

- **GitHub Actions (`.github/workflows/ci.yml`):** one job, `check`, on every push to any branch. gitleaks scans every commit on every branch first, so a leaked secret fails the run straight away. Then `npm run check` runs on Ubuntu, with the end-to-end tests in the runner's own Google Chrome. A failed run keeps the Playwright report as an artifact. It uses no secrets
- If CI fails where your machine passes, read the error in the run and fix the root cause, as with any other check

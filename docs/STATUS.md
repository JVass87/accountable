# Status

## How to run

Accountable is shared by a small team on the web. Its sign-in and its data are on Supabase, and Render serves it. The person who looks after Accountable sets both up once, following the steps below, and adds each teammate. Everyone else just opens its address and signs in.

You can also run it on your own computer, against the same Supabase project: that's the team's live data, so anything you change there is real for everyone. The tests never touch it.

### 1. Install Node.js (once)

Accountable needs Node.js version 24 or later.

- **Mac:** go to https://nodejs.org, download the installer marked "LTS", open it and follow the steps.
- **Windows:** go to https://nodejs.org, download the Windows installer marked "LTS", open it and follow the steps. Keep the ticked options as they are.
- **Linux:** go to https://nodejs.org/en/download, choose "Linux" and follow the steps it shows for your system.

To check it worked, open a new terminal window (on Windows, "Terminal" or "PowerShell" from the Start menu; on Mac, "Terminal" from Applications, Utilities) and type `node --version`. It should show `v24` or a higher number.

### 2. Install uv (once)

uv runs Accountable's Python backend. It downloads the right version of Python by itself.

- **Mac and Linux:** in a terminal window, paste this and press Enter:

  ```
  curl -LsSf https://astral.sh/uv/install.sh | sh
  ```

- **Windows:** in PowerShell, paste this and press Enter:

  ```
  powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
  ```

Then close the terminal window and open a new one, and type `uv --version` to check it worked.

### 3. Set up Supabase (once)

1. Sign in at https://supabase.com and create a project on the free plan. Choose a region near your team, and keep the database password it asks for: you need it in step 4.
2. In the project, open **Authentication**, then **Sign In / Providers**. Leave **Email** on, and turn off **Allow new users to sign up**: teammates are added by you, and the key the browser signs in with is public.
3. Open **Project Settings**, then **JWT Keys**, and check the project signs with an ECC (P-256) key, as new projects do. Accountable checks each sign-in with it.

Accountable creates its own tables the first time it starts, fills them with the sample data, and turns on row-level security for each one, so nothing is reachable through Supabase's public key.

### 4. Write `.env` (once)

In the `accountable` folder, copy `.env.example` to a new file called `.env`, and fill in its three settings. git ignores `.env`, so it never leaves your computer.

- `DATABASE_URL`: in Supabase, click **Connect** at the top of the project, choose **Session pooler**, and copy the address that starts `postgresql://`. Put your database password in place of `[YOUR-PASSWORD]`. It must be the session pooler's address (port 5432), because Render can't reach the direct one.
- `SUPABASE_URL`: in **Project Settings**, **Data API**, the project's URL, such as `https://abcdefghijklmnop.supabase.co`.
- `SUPABASE_PUBLISHABLE_KEY`: in **Project Settings**, **API Keys**, the publishable key, which starts `sb_publishable_`. Never use the secret key.

If one is missing, `npm run dev` and `npm start` stop and say which.

### 5. Add a teammate

1. In Supabase, open **Authentication**, then **Users**, then **Add user**, **Create new user**. Enter their email and a password, tick **Auto Confirm User**, and create them. Give them the password yourself.
2. Set their full name, which shows on what they add and gives the initials on their menu: open **SQL Editor**, paste this line with their email and name, and click **Run**:

   ```
   update auth.users set raw_user_meta_data = raw_user_meta_data || '{"full_name": "Dana Whitfield"}' where email = 'dana@example.com';
   ```

   Anyone without a name shows as their email address. A new name shows once they next sign in.

To remove a teammate, delete them in **Users**. What they added keeps their name.

### 6. Run it on this computer

In a terminal window, go to the `accountable` folder (for example `cd Documents/accountable`) and type:

```
npm run dev
```

The first time, this downloads everything else Accountable needs, which takes a few minutes. The first start on a new Supabase project also creates the tables and loads the sample data. When it's ready, it says `Accountable is running at http://localhost:5173` and opens that page at the sign-in screen. Sign in with a teammate's email and password. Use the latest Chrome or Edge. Leave the terminal window open while you use it, and stop it with Ctrl+C.

If it says "Port 5173 is already in use", Accountable is probably still running in another terminal window. Use that one, or stop it there with Ctrl+C first.

`npm start` runs it the way Render does: it builds the app, then serves everything from one server at `http://localhost:8000`, without opening a browser.

Accountable needs an internet connection to reach Supabase. Only this computer can open it: nobody else on your network can.

### 7. Put it on the web with Render (once)

1. Put the repository on GitHub, if it isn't already.
2. Sign in at https://render.com, click **New**, then **Blueprint**, and choose the repository. Render reads `render.yaml`: one free web service in Frankfurt.
3. Render asks for `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Enter the same values as in `.env`, then **Apply**.
4. When it's deployed, open its `onrender.com` address and sign in. Give that address to your teammates.

Each push to the branch you chose deploys again, once CI has passed on it. On the free plan the service sleeps after 15 minutes without visits, and the first visit after that takes about a minute.

### For developers

- `npm run check` runs every check before a change is done: formatting (Prettier, ruff format), lint and complexity (ESLint, ruff check), types (tsc, ty), secrets (gitleaks), then everything `npm test` runs, with at least 80% unit test coverage. It carries on after a failure, prints a summary and exits with 1 if any check failed. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. It needs gitleaks: on Windows `winget install Gitleaks.Gitleaks`, on Mac `brew install gitleaks`, on Linux download it from https://github.com/gitleaks/gitleaks/releases. Then open a new terminal window.
- `git commit` runs a pre-commit hook, which `npm install` installs: it formats the staged files, then checks lint, types and secrets, in about 5 seconds. It needs gitleaks too.
- Each push to GitHub runs CI (`.github/workflows/ci.yml`): gitleaks over every commit first, then `npm run check`. A failed run keeps the Playwright report under the run's **Artifacts**. On a fork, open the **Actions** tab once to turn workflows on.
- `npm test` installs what's missing, then runs every check: the type check, the backend tests (pytest), the frontend tests (Vitest) and the end-to-end tests (Playwright, in the installed Google Chrome). It runs all four even when one fails, prints a summary, and exits with 1 if any failed. `npm run typecheck`, `npm run test:backend`, `npm run test:frontend` and `npm run test:e2e` run one at a time. Every unit test must take under a second on this computer.
- **Test mode** (`ACCOUNTABLE_TESTING=1`) never reads `.env` or reaches Supabase: it keeps its data in a SQLite file and signs in the sample data's made-up teammates (`maya.ito@example.com`, `jordan.hayes@example.com`, `leo.martins@example.com`) with the password `teammate`. The end-to-end tests start their own copy that way, with `npm run dev` on ports 5174 and 8001 and `data/e2e.db`, so they can run while the app is open. `npm run dev:test` starts one on ports 5175 and 8002 with `data/ui-check.db`, for the ui-check subagent, and `npm run dev:test -- --stop` stops it.
- `npm run seed` resets the test data to the sample data, in test mode only: `ACCOUNTABLE_TESTING=1 npm run seed` resets `data/e2e.db`, after asking first. It never replaces the team's data on Supabase.

## MVP

- **Plan: done.** `docs/changes/mvp/intent.md` is updated with the answers from the interview: required links, what deleting does, stage probabilities, close dates and contact status on Won or Lost, timelines that roll up, Won and Lost columns limited to 30 days, B2B software sample data, setup, a confirmation before reset, and supported browsers.
- **Design: spec agreed.** `docs/spec.md` has the requirements and the design. The eight concerns from the first draft are settled, and the decisions are at the top. It's been checked against the problem and the open questions in `docs/changes/mvp/intent.md`.
- **Design: done.** Three mockups of the dashboard and pipeline are in `docs/mockups/`. Mockup 3, "Midnight band", is chosen for both, and `docs/spec.md` section 4.7 records the choice and what the build takes from it.
- **Build: plan written.** `docs/changes/mvp/plan.md` has the files that change, the order of work in eight phases, the risks and the proof.
- **Build: done.** All eight phases of `docs/changes/mvp/plan.md` are built, and `npm test` passes: 218 backend tests, 64 frontend tests and 46 end-to-end tests. Next: the Test stage, including the checks by hand below.
- **Test: `npm test` runs everything.** It runs the type check and all three test suites even when one fails, prints a summary and exits with 1 if any failed (`scripts/test.mjs`). This was proved by planting a failing test in each suite, including a type error: all four checks ran, each one failed, and the exit code was 1. A test left focused with `.only` also fails the run. With the planted tests removed, all four pass.
- **Test: compared with mockup 3.** Playwright screenshots of the dashboard and pipeline at 1280 pixels, with fresh sample data on the mockup's own date, were compared with the mockup's screenshots, and the boxes of the band, panels, charts, lists and columns measured on both. Twelve differences were fixed: the chart geometry (line, funnel and bars), the list heights, spacing and order, the pipeline band's height and the columns' place, "Closed in the last 30 days" under the hairline, and the sample data behind the funnel and two cards' contacts. Every box measured now matches to within a pixel, except where the spec asks for a difference: expected revenue (hand-set probabilities), the column headings' "Expected" line, and columns that scroll in a short window.

### What's built

- **The one command.** `npm run dev` checks Node.js and uv, installs the npm packages when they're missing or out of date, starts the backend (FastAPI on 127.0.0.1:8000) and the frontend (Vite on 127.0.0.1:5173), waits until both answer, and opens the browser. A second `npm run dev` stops with "Port 5173 is already in use. Is Accountable already running in another window?"
- **The backend** (`backend/accountable/`) holds every rule in spec section 3: required fields and links, unique organization names, the stage-change rules in one function (`apply_stage_change`), deleting in a set order with its counts and blocks, the three timelines, the 30-day Won and Lost columns, every dashboard figure, and the sample data. Each request is one transaction.
- **The sample data** follows mockup 3: 17 organizations in 11 industries (three with contacts but no deals), 48 contacts, 48 deals (24 open with 4 late, 16 won, 8 lost, two lost from each stage) and 198 activities, 117 of them stage changes that match each deal's history. Loaded on the 27th of a month, the dashboard shows the mockup's figures: $134,000 won this month, $1,349,500 open pipeline, a 56% win rate, and the funnel from $2,342,500 at New down to $741,500 Won. Expected revenue is $694,850 where the mockup shows $682,550, because four probabilities are set by hand (spec 3.11). The dates move with the load day, and the rules hold on any day, which `test_seed.py` checks on five load days.
- **The frontend** (`frontend/src/`) has the five sections in the Midnight band of mockup 3: the dashboard with its four figures, sparkline, line chart, funnel, stacked bars, follow-ups and recent activity; the three tables with search, sorting, pages of 50 and the address keeping the view; the three record pages with their linked records and timelines; and the pipeline with dragging by mouse and keyboard, instant figures, and the card put back if the backend refuses.

### Decisions made during the build

- **Vite 8 refuses to start a second dev server for the same project**, even on another port. That would stop the end-to-end tests running while the app is open, which spec 4.1 promises. The frontend's `dev` script passes `--bypass-lock`; the preflight's port check still stops a second copy of the app with a plain message.
- **`npm test` runs the preflight first** (without the port check), so it works from a clean clone with nothing installed.
- **The console stays free of errors by checking first.** Chrome logs every 4xx answer as a console error, so the frontend checks what it can before it asks: required fields, duplicate organization names, and moving a main contact to another organization. Record pages read from the cached lists, so the address of a deleted record shows "doesn't exist any more" without a 404 request. The backend still enforces every rule.
- **The pickers in forms are native selects**, not Radix Select. They're accessible and keyboard-friendly as they are, and the end-to-end tests can choose options the way a person does. Radix is used for the dialogs.
- **Dashboard follow-ups and recent activity were built in Phase 5**, not Phase 7, so success criterion 6 passed end to end at the end of that phase.
- **Each pipeline column scrolls by itself** once its cards no longer fit the window (spec 3.9), and the page doesn't scroll while a card is dragged. The columns are sized so the whole board fits the window, and a column that scrolls fades at its foot. At 1280 by 800 this shows about four and a half cards per column; in a window 980 pixels tall every card shows, as in the mockup's full-page screenshot.
- **Dragging goes by what's under the pointer.** In the gap between two columns a card keeps its last target, and off the board it has none. Going by what the dragged card overlapped made it bounce between two neighbouring columns until React stopped it, at some window heights. The keyboard still goes by overlap, since it puts the card right on its target.
- **Follow-ups and recent activity fade at the foot** while there's more to scroll to, as in mockup 3. It's a fade of the list's own edge, not a gradient fill.
- **The pipeline handles the left and right arrow keys itself**, moving a picked-up card to the next column at the same height. dnd-kit's own handling measured the lifted card and could move it down a column instead.

### Left over

- pytest shows one warning: Starlette now asks for `httpx2` instead of `httpx` for its test client. The plan names `httpx`, so it stays until someone decides to switch.
- **Checks by hand** (plan, Proof): follow "How to run" on a computer that has never run Accountable, in Chrome and in Edge; compare the app with mockup 3 by eye at 1280 and 1920 pixels wide; use every section as a salesperson would with the console open; run it with the network off; and stop it with Ctrl+C in a real terminal window, start it again and check the last change is still there. The end-to-end tests stop the app the way Playwright does, which frees both ports on Windows, but Ctrl+C itself hasn't been pressed in a terminal yet.

## Harness

- **Docs reorganized for future changes.** The MVP's intent and plan moved to `docs/changes/mvp/`. `docs/spec.md` now describes the whole product as it stands today. It opens with the problem from the intent, and no longer defers to the intent. Its section and decision numbers are unchanged, because the code cites them. It also catches up with the build: the settings, the testing reset route, native selects, the pipeline's scrolling columns, dragging and arrow keys, the fades, the frontend's checks before a request, `npm test`'s summary, and the exact sample data. `AGENTS.md` says to read the spec first, and to read only the current change's folder in `docs/changes/<branch name>/`. `docs/REVIEW.md` flags code the spec doesn't describe. No code changed.
- **Coding standards.** `docs/STANDARDS.md` says how code is written in this repo. `AGENTS.md` points to it, and `docs/REVIEW.md` has a pass that checks each change against it.
- **`npm run check` enforces the standards.**
  - **The commands.** `npm run check` runs formatting (Prettier, ruff format), lint with a cyclomatic complexity of at most 15 (ESLint with the recommended TypeScript, React Hooks and jsx-a11y rules, failing on warnings; ruff check with C901), types (tsc, ty), secrets (gitleaks), then `npm test`'s checks. The unit tests now fail under 80% coverage. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. `scripts/run-checks.mjs` holds the runner that `npm test` and `npm run check` share. `AGENTS.md` says to run `npm run check` before calling work done, and to ask before loosening a rule.
  - **The secrets check.** gitleaks scans every commit on every branch, then a copy of the files git would commit next (`scripts/secrets.mjs`). gitleaks can't skip git-ignored files by itself, so `.env` is left out by git's own ignore rules rather than an allowlist. That way a `.env` that was ever committed would still be found. This was proved in a scratch repo: a key in a git-ignored `.env` passed, a key in a new file failed, and a `.env` force-committed on another branch failed.
  - **Proof.** `npm run check` passes all 10 checks:
    - pytest: 218 tests, 96% backend coverage, lines and branches.
    - Vitest: 346 tests, 99.2% statements, 96.1% branches, 99.2% functions, 99.6% lines.
    - Playwright: 46 tests.
    - A planted badly formatted function with a complexity of 17, in both the frontend and the backend, made `npm run check:quick` fail at Prettier, ESLint and ruff check and exit with 1, while the other checks still ran.
  - **What the checks found, fixed without loosening a rule:**
    - Four forms reset themselves in an effect when their dialog opened. Their fields now mount fresh each time the dialog opens, so no effect is needed.
    - The forms use `useWatch` instead of `watch()`.
    - The delete dialog, the deal form and the pipeline's drop target were split into smaller functions.
    - The pipeline no longer writes a ref while it renders.
    - The card on the board names its button role itself.
    - `DataTable`'s `any` became a real type.
    - The backend reads new rows' ids through one helper, and its three `# type: ignore` comments are gone.
    - The end-to-end console check is one fixture instead of two.
    - Two bugs turned up along the way. A second delete on the same page showed no counts, because the dialog kept the first delete's state. The Dashboard tab was read aloud as "Dashboard3 overdue follow-ups".
  - **Versions.** ESLint stays on 9, because jsx-a11y doesn't support 10 yet. typescript-eslint can't read TypeScript 7, so the repo root has TypeScript 6.0 for ESLint alone, and `tsc` in `frontend/` stays on 7.
  - **Line endings.** On Windows, git checks files out with CRLF, so Prettier keeps each file's line endings (`endOfLine: auto`).
  - **Left over:** after deleting from a record page, "doesn't exist any more" shows for a moment before the table appears, because React Router changes the page inside a transition. It's left as it is.
- **Hooks give feedback in the loop.**
  - **Pre-commit (lefthook 2.2.2, `lefthook.yml`).** `npm install` installs it, through lefthook's own install step and the `prepare` script. It formats the staged files (Prettier, ruff format) and stages the result, then runs ESLint and ruff check on the staged files, tsc and ty on the whole project, and gitleaks on the staged changes (`scripts/secrets.mjs --staged`). No tests, so a commit takes about 5 seconds. lefthook is pinned to 2.2.2 because the two newer releases came out only days before.
  - **Claude Code (`.claude/settings.json`, `.claude/hooks/`).** A Stop hook runs `npm run check:quick` when Claude finishes a turn, about 2 minutes. If it fails, Claude gets the output of the failed checks and the summary, and keeps working. On the next stop Claude Code sets `stop_hook_active`, and the hook lets it stop without running again. A PreToolUse hook refuses edits to `.env` and `.env.*` other than `.env.example`, through Write, Edit, MultiEdit and NotebookEdit, and any Bash or PowerShell command that names one. A script that Claude writes and then runs could still change the file, so the hook is a guard rail rather than a wall.
  - **Proof, pre-commit.** Real commits in a scratch clone:
    - The whole change committed.
    - Badly formatted TypeScript and Python were committed formatted.
    - For a file only partly staged, only the staged part was formatted and committed, and the rest stayed unstaged.
    - A commit was blocked by each of these: a lint error, a function with a complexity of 17, a tsc error, a ty error, a ruff error, a GitHub token, and gitleaks missing (with its install message).
    - A docs commit went through while an unformatted, lint-failing file sat unstaged.
    - `--no-verify` skipped the hook.
    - tsc and ty check the whole project as it is on disk, so a type error in a file you aren't committing still blocks the commit.
  - **Proof, Claude Code.**
    - **The `.env` hook.** Fed the JSON Claude Code sends, it decided 24 cases correctly (`.env`, `.env.local` and `.ENV` through each file tool and through Bash and PowerShell; `.env.example`, `.envrc` and ordinary commands let through). In a live session it refused a Write, a Bash redirect and a PowerShell `Set-Content` to scratch `.env` files, and created nothing.
    - **The Stop hook.** With failures planted, it blocked and handed back only the failed checks. A headless `claude -p` session with a planted Prettier failure showed the real loop: the session said "ready", the hook blocked it with the failure, the session replied, and the hook let it stop two seconds later without rerunning.
  - **Seen once:** in one `npm run check:quick` run, two Vitest tests (the dashboard's empty follow-ups, and a card dropped where it started) timed out at 5 seconds. Both normally take about 150 ms, and they passed on every rerun, so the machine probably stalled for a moment.
- **CI runs every check on GitHub.**
  - **What runs.** `.github/workflows/ci.yml` has one job, `check`, on every push to any branch. It has read-only access and no secrets.
  - **Secrets first.** It checks out every commit and installs gitleaks 8.30.1, checking its SHA-256 against the release's checksums. It then scans every commit on every branch before anything else is installed.
  - **Then everything else.** Node 26 (`actions/setup-node@v7`, with the npm cache), uv (`astral-sh/setup-uv@v10.4.0`, its latest release, which installs the latest uv), `npm ci`, `uv sync --locked`, and `npm run check` with the runner's Google Chrome.
  - **Playwright report.** On CI, Playwright also writes an HTML report (`playwright.config.ts`), and a failed run uploads it for 14 days.
  - **Timeout.** A run that hangs stops after 40 minutes.
  - **Proof.**
    - Prettier parses the workflow as YAML.
    - Every action version it names exists on GitHub.
    - The gitleaks install step, run as written in a scratch folder, downloaded gitleaks, verified it and unpacked it. A tampered archive or a missing checksum line failed the step.
    - The scan step's command passed on a clean clone. It failed on a clone with a fake key committed only on another branch.
    - `CI=true npm run check` passed all 10 checks and wrote the HTML report.
  - **Proof on GitHub, in the fork:**
    - **`harness`:** passed all 10 checks on Node 26 in about 3 minutes, with 46 end-to-end tests in 105 seconds.
    - **`make-it-fail`, with a fake key committed past the hook:** failed at the gitleaks scan 8 seconds after it started (`stripe-access-token` in `frontend/src/main.tsx`), and skipped every later step.
- **The harness improves itself.** `docs/IMPROVE.md` is run at Deploy, after the review fixes and before the merge. Mistakes that happen twice become corrections in `AGENTS.md` or `docs/REVIEW.md`, a suggested change to `docs/STANDARDS.md`, or a new check. A mistake seen once goes under "Seen once" in its change's section here, so the next round can tell when it comes back. `AGENTS.md` says to follow it.
- **Two subagents** in `.claude/agents/`, both on Sonnet, described in `AGENTS.md` and spec 4.8.
  - **reviewer** (`reviewer.md`) reviews a branch, a commit or a range against `docs/REVIEW.md` and reports by severity. Its tools are Read, Grep, Glob and Bash. A PreToolUse hook in its own file runs `.claude/hooks/read-only-bash.mjs`, which reads each shell command, quotes included. It refuses anything but a short list of readers, any output written to a file (only `>/dev/null` and `2>&1` pass), and any command run inside another (`$(…)`, backticks, `<(…)`). It also refuses the options that let a reader write or run something: `git diff --output`, `git grep -O`, `find -exec` or `-delete`, `sed` other than `sed -n 10,40p`, `sort -o` and `rg --pre`. `git branch` may only list. It only takes away: a command it lets through still goes through Claude Code's usual permissions.
  - **ui-check** (`ui-check.md`) checks the running app with the Playwright MCP server, in light mode and then dark mode at 1280 wide. It covers the dashboard, the three tables, a record page of each kind, the pipeline, the deal form and the 404 page. Its tools are Read, Grep, Glob and the Playwright tools it needs, so it can't write code. It names each screenshot `.playwright-mcp/<page>-<mode>.png`. Playwright MCP 0.0.86 saves a named file relative to the project root, not its output folder, so a bare name would land where `git add .` picks it up. It leaves the browser in light mode when it's done.
  - **Proof.** Fed the JSON Claude Code sends, the reviewer's hook decided 85 cases correctly. It let through 34 commands that read, such as `git show HEAD:docs/spec.md | sed -n 1,40p`, `git log --grep="Deploy: harness improved"`, `grep 'a > b'`, `2>/dev/null || true` and a comment. It refused 51 that write or run something: `rm`, `git checkout`, `git branch new-branch`, `git diff --output=…`, `git -c diff.external=…`, `GIT_EXTERNAL_DIFF=… git diff`, `> notes.txt`, `&> out.txt`, `| tee`, `$(rm …)`, a background `&`, `find -delete`, `sed -i`, `sort -o`, `npm test`, a here-document and an unclosed quote. ESLint and Prettier pass on it. Both agent files' frontmatter parses as YAML.
  - **Tried in a session.** ui-check looked at the dashboard and the pipeline in both modes. The reviewer reviewed the commit "Deploy: harness improved", ran only commands that read, and found no Important issues.
  - **What they found, fixed:**
    - **The dashboard scrolled sideways by 15 pixels in a 1280-pixel window** (ui-check), and so did the three tables. The body had a minimum width of 1280 pixels, but a vertical scrollbar takes 15 of them. The minimum now leaves the scrollbar out (`styles.css`). A 1280 window fits, and a narrower one still scrolls sideways at the layout's width (1265 pixels in an 1100 window). The end-to-end tests had missed it, because Playwright hides Chrome's scrollbars. `e2e/screens.spec.ts` shows them and checks every section; before the fix it failed on the dashboard and the three tables. Spec 3.12 now says a 1280 window doesn't scroll sideways, and 4.8 lists the test.
    - **Spec 4.8 left out four dark mode tests** (reviewer), one of the dark mode review's nits. 4.8 now lists them.
    - **Proof.** `npm run check` passes all 10 checks, with 52 end-to-end tests.

## Dark mode

- **Plan: done.** `docs/changes/dark-mode/intent.md` agreed.
- **Design: done.** `docs/spec.md` has decisions 9 and 10, 3.13, the dark column in 4.6, and how the two modes are built in 4.4.
- **Build: done.** All six phases of `docs/changes/dark-mode/plan.md` are built.
- **Review: done.** No Important findings. Three nits weren't fixed, and are under "Left over".
- **Harness improved** (`docs/IMPROVE.md`). The spec not describing what was built has now happened twice. In the MVP, the review found the API docs pages missing from the spec, and the spec had to catch up with the build when the docs were reorganized. In this change, spec 4.8 lists only some of the dark mode tests. `AGENTS.md` now says to update the spec along with the work, tests included. The two mistakes seen only once are under "Seen once". `docs/IMPROVE.md` now says where to find what went wrong, and to record a mistake seen once so the next round can tell when it happens again.

### What's built

- **The button.** A square "Dark mode" button in the band on every page, between today's date and "Add deal", with a moon in light mode and a sun in dark mode, and `aria-pressed` while dark mode is on (`components/DarkModeButton.tsx`). Each click switches the whole page at once and stores the choice in local storage under `accountable-theme` (`lib/theme.ts`).
- **No flash of light mode.** A short script in `frontend/index.html` reads the choice and sets `data-theme="dark"` and `color-scheme: dark` on `<html>` before the app's code or styles load. A browser that refuses local storage opens in light mode, and the button still works until the page closes.
- **Every color is a token.** The colors that were written into the code (stage and status colors, the charts, the timeline's icons, the late dates, the dialogs' veil) now use the tokens in `styles.css`. New tokens: `raised`, `scrim`, `band`, `ink-on-bright`, `focus`, `info-text`, `alert-text`, `stage-lost`, `chart-grid`, `chart-cursor`, `dot-idle`, `shadow-panel` and `shadow-lift`. A `:root[data-theme='dark']` block gives each its dark value.
- **A lint rule keeps it that way.** ESLint fails any string or template in `frontend/src` that contains a hex, `rgb()` or `hsl()` color. It was checked against hex, `rgb()`, `hsla()` in a template, a JSX attribute and a Tailwind arbitrary value, all caught, while `var(--color-ink)`, `black` and `#root` pass.

### Decisions made during the build

- **The shadows' colors are tokens.** Tailwind copies a shadow's color into each `shadow-*` class, so a dark value for `--shadow-panel` would never reach the page. The colors are `--color-shadow-panel` and `--color-shadow-lift`, which the classes refer to.
- **Messages after an action change only in dark mode.** Pointing Sonner's variables at `raised` and `ink` in both modes would have turned light mode's message text from Sonner's near-black to Midnight, and light mode had to stay as it was. So the override applies under `data-theme="dark"` only. Spec 4.4 says so.
- **The baseline was taken twice.** The first light-mode baseline was taken on Nov 28 and matched after Phase 1. The day changed before Phase 6, so the baseline was taken again from the code before this change (a temporary git worktree of the plan's commit), as the plan's Risks allow.
- **The Phase 6 comparison hides only the button**, with `display: none`, instead of the whole corner of the band. The date and "Add deal" then sit where they did before, so the whole page, corner included, is compared.

### Proof

- **`npm run check` passes all 10 checks:** formatting, lint with the new rule, types, secrets, 218 pytest tests, 360 Vitest tests (99.2% statements, 96.3% branches, 99.2% functions and 99.6% lines covered) and 51 Playwright tests, 5 of them new. One existing test changed: the dashboard's "how long ago" test now sets its own clock (see "Seen once").
- **Light mode is unchanged.** At 1280 by 800, with fresh sample data, full-page screenshots of the dashboard, the three tables, one record page of each kind, the pipeline and the deal form in a dialog match the code before this change with zero pixels different, with the dark mode button taken out. With the button showing, the dashboard differs by 382 pixels, so the comparison does catch a change. Clock times in timelines are masked, because they follow the minute the data was loaded.
- **Dark mode by eye**, at 1280 and 1920 wide: every section and record page, the deal, activity and delete dialogs with errors and focus, a message after an action, the connection banner, the three charts' tooltips, a card being dragged and a keyboard move, focus rings, hover on rows and icon buttons, and the follow-up checkboxes. Fields report `color-scheme: dark`, so Chrome draws its own selects, date pickers and checkboxes dark. Nothing stayed light, and no value needed changing after the first pass.
- **Contrast in dark mode**, calculated: Sea Mist ink 14.44:1 on the panels, 11.24:1 on the page and 8.30:1 on Midnight; `ink-muted` 8.72, 6.78 and 5.01; every `-text` color at least 5.10 on all three; Sea Mist on each dark tint at least 9.16; the focus ring at least 5.10 against everything it sits on. These match spec 4.6.
- **Tests.** `theme.test.ts` (8 tests), `DarkModeButton.test.tsx` (5) and one more in `Layout.test.tsx`. `e2e/dark-mode.spec.ts` (5): light by default and both ways, remembered after a reload, in another section and after the test reset, opens dark from `index.html` alone with the app's code blocked, ignores the device's setting, and works with local storage refused. With the storage key in `index.html` changed, the two tests that depend on it fail.
- **Screenshots** of the dashboard and the pipeline in both modes are in `docs/changes/dark-mode/`.

### Left over

- **Checks by hand in a real browser.** The pass by eye was done on Playwright screenshots in Chrome. The browser's own pickers, once opened, are drawn by the operating system and can't be screenshotted, so open a select and a date picker in dark mode by hand, and try it in Edge.
- New and Lost are two greys 1.5:1 apart in dark mode, and the black panels sit 1.3:1 from the page, as the spec accepts. Neither caused trouble in the screenshots.
- **The review's nits, not fixed:**
  - The lint rule catches hex, `rgb()` and `hsl()` colors only, as spec 4.8 says. A named color such as `'red'`, `oklch()` or `color-mix()` still gets through.
  - The dark override for messages covers Sonner's background, border and text. A message with a description or an action button would use Sonner's own fixed greys, which don't show on Midnight. No message uses either today.
  - Spec 4.8 didn't list three of the end-to-end tests in `e2e/dark-mode.spec.ts`: opening dark with the app's code blocked, ignoring the device's setting, and local storage refused. It also left out the check after the test reset. Fixed later, under Harness, "Two subagents".

### Seen once

- **A test depended on the time of day.** The dashboard's "how long ago" test, written in the MVP, built its times from the real clock. Between midnight and 2 AM its "2 hours ago" fell on yesterday, and it failed. CI runs in UTC, so a push in those hours would fail the same way. The Stop hook caught it, and the test now sets its own clock. If another test fails on the real clock, try a fixed clock for every frontend test in `frontend/src/test-setup.ts`, the way the backend tests have a fixed today, so no test can depend on the real clock.
- **Work was called done with a check failing.** The build's report said 9 of the 10 checks passed. It left that test failing, because the plan asked for every existing test to pass unchanged. `AGENTS.md` says `npm run check` must pass before work is done, and the Stop hook sent the work back. If it happens again, `AGENTS.md` should say that its rules win over a plan, and that the report says where the plan was set aside.

## Multi-user

- **Plan: done.** `docs/changes/multi-user/intent.md` agreed.
- **Design: the spec split by area.** `docs/spec.md` is now a short summary of the whole product (the problem, the product, the scope and room for later) with an index. The detail is in eleven area files in `docs/specs/`: running, records, organizations, contacts, deals, activities, pipeline, dashboard, look and feel, architecture and testing. The text moved without changing. Each section and decision keeps its number, because the code cites them, and the index says which file holds each. Sections 3.1 Records and 3.8 Record pages are split by record: what every record shares is in `records.md`, and each record's fields and page are in its own file. A script checked that every line of the old spec is in exactly one new file. The only changes are headings, the decisions' numbers moved inside the bold so they survive outside one numbered list, and the spec's opening, which now describes the split. `AGENTS.md` says to read `docs/spec.md` first, then only the area files the change touches, and to keep the files a change affects up to date in the same change. `docs/REVIEW.md`'s two spec passes cover the area files. The reviewer and ui-check subagents now read the area files. No code changed.
- **Design: the spec describes the change, with concerns open.** `docs/spec.md` and the area files describe Accountable once this change is merged: sign-in and the menu in a new area file, `docs/specs/sign-in.md` (3.14, 3.15, 4.9), search in `records.md` (3.16), deploying to Render in `running.md` (4.10), and decisions 11 to 16. The concerns raised with it are still to be settled.
- **Build: plan written.** `docs/changes/multi-user/plan.md` splits the work into seven parts, each owning its own files, so separate agents can build them at once. It orders the work in three phases (sign-in and the database, then search, then the menu), makes the case for five new packages, and lists the risks and the tests that prove it. Three questions from Design are open at the top of its Risks.
- **Build: the plan's three questions answered.** The Supabase project is in Frankfurt, so `render.yaml` puts the service there. `npm run seed` runs in test mode only, so it can never replace the team's data. ui-check's shell is limited to `npm run dev:test` and `npm run dev:test -- --stop`.
- **Build: done, in the plan's order, by one agent rather than seven.** All three phases of `docs/changes/multi-user/plan.md` are built: sign-in and the database, then search, then the user menu. Some checks by hand against Supabase are still to do (see "Left over").
- **Test: done.** One end-to-end test that counted before its list had loaded was fixed (see "Seen once"), and ESLint now skips the built app in `frontend/dist/`. ui-check checked the sign-in screen and every page signed in as Maya Ito, in both modes: nothing broken or off-brand, no console errors, and three minor points under "Left over". Through Supabase's MCP server, the live project has the five tables and Alembic's, with the sample data, row-level security on every one and no grants to `anon` or `authenticated`.
- **Review: done.** No Important findings. Of the three nits, the first (the backend accepts ES256 tokens only) is settled by Risk 5 under "Proof". The other two weren't fixed, and are under "Left over".
- **Harness improved** (`docs/IMPROVE.md`). Two mistakes have now happened twice.
  - **A turn ended with work still running in the background:** ui-check in the test session, and a full `npm run check` at Deploy. Both times the Stop hook's `npm run check:quick` ran beside it and failed, on the one-second limit and on Vitest's coverage folder being in use. `AGENTS.md` now says to run the checks in the foreground, and to run the hook's check again once ui-check has finished. A tool can't see a background subagent, so this is an instruction rather than a check.
  - **The docs fell behind the build again,** after the MVP and dark mode. Spec 4.8 gets two of Vitest's settings wrong, and `docs/TECH_STACK.md` still describes SQLite on one computer. The test session noticed the first, but only mentioned it in its report, so it was lost. `AGENTS.md` now names `docs/TECH_STACK.md`, and says that a disagreement left unfixed goes under "Left over". `docs/REVIEW.md` has the reviewer check the spec's limits and settings against the code.
  - Unit tests tripping the one-second limit aren't counted, since plan Risk 3 named and handled it. The two mistakes seen once are under "Seen once". `docs/IMPROVE.md` now says where the earlier sessions' transcripts are and how to search them.

### What's built

- **The database.** PostgreSQL on Supabase through SQLAlchemy Core, or a SQLite file in test mode and the tests. Two Alembic migrations, configured in code: the five tables (`users`, and `created_by` and `updated_by` on the four record tables), and row-level security on every table on PostgreSQL. On start, the migrations not yet run and, on a new database, the sample data happen in one transaction (`db.prepare_database`). SQLite does table changes inside the transaction too, so a first start that fails half-way leaves nothing behind there as well.
- **Sign-in in the backend** (`auth.py`). Every route but `/api/health` and `/api/config` needs a token, checked against Supabase's signing keys (ES256, fetched and kept in memory, fetched again for an unknown key at most every 30 seconds), its audience, issuer and expiry. The person's row in `users` is brought up to date from each token, writing only on a change. Every write takes a `Stamp` (the time and the person), so each record keeps who added it and who changed it last; the API sends both as `{id, name}`. Test mode has its own sign-in for the three made-up teammates (`maya.ito@example.com`, `jordan.hayes@example.com`, `leo.martins@example.com`, password `teammate`), with tokens signed by a key the backend makes when it starts, and it refuses to start with `PORT` set.
- **The team's time zone.** `ACCOUNTABLE_TIME_ZONE`, Europe/Paris by default, gives today in the backend (`clock.py`) and every date and time in the frontend (`@date-fns/tz`). A time typed in a form is read as Paris time: in the hour that happens twice it's the first, and in the hour that's skipped it moves on an hour, whatever the computer's own zone.
- **Sign-in in the frontend** (`src/auth/`). The sign-in screen, Supabase Auth's HTTP API with `fetch` (sign in, renew a minute before the token runs out, sign out of this browser only), the session in local storage (or memory, if the browser refuses), the token on every request, a 401 ending the session, and other tabs following a sign-in, renewal or sign-out.
- **Who added it.** "Added by Maya Ito on Nov 20, 2026. Last changed by Leo Martins on Nov 27, 2026." under each record's details, "by Maya Ito" after each timeline entry's time, and on each recent activity.
- **Search** in the band: a combo box over the three lists, matching as the tables do, five a group with "See all", the keyboard, and the lists fetched again on focus.
- **The menu** under your initials: name and email, Light, Dark and System, and Sign out. `index.html` applies the choice before the first paint and follows the device while System is chosen. The dark mode button is gone.
- **Running it.** `npm run dev` and `npm start` check `.env` and stop with a plain message naming what's missing; `npm start` builds the frontend and serves everything from FastAPI at port 8000, as Render does. `npm run dev:test` starts and stops ui-check's own test copy. `render.yaml` describes the Render service.
- **New packages,** as the plan made the case for: `psycopg[binary]`, `alembic`, `pyjwt[crypto]` and `tzdata` in the backend, and `@date-fns/tz` in the frontend.

### Decisions made during the build

- **The search field narrows from 200 pixels** when the band is short of room (about 150 at 1280 with a scrollbar), and the band's gaps went from 28 to 24 pixels, and from 16 to 12 on its right. At 240 pixels, then at a fixed 200, the page didn't scroll sideways, but the date wrapped onto two lines and the menu button was squeezed to 20 pixels. `screens.spec.ts` now checks both. Spec 4.7 says so (the plan's Risk 10).
- **Row-level security covers Alembic's own `alembic_version` table too,** since it sits in the same schema as the others.
- **`/api/testing/reset` needs a token** like every other route, so test mode has only three open routes: health, config and its sign-in.
- **When Supabase can't be reached for its signing keys,** the request gets 503 with "Accountable can't reach its sign-in service. Try again in a moment.", rather than a 401 that would sign the person out.
- **The built app** is served with `accountable-serve --built`, which Render's start command and `npm start` pass, rather than whenever `PORT` is set.
- **The unit tests got faster rather than the limit looser.** The backend's tests share known data across a module and copy the file, the dashboard's known data is built through the services rather than the API (`ServiceMake` in `conftest.py`), and their SQLite files skip waiting for the disk and keep their journal in memory. The bad-token test runs once for each route and kind of token, from a route list made once as the tests are collected, rather than describing the app in a test. The sample data's activities go in with one statement each for the stage changes and the rest, so a full load takes about a tenth of a second, which also speeds up each end-to-end test's reset. The frontend's tests type without user-event's pause between keystrokes (`user()` in `test-utils.tsx`), the paging tests start on the short second page, and locally Vitest runs on a quarter of the processor's threads.
- **The menu isn't modal,** because Radix's scroll lock hid the page's scrollbar and shifted the page each time it opened.
- **A wrong password's refusal is the one console error a test expects,** because Chrome logs any 4xx answer and only the server can say a password is wrong.

### Proof

- **Risk 5, Supabase's signing keys:** the project's public keys address lists one ES256 key (P-256), which is what the backend accepts. Its `public` schema was empty before any start.
- **Step 1.3:** in a copy with no `.env`, `npm run dev` and `npm start` both stopped with "Accountable needs its Supabase settings in .env: DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Missing: DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY. ...", and with one of them set it named only the other two.
- **`npm run dev:test`** started the test copy on port 5175 in test mode (`/api/config` said `"sign_in": "test"`, `/api/me` without a token got 401), and `--stop` stopped it. Its hook let through only the two commands, out of six tried.
- **In the browser, by me, at 1280 wide:** the sign-in screen in both modes, signing in at `/deals/3` opening that deal, the dashboard, the open menu, Dark from the menu, the search's matches in dark mode and "You're signed out." Screenshots in `.playwright-mcp/`. The console had no errors or warnings.
- **Tests,** all passing when the machine is cool: 515 pytest tests (98% coverage), 203 of them the bad-token test run once for each route and kind of token, 449 Vitest tests (98.6% statements, 94.2% branches), and 68 Playwright tests, 21 of them new (sign-in, search, the theme, who added, the seed's question and the band's controls), with the 5 dark mode tests replaced. Lint, formatting, types and secrets pass.

### Left over

- **The checks by hand against Supabase.** The tables, the sample data and row-level security are confirmed (see "Test: done"). Not recorded yet: signing in with a real account, adding a record and seeing your name on it, `npm start` at `http://localhost:8000`, the end-of-phase-3 checks in the plan's Proof, and at Deploy, the Blueprint on Render.
- **Supabase's security advisor warns that leaked password protection is off.** It refuses passwords found in known breaches. It's in Supabase's Auth settings, not the code, and may need a paid plan.
- **Spec 4.8 doesn't match `frontend/vite.config.ts` in two places.** It says the time limit is off on CI, but Vitest's is five seconds there (pytest's is off). It also says Vitest runs a worker for every two of the processor's threads, where the config gives it a quarter of them. The config is what the plan and its measurements chose, so it's the spec that should change.
- **ui-check's minor points, not fixed:**
  - In dark mode a soft lighter area shows just under the band, probably the panels' shadow.
  - The deal form's Name placeholder looks brighter in dark mode, though still dimmer than a value.
  - The close date's picker shows `31/12/2026`, following the browser's language rather than the app's `Dec 31, 2026`.
- **The review's nits, not fixed:**
  - In the built app, a path with a NUL byte, such as `/%00`, probably gets a 500 instead of the app's page, because `(root / path).resolve()` raises (`backend/accountable/main.py:58-62`). The path check still blocks traversal.
  - If another tab signs in as someone else, this tab takes the new token but keeps the cached `['me']`. The menu and "Added by" then show the previous person until a reload (`frontend/src/auth/SessionProvider.tsx:77-83`). New records are still stamped with the right person. Not confirmed by running it.
- **The one-second limit trips on this computer when its processor throttles.** It's a Ryzen 7 7730U, a 15-watt laptop chip. Sampled during a backend run, Windows' "% Processor Performance" stayed at 184-197% (about 3.9 GHz), then fell to 85, 61, 46, 26, 21 and 20% (about 400 MHz) for some 25 seconds before coming back. The tests that run in that window take five to ten times as long, a different handful each run, and `npm run check` fails on time alone, with no assertion failing. Outside it, every unit test is well under a second with coverage (the slowest backend tests about 0.2-0.5 s, the slowest frontend test about 0.7 s). A tenfold drop is more than any test can absorb: it's worth checking the laptop's cooling and power settings. If that keeps happening, the choices are to make the slowest files lighter still, to run Vitest on fewer workers, or to measure the limit differently; that's a change to a rule, so it's yours to decide.
- **`docs/TECH_STACK.md` still says** the data is in a local SQLite file and that Supabase and Render come later. The plan didn't list it, so it's unchanged.

### Seen once

- **An end-to-end test counted before its list had loaded.** "The overdue badge matches the Overdue group" read `count()`, which doesn't wait, so it passed only while the dashboard loaded faster than the test read it. Sign-in added a step before the dashboard fetches its data, and `npm run check` caught it in the test session. The test now waits with `toHaveCount`, and the row counts in `e2e/smoke.spec.ts` with `expect.poll`. If it happens again, suggest a line in `docs/STANDARDS.md`: an end-to-end test checks the page with an assertion that retries, never a value read once with `await`. Also look for a lint rule that catches it, such as eslint-plugin-playwright's `prefer-web-first-assertions`, after checking that it flags the pattern.
- **ESLint linted the built app.** `npm start` builds into `frontend/dist/`, which ESLint's list of ignored folders left out. The Stop hook failed on 3,811 errors in one minified file, and `frontend/dist/` is now on the list. The hook's feedback keeps the last 120 lines of each check, which cut off the file's name, so the session had to run ESLint again to find it. If another generated folder trips it, have ESLint skip whatever `.gitignore` lists (`includeIgnoreFile` from `@eslint/compat`), instead of a list kept by hand.

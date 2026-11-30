# Status

## How to run

Accountable runs on your own computer. You install two free programs once, Node.js and uv, and after that you start it with one command.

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

### 3. Start Accountable

In a terminal window, go to the `accountable` folder (for example `cd Documents/accountable`) and type:

```
npm run dev
```

The first time, this downloads everything else Accountable needs, which takes a few minutes and needs an internet connection. After that it starts in a few seconds, and works without the internet.

When it's ready, it says `Accountable is running at http://localhost:5173` and opens that page in your browser. Use the latest Chrome or Edge. The first time, you'll see sample data on every screen.

Leave the terminal window open while you use Accountable.

### Stopping it

Click the terminal window and press Ctrl+C. Your data is kept, and it's all there the next time you run `npm run dev`.

If `npm run dev` says "Port 5173 is already in use", Accountable is probably still running in another terminal window. Use that one, or stop it there with Ctrl+C first.

### Starting again from the sample data

To replace everything with the sample data, type:

```
npm run seed
```

It asks first, because this replaces every change you've made. Type `yes` and press Enter to go ahead; anything else cancels it. It works whether or not Accountable is running. Refresh the browser afterwards.

### For developers

- `npm run check` runs every check before a change is done: formatting (Prettier, ruff format), lint and complexity (ESLint, ruff check), types (tsc, ty), secrets (gitleaks), then everything `npm test` runs, with at least 80% unit test coverage. It carries on after a failure, prints a summary and exits with 1 if any check failed. `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. It needs gitleaks: on Windows `winget install Gitleaks.Gitleaks`, on Mac `brew install gitleaks`, on Linux download it from https://github.com/gitleaks/gitleaks/releases. Then open a new terminal window.
- `git commit` runs a pre-commit hook, which `npm install` installs: it formats the staged files, then checks lint, types and secrets, in about 5 seconds. It needs gitleaks too.
- Each push to GitHub runs CI (`.github/workflows/ci.yml`): gitleaks over every commit first, then `npm run check`. A failed run keeps the Playwright report under the run's **Artifacts**. On a fork, open the **Actions** tab once to turn workflows on.
- `npm test` installs what's missing, then runs every check: the type check, the backend tests (pytest), the frontend tests (Vitest) and the end-to-end tests (Playwright, in the installed Google Chrome). It runs all four even when one fails, prints a summary, and exits with 1 if any failed. `npm run typecheck`, `npm run test:backend`, `npm run test:frontend` and `npm run test:e2e` run one at a time. The end-to-end tests start the app themselves with `npm run dev` on ports 5174 and 8001 with their own database, `data/e2e.db`, so they never touch your data and can run while the app is open. Google Chrome must be installed.
- Your data is in `data/accountable.db`. Delete that file to start again with fresh sample data the next time the app starts.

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

# Plan: building the Accountable MVP

This plan builds the MVP described in `docs/changes/mvp/intent.md` and `docs/spec.md`, on the stack in `docs/TECH_STACK.md`. The spec says what the app does; this plan says how to build it and in what order. Section numbers such as "spec 3.3" point into `docs/spec.md`. The chosen look is mockup 3, `docs/mockups/mockup-3.html`, as spec 4.7 describes.

Work through the phases in order. Each phase ends with its tests passing, so the app works at the end of every phase, even though it isn't finished until the last one.

## Files that change

Everything is new except the files marked "changed". `README.md` belongs to the course and stays as it is.

### Repo root

| File | What it holds |
|---|---|
| `package.json` | The npm workspace (`frontend`), the commands in the table below, and the root dev dependencies: `concurrently`, `wait-on`, `open` and `@playwright/test` |
| `package-lock.json` | Written by npm |
| `pyproject.toml` | The Python project `accountable`: Python 3.12 only (`>=3.12,<3.13`), the dependencies `fastapi`, `uvicorn`, `sqlalchemy` 2, `pydantic` 2 and `email-validator`, and the dev group `pytest` and `httpx`. It's built with `uv_build`, with the package in `backend/accountable`, so that it's installed into the virtual environment and imports work from anywhere. Two console scripts: `accountable-serve` and `accountable-seed`. pytest settings: `testpaths = ["backend/tests"]` |
| `uv.lock` | Written by uv |
| `.python-version` | `3.12`, so uv installs and uses Python 3.12 |
| `playwright.config.ts` | End-to-end test settings (Phase 1) |
| `.gitignore` (changed) | Adds `data/` |

| Command | Runs |
|---|---|
| `npm run dev` | First `predev`: `node scripts/preflight.mjs`. Then `concurrently --kill-others-on-fail` with three processes: `uv run accountable-serve` (named "api"), `npm run dev --workspace frontend` ("web") and `node scripts/open-when-ready.mjs` ("open") |
| `npm run seed` | `uv run accountable-seed`. The tests use `npm run seed -- --yes` |
| `npm test` | `npm run typecheck && npm run test:backend && npm run test:frontend && npm run test:e2e`, so it stops and fails at the first failure |
| `npm run typecheck` | `npm run typecheck --workspace frontend` |
| `npm run test:backend` | `uv run pytest` |
| `npm run test:frontend` | `npm run test --workspace frontend` |
| `npm run test:e2e` | `playwright test` |

npm scripts can't set environment variables in the same way on Windows and Mac, so no script does. Ports, the database path and the other settings are read by the programs themselves (see "Settings" below).

### Settings

All are optional. Normal use sets none of them; the end-to-end tests set them all.

| Variable | Default | Read by |
|---|---|---|
| `ACCOUNTABLE_DB` | `data/accountable.db`, relative to the repo root | Backend, seed command |
| `ACCOUNTABLE_API_PORT` | `8000` | Backend, Vite's proxy, preflight, open script |
| `ACCOUNTABLE_WEB_PORT` | `5173` | Vite, preflight, open script |
| `ACCOUNTABLE_NO_OPEN` | unset | Open script: when set, it waits but doesn't open a browser |
| `ACCOUNTABLE_TESTING` | unset | Backend: when `1`, it adds `POST /api/testing/reset` |

### `scripts/`

| File | What it does |
|---|---|
| `scripts/preflight.mjs` | Uses only Node's built-in modules. Checks Node.js is version 24 or later and `uv` is on the PATH, with a plain message saying what to install if not. Runs `npm install --no-audit --no-fund` when `node_modules` is missing or older than `package-lock.json`. Checks both ports are free, and if one isn't, stops with "Port 5173 is already in use. Is Accountable already running in another window?" |
| `scripts/open-when-ready.mjs` | Waits with `wait-on` until `http://127.0.0.1:<web port>/api/health` answers (which means both servers are up, since it goes through Vite's proxy), prints `Accountable is running at http://localhost:5173`, and opens it with `open`, unless `ACCOUNTABLE_NO_OPEN` is set. Then it exits; `concurrently` keeps the other two running |

### `backend/accountable/`

| File | What it holds |
|---|---|
| `__init__.py` | Empty |
| `settings.py` | Reads the settings above. `repo_root()`, `db_path()`, `api_port()`, `testing()` |
| `clock.py` | `today()` and `now_utc()`: the one place the backend asks for the date. Every rule takes `today` as an argument, so tests pass a fixed date |
| `db.py` | `make_engine(path)`: SQLite, a `connect` event that runs `PRAGMA foreign_keys=ON` and sets a 5-second busy timeout, the parent folder created if missing. `has_schema(engine)`, `create_schema(engine)` |
| `tables.py` | The four `Table` objects and their indexes, exactly as spec 4.2. Stage, status and kind are text with `CheckConstraint`s. Organization names are unique on `lower(name)` |
| `stages.py` | The stage list in order, each stage's usual probability, which stages are open, and the stage-change rules of spec 3.3 as one function: `apply_stage_change(conn, deal, new_stage, sent_probability, sent_close_date, today, now)` |
| `schemas.py` | Pydantic models for every request and response, with field limits from spec 3.1 |
| `errors.py` | `AppError(status, detail, fields)` and the exception handlers that turn it, `RequestValidationError` and 404s into `{"detail": ..., "fields": {...}}` with plain messages such as "Choose an organization." |
| `services/organizations.py` | List with counts and open pipeline, get with contacts and deals, create, update, delete-check, delete |
| `services/contacts.py` | List, get with organization and deals, create, update (with the move block of decision 3), delete-check, delete (with the main-contact block) |
| `services/deals.py` | List with names, expected revenue and lateness; get; create (at the top of its column); update (through `apply_stage_change` when the stage changes); delete-check; delete |
| `services/activities.py` | Create, update, delete, with stage-change entries refused (409) |
| `services/timelines.py` | The three timelines of spec 3.4, as one query each, newest first by `occurred_at`, then by `id` |
| `services/pipeline.py` | The board (spec 3.9) and `move(conn, deal_id, stage, before_deal_id, today, now)`, which renumbers the whole stage, hidden Won and Lost deals included |
| `services/dashboard.py` | Every figure in spec 3.10, each in its own function, plus the overdue count |
| `sample_data.py` | The fixed sample data of spec 3.11, as Python data with dates given relative to the load day (see Phase 3) |
| `seed.py` | `load_sample_data(engine, today, now)`, which deletes everything and loads the sample data in one transaction. `main()`, the `accountable-seed` command: prints the warning of spec 2, reads the answer, goes ahead only on exactly `yes`, and accepts `--yes` |
| `api.py` | The FastAPI routers for every path in spec 4.3, each a thin layer over a service. Dependencies `get_conn` (one transaction per request) and `get_today`, which tests override |
| `main.py` | `create_app(engine)` and `app`. On start: if the database has no tables, create them and load the sample data. Registers the testing router only when `ACCOUNTABLE_TESTING=1` |
| `serve.py` | `main()`, the `accountable-serve` command: `uvicorn.run(app, host="127.0.0.1", port=api_port())`, with no auto-reload |

### `backend/tests/`

`conftest.py` (a fresh database file in `tmp_path` for each test, a `TestClient` with `get_today` fixed at Friday, November 27, 2026, and small builders for organizations, contacts, deals and activities), and one file per area: `test_app.py`, `test_records.py`, `test_stage_changes.py`, `test_deletes.py`, `test_activities.py`, `test_timelines.py`, `test_pipeline.py`, `test_dashboard.py`, `test_seed.py`. What each one checks is under Proof.

### `frontend/`

| File | What it holds |
|---|---|
| `package.json` | Scripts `dev` (`vite`), `test` (`vitest run`), `typecheck` (`tsc --noEmit`). Dependencies: `react`, `react-dom`, `react-router`, `@tanstack/react-query`, `@tanstack/react-table`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `recharts`, `radix-ui`, `react-hook-form`, `@hookform/resolvers`, `zod`, `date-fns`, `lucide-react`, `sonner`, `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono`. Dev: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` |
| `vite.config.ts` | React and Tailwind plugins. Server on host `127.0.0.1`, port `ACCOUNTABLE_WEB_PORT` with `strictPort`, and `/api` proxied to `http://127.0.0.1:<ACCOUNTABLE_API_PORT>`. Vitest settings: `jsdom`, a setup file |
| `tsconfig.json` | Strict TypeScript |
| `index.html` | The page, titled "Accountable" |
| `src/main.tsx` | Fonts, styles, `QueryClientProvider`, router, `Toaster` |
| `src/styles.css` | `@import "tailwindcss"` and a `@theme` block with every token in spec 4.6: colors, fonts, radii |
| `src/test-setup.ts` | `jest-dom` matchers |
| `src/App.tsx` | The routes of spec 4.4, each inside `Layout` |
| `src/api/client.ts` | `api.get/post/patch/delete`, which throw `ApiError` with `status`, `detail` and `fields`, and a "can't reach its server" error when `fetch` itself fails |
| `src/api/types.ts` | TypeScript types matching `schemas.py` |
| `src/api/queries.ts` | A TanStack Query hook for every read and write, and which queries each write refreshes (spec 4.4) |
| `src/lib/format.ts` | `usd`, `usdShort` (chart axes only), dates, times, relative times ("25 min ago") and follow-up labels ("Due today", "Due in 3 days", "1 day overdue") |
| `src/lib/dates.ts` | `parseDay` (a `YYYY-MM-DD` string as a local date, never through `new Date(string)`), `todayDay()`, `isLate` |
| `src/lib/stages.ts` | The stage list, probabilities and colors, matching `stages.py` |
| `src/lib/pipeline.ts` | `columnFigures`, `boardFigures` and `moveCard`: the pure functions behind the instant update when a card moves |
| `src/lib/schemas.ts` | Zod schemas for the four forms, with the messages of spec 3.12 |
| `src/components/Layout.tsx` | The Midnight band of spec 4.7: navigation with the overdue badge, today's date, "Add deal", the page title, the serif accent line and a slot for the page's figures. Then the page content, lifted over the band |
| `src/components/Panel.tsx`, `Pill.tsx`, `Button.tsx` | Panels, stage, status and Late pills, and the three kinds of button |
| `src/components/DataTable.tsx` | TanStack Table with the search box, sortable headings, pages of 50, row Edit and Delete, row links and empty messages of spec 3.7. Search, sort, page and filter live in the address |
| `src/components/Dialog.tsx` | Radix Dialog with the layout in spec 4.7 |
| `src/components/DeleteDialog.tsx` | Loads the delete-check when it opens, and says what will be deleted, or lists the blocking deals (spec 3.6) |
| `src/components/forms/OrganizationForm.tsx`, `ContactForm.tsx`, `DealForm.tsx`, `ActivityForm.tsx` | React Hook Form with Zod, and the server's field errors shown under each field. `DealForm` holds the rules of decision 7 |
| `src/components/Timeline.tsx` | Day headings, entries, "on …" and "with …" links, follow-up states, Edit and Delete except on stage changes |
| `src/components/charts/RevenueLine.tsx`, `WonLostBars.tsx`, `Funnel.tsx`, `Sparkline.tsx` | Recharts: `LineChart` with a `ReferenceArea` for this month, `BarChart` with stacked bars, `FunnelChart`, and a small `LineChart` |
| `src/components/pipeline/Board.tsx`, `Column.tsx`, `DealCard.tsx`, `StageBar.tsx` | dnd-kit with `SortableContext` per column, pointer and keyboard sensors, a `DragOverlay`, and a drop line |
| `src/pages/DashboardPage.tsx`, `OrganizationsPage.tsx`, `OrganizationPage.tsx`, `ContactsPage.tsx`, `ContactPage.tsx`, `DealsPage.tsx`, `DealPage.tsx`, `PipelinePage.tsx`, `NotFoundPage.tsx` | One per address |
| `src/**/*.test.ts(x)` | Unit tests beside the code they test (see Proof) |

### `e2e/`

`fixtures.ts` (resets the database before each test and fails any test whose page logs a console error or throws), `helpers.ts` (opening a section, filling a form, dragging a card), and the spec files listed under Proof.

### Docs

| File | Change |
|---|---|
| `docs/STATUS.md` (changed) | A "How to run" section for a non-technical reader (decision 8): installing Node.js and uv on Mac, Windows and Linux, step by step; then `npm run dev`; stopping with Ctrl+C; resetting with `npm run seed`. And the status of the build |
| `AGENTS.md` (changed) | The commands: `npm run dev`, `npm test`, `npm run seed` |
| `docs/changes/mvp/plan.md` | This file, ticked off as phases finish |

## Order of work

### Phase 1: The skeleton and the one command (done)

1. Root `package.json` with the workspace and all the commands; `pyproject.toml` and `.python-version`; `uv sync`.
2. Backend: `settings.py`, `clock.py`, `db.py`, `errors.py`, `main.py` with only `GET /api/health`, and `serve.py`.
3. Frontend: Vite, React and TypeScript; Tailwind with the brand tokens; the three fonts from Fontsource; `Layout` with the Midnight band and the five tabs; a placeholder for each page; `NotFoundPage`.
4. `scripts/preflight.mjs` and `scripts/open-when-ready.mjs`.
5. `playwright.config.ts`: `testDir: 'e2e'`, Chrome through `channel: 'chrome'`, one worker, `baseURL` `http://127.0.0.1:5174`. Its `webServer` runs `npm run dev` with `ACCOUNTABLE_DB=data/e2e.db`, `ACCOUNTABLE_API_PORT=8001`, `ACCOUNTABLE_WEB_PORT=5174`, `ACCOUNTABLE_NO_OPEN=1` and `ACCOUNTABLE_TESTING=1`, waits for `http://127.0.0.1:5174/api/health`, and never reuses a running server. So the tests start the app the same way the user does, on their own ports and database.
6. One smoke test of each kind: pytest for `/api/health`, Vitest for `usd`, and Playwright opening `/` and seeing the band.
7. `docs/STATUS.md` "How to run", and `AGENTS.md`.

Done when `npm run dev` opens the app in the browser on a machine that has run nothing before, Ctrl+C stops both servers, and `npm test` passes.

### Phase 2: Records and their rules (backend) (done)

1. `tables.py`, `schemas.py`, `stages.py`.
2. Services and routes for organizations, contacts, deals and activities: list, get, create, update, delete, delete-check. Each request runs in one transaction from `get_conn`.
3. The rules:
   - required fields and limits (spec 3.1);
   - unique organization names, ignoring case;
   - a deal's main contact works at its organization;
   - a contact can't move organization while they're a main contact;
   - the stage-change rules of spec 3.3, all in `apply_stage_change`;
   - deleting in a set order: activities, deals, contacts, organization (spec 4.2);
   - stage-change entries can't be edited or deleted.
4. The pytest files for all of the above.

Done when every rule in spec 3.1 to 3.6 has a passing test.

### Phase 3: Timelines, pipeline, dashboard and sample data (backend) (done)

1. `timelines.py` and the three timeline routes.
2. `pipeline.py`: `GET /api/pipeline` and `POST /api/deals/{id}/move`.
3. `dashboard.py` and `GET /api/dashboard`. The response holds:
   - the four headline figures, with their second lines' numbers;
   - `revenue_by_month` and `deals_by_month`, 12 entries each, oldest first, with zeros;
   - `funnel`: five steps, each with value, deal count and share of the previous step's value;
   - `follow_ups`: `overdue`, `today` and `upcoming`, each sorted by date;
   - `recent_activity`: 10 entries;
   - `overdue_count`.
4. `sample_data.py` and `seed.py`, to the counts in spec 3.11.
   - Dates are relative to the load day, but placed so the rules hold on any day. Won deals are placed by month (this month, last month, and so on) and a day within it, never later than today, so there's always a deal won this month and three in the last 30 days.
   - Every deal's stage history is written as stage-change entries that match its current stage. Lost deals record the stage they were lost from, so the funnel adds up.
5. Startup seeding in `main.py`, and the testing reset route, `POST /api/testing/reset`, only when `ACCOUNTABLE_TESTING=1`.
6. The pytest files for all of the above.

Done when the API does everything in spec 4.3, and a fresh database loads sample data that passes every check in `test_seed.py`.

### Phase 4: Frontend foundations (done)

1. `api/client.ts`, `api/types.ts`, `api/queries.ts`.
2. `lib/format.ts`, `lib/dates.ts`, `lib/stages.ts`, `lib/schemas.ts`, with their unit tests.
3. `Layout` complete: the overdue badge from the dashboard query, today's date, and the "Add deal" button, which opens `DealForm`.
4. Shared components: `Panel`, `Pill`, `Button`, `Dialog`, `DataTable`, `DeleteDialog`, the four forms, `Timeline`, with their unit tests.
5. A banner when the backend can't be reached, and toasts after saving and deleting (spec 3.12 and 4.6).

Done when the components' unit tests pass and `npm run typecheck` is clean.

### Phase 5: Tables and record pages (done)

1. Organizations, Contacts and Deals pages: band with title, count and main button; `DataTable` with the columns and starting sort of spec 3.7; the Contacts status filter; the Late pill in Deals.
2. The three record pages of spec 3.8, with linked records, the stage selector on the deal page, "Log activity", and the timelines.
3. Editing and deleting from tables and record pages, going back to the table after a delete from a record page, and the "doesn't exist any more" message.
4. The end-to-end specs for tables, record pages and activities.

Done when success criteria 2, 3, 4 and 6 pass end to end.

### Phase 6: The pipeline (done)

1. The band: the four figures and `StageBar`.
2. `Board`, `Column`, `DealCard` as in spec 4.7.
3. Dragging:
   - On drop, `moveCard` updates the cached board at once, so the column and board figures change straight away.
   - Then `POST /api/deals/{id}/move` with the card it was dropped above.
   - On success, refresh the board, deals, dashboard and the deal's timeline, and show the toast when a win makes a customer.
   - On failure, put the cached board back and show the error.
4. The keyboard sensor, with the keys in spec 3.9, and accessible announcements for pick-up, move and drop.
5. "Add deal" in each column, with the stage chosen.
6. `pipeline.spec.ts`.

Done when success criterion 5 passes end to end, including the keyboard.

### Phase 7: The dashboard (done)

1. Band figures and the sparkline.
2. `RevenueLine`, `Funnel`, `WonLostBars` with tooltips, styled as mockup 3.
3. Follow-ups with "Mark done", and Recent activity, both scrolling inside their panels.
4. `dashboard.spec.ts`.

Done when success criterion 7 passes end to end.

### Phase 8: Finish and check (done)

1. Run `npm test` from a clean clone (no `node_modules`, `.venv` or `data/`), and fix anything that fails.
2. Start the app and use Playwright to take screenshots of the dashboard and pipeline at 1280 by 800. Compare them with `mockup-3-dashboard.png` and `mockup-3-pipeline.png`, and fix what differs, except the differences spec 4.7 lists.
3. Screenshots of every other page, checked against the brand and spec 4.6 and 4.7.
4. Run once with the network off, to check nothing is fetched from the internet.
5. Update `docs/STATUS.md`: what's built, how to run it, and anything left over.

## Risks

Ordered from riskiest to least risky.

1. **Dragging on the pipeline (Phase 6) is the riskiest step.** Several things have to be right together:
   - the drop position, including dropping into an empty column and below the last card;
   - the instant figures;
   - putting the board back when the backend refuses;
   - Won and Lost columns that hide older deals, while the order still counts them;
   - the keyboard.

   dnd-kit's pointer sensor also ignores Playwright's `dragTo` unless the mouse moves in steps.
   - Mitigation: keep the logic in the pure `moveCard` function with its own unit tests.
   - Have the backend renumber the whole stage on every move, so the order can't drift.
   - In end-to-end tests, drag with `mouse.down`, several `mouse.move` steps and `mouse.up`, and also test the keyboard path.
   - Use `@dnd-kit/core` and `@dnd-kit/sortable`, which are stable, not `@dnd-kit/react`, which is still 0.x.
2. **Newer major versions than the build agent may know.** At the time of writing: TypeScript 7, Vite 8, React Router 8, TanStack Table 9, Vitest 5, Recharts 3, Zod 4.
   - Mitigation: install the latest versions and let the lockfiles record them.
   - Where an API isn't certain, check the package's own types in `node_modules` and its changelog rather than guessing.
   - If a major version blocks progress, use the previous major for that one package and record why in `docs/STATUS.md`.
3. **Dates that move by a day.** `new Date("2026-11-27")` is midnight UTC, which is the day before in the Americas.
   - Mitigation: every date-only value goes through `parseDay`, which has a unit test that runs in a negative time zone.
   - The backend's dates come from `clock.today()`, the computer's local date. Times are stored in UTC and shown in local time.
   - Month boundaries ("this month", "last 30 days", "last 90 days") have their own tests on the first and last day of a month.
4. **Starting and stopping on Windows.**
   - Ctrl+C must stop both servers and free the ports. `concurrently` kills the whole process tree.
   - Auto-reload is off, because uvicorn's reloader adds a child process that Windows doesn't always stop.
   - Mitigation: try `npm run dev`, Ctrl+C and `npm run dev` again on Windows in Phase 1. The build machine runs Windows 11.
5. **Sample data that drifts from the figures.** If the stage histories, won contacts or dates are wrong, the funnel, the timelines or the "this month" figure look broken.
   - Mitigation: `test_seed.py` checks every rule in spec 3.11 on the loaded data, and loads it for several "today" dates, including the 1st and the 31st of a month.
6. **The frontend and backend disagreeing.**
   - The pipeline's instant figures and the deal form's prefilled probability repeat backend rules.
   - Mitigation: `lib/stages.ts` mirrors `stages.py` in one small table, and an end-to-end test compares the board's figures after a move with the backend's figures after a refresh.
7. **Tests that change each other's data.** All end-to-end tests share one database.
   - Mitigation: one worker, and a reset before every test through `POST /api/testing/reset`.
   - That route exists only when `ACCOUNTABLE_TESTING=1`, and a pytest checks it's absent otherwise.
8. **The design falling short of "visually stunning".** Mitigation: Phase 8 compares screenshots with the chosen mockup. The Test stage compares them again.
9. **Two programs using one SQLite file.** `npm run seed` can run while the app is open.
   - Mitigation: the seed runs in one transaction, and the busy timeout makes the other side wait rather than fail.
10. **Something fetched from the internet.** Mitigation: fonts come from Fontsource, there are no CDN links, and Phase 8 includes a run with the network off.

### Decided against

- **An ORM or Alembic migrations.** The stack asks for SQLAlchemy Core. With one local database created on first start, migrations add nothing yet. They come with Supabase.
- **Searching and paging on the server.** The data is a few hundred rows, so the frontend gets it whole and TanStack Table does the rest (spec 4.3).
- **A separate production build served by FastAPI.** The MVP runs only with `npm run dev`, on this computer.
- **Resetting end-to-end data by running the seed command before each test.** Starting Python every time is slow. The test-only route is quicker, and is switched off by default.
- **Auto-reload in the backend**, for the Windows reason in risk 4.
- **Running end-to-end tests in parallel.** It needs a server and database per worker. The course offers it as an optional step after the Test stage.
- **Chart libraries other than Recharts, and hand-drawn SVG charts.** Recharts covers the line, stacked bars, funnel and sparkline, so the app follows the stack's advice not to hand-roll.

## Proof

`npm test` runs everything below except the checks by hand, and fails if any test fails.

### Backend unit tests (pytest, `backend/tests/`)

Each test gets its own database file and a fixed today, Friday, November 27, 2026.

- **`test_app.py`**
  - `/api/health` answers.
  - Errors have the shape `{detail, fields}` with plain messages.
  - A missing record gives 404.
  - `POST /api/testing/reset` is absent without `ACCOUNTABLE_TESTING=1`.
  - A change is still there after the engine is closed and the app created again on the same file (a restart).
- **`test_records.py`**
  - Each required field is refused when missing, with its message.
  - Organization names are unique, ignoring case.
  - Email format is checked.
  - A contact needs an organization.
  - A deal needs an organization and a main contact from that organization.
  - Value and probability limits.
  - A Won or Lost deal's close date can't be in the future.
  - A main contact can't move to another organization, and the 409 lists their deals.
- **`test_stage_changes.py`**
  - Probability:
    - a new stage brings its usual probability;
    - a probability set by hand is kept until the stage changes;
    - a probability sent with the stage change wins;
    - Won and Lost are always 100% and 0%.
  - Close date:
    - Won or Lost sets it to today;
    - a close date sent with the change wins;
    - moving from Won to Lost sets it to today again;
    - reopening keeps it.
  - Contact status:
    - winning makes the main contact a customer;
    - a contact who's already a customer is left alone;
    - reopening never moves the status back.
  - A stage-change entry is added, reading "Moved from Proposal to Negotiation".
  - A deal whose stage changes in the form goes to the top of its new column.
  - If any step fails, nothing is saved.
- **`test_deletes.py`**
  - The delete-check counts for an organization, a contact and a deal.
  - Deleting an organization removes its contacts, deals and all their activities, and nothing else.
  - Deleting a contact removes their activities.
  - A main contact can't be deleted (409), and the check lists their deals.
  - Deleting a deal removes its activities, stage-change entries included.
- **`test_activities.py`**
  - An activity is on exactly one contact or deal.
  - Edit and delete work.
  - Stage-change entries refuse both (409).
  - Marking a follow-up done and undone.
- **`test_timelines.py`**
  - A deal's timeline.
  - A contact's timeline includes the deals where they're the main contact.
  - Changing the main contact moves the deal's entries to the new contact's timeline (decision 4).
  - An organization's timeline includes all its contacts' and deals' entries, each once.
  - Newest first, with ties broken by id.
- **`test_pipeline.py`**
  - Columns come in pipeline order.
  - Won and Lost include a deal closed 30 days ago and leave out one closed 31 days ago.
  - Moving above a card, to the bottom, into an empty column and within a column.
  - Renumbering keeps the hidden Won and Lost deals.
  - A move applies every rule in spec 3.3.
  - The order is the same when read again.
- **`test_dashboard.py`** checks every figure against a small dataset built in the test:
  - revenue won this month and last month;
  - open pipeline;
  - expected revenue;
  - win rate over 90 days;
  - 12 months of revenue and of won and lost counts, with zeros;
  - each funnel step, including a lost deal that had reached Proposal and a deal moved back a stage;
  - follow-ups in the right groups, with done ones left out;
  - the 10 newest entries, with future ones left out;
  - the overdue count.

  The same checks run on the 1st and the last day of a month.
- **`test_seed.py`**
  - **The counts and rules of spec 3.11:**
    - every stage has deals;
    - four deals are late;
    - three Won deals are in the last 30 days and at least one is this month;
    - there are two Lost deals in the last 30 days;
    - the follow-ups are 4 overdue, 2 due today, 8 coming up and 6 done;
    - every Won deal's main contact is a customer;
    - every main contact works at the deal's organization;
    - every deal's history matches its stage.
  - **Load days:** each of those holds when the data is loaded on the 1st, the 15th and the 31st.
  - **The `yes` prompt:** `yes` goes ahead; `y`, `YES`, an empty answer and anything else cancel and change nothing; `--yes` skips the question.
  - **Startup:** a new database is seeded, and one with tables but no records isn't.

### Frontend unit tests (Vitest)

- **`lib/format.test.ts`:**
  - `$48,000`;
  - `$480k` and `$1.2M` on axes;
  - `Nov 27, 2026` and `2:05 PM`;
  - "25 min ago";
  - "Due today", "Due in 1 day", "Due in 3 days", "1 day overdue", "3 days overdue".
- **`lib/dates.test.ts`:**
  - `parseDay` keeps the same calendar day with the time zone set to `America/Los_Angeles`;
  - `isLate` is false on the close date and true the day after.
- **`lib/stages.test.ts`:**
  - the probabilities;
  - open and closed stages;
  - the order.
- **`lib/pipeline.test.ts`:**
  - column and board figures, with Won and Lost left out of the board's;
  - `moveCard` above a card, to the bottom, into an empty column and within a column, with the figures after each.
- **`lib/schemas.test.ts`:** every form's required fields and messages.
- **`components/DealForm.test.tsx`:**
  - choosing a stage fills its probability;
  - choosing Won fills today and locks 100%;
  - changing the organization clears the main contact;
  - the contact picker offers only the organization's contacts;
  - an organization with no contacts shows "Add a contact to this organization first."
- **`components/DataTable.test.tsx`:**
  - search ignores capital letters;
  - a heading click sorts and a second one reverses;
  - stage sorts in pipeline order;
  - the empty and no-match messages.
- **`components/DeleteDialog.test.tsx`:**
  - the sentence with counts;
  - the blocked contact's message and deal links.
- **`components/Timeline.test.tsx`:**
  - day headings;
  - follow-up states;
  - no Edit or Delete on stage-change entries.

### End-to-end tests (Playwright Test, installed Chrome, `e2e/`)

Every test starts from freshly loaded sample data and fails if the page logs a console error.

- **`smoke.spec.ts` (criterion 1):**
  - `/` is the dashboard, with figures and charts;
  - every section shows sample data;
  - an unknown address shows "Page not found".
- **`organizations.spec.ts` (criteria 2 and 3):**
  - add, search, sort both ways, edit;
  - a duplicate name is refused with its message;
  - delete shows "This also deletes" with the organization's numbers of contacts, deals and activities, read from its delete-check, and removes them all;
  - each change is still there after a refresh.
- **`contacts.spec.ts` (criteria 2, 3 and 4):**
  - saving without an organization shows its message;
  - the status filter and its counts;
  - add, edit and delete a contact who isn't a main contact;
  - deleting a main contact is blocked, and the dialog lists their deals as links;
  - moving a main contact to another organization is blocked too;
  - each change is still there after a refresh.
- **`deals.spec.ts` (criteria 2 and 5):**
  - adding a deal: the contact picker follows the organization, and saving without a contact is refused;
  - late deals show the Late pill;
  - stage sorts in pipeline order;
  - editing the stage to Won in the form sets 100% and today, and the contact becomes a customer;
  - delete shows the activity count;
  - each change is still there after a refresh.
- **`record-pages.spec.ts` (criterion 4):**
  - an organization's page shows its contacts, deals and timeline;
  - a contact's page shows their organization, deals and a timeline that includes their deals' entries;
  - a deal's page changes stage with the stage selector, and the entry appears;
  - a deleted record's address shows "doesn't exist any more".
- **`activities.spec.ts` (criterion 6):**
  - log a call with a follow-up on a contact: it's first in the timeline and shows under Coming up on the dashboard;
  - mark it done on the dashboard and it leaves the list;
  - edit and delete an activity;
  - a stage change shows in the deal's timeline, the contact's timeline and Recent activity, with no Edit or Delete.
- **`pipeline.spec.ts` (criterion 5):**
  - drag New to Qualified: the column and board figures change before the backend answers, and the Deals table shows Qualified and 20%;
  - drag a card higher in its own column and refresh: it stays there;
  - drag to Won: the toast names the new customer, the close date is today, and the contact's status is Customer;
  - when the move is refused (forced with a route intercept), the card goes back and a message shows;
  - move a card with the keyboard;
  - "Add deal" in Proposal starts at Proposal, at the top of the column;
  - late cards show Late;
  - a deal won 45 days ago isn't on the board but is in the Deals table.
- **`dashboard.spec.ts` (criterion 7):**
  - the band's figures equal those computed from `/api/deals`;
  - winning a deal raises "Revenue won this month" by its value;
  - a new follow-up shows in the list;
  - the overdue badge matches the Overdue group.
- **`reset.spec.ts` (criterion 3):** change some records, run `npm run seed -- --yes` against the test database, refresh, and the sample data is back.

### Checks by hand

These are for the Test stage. The tests can't make them.

- **Criterion 1:** on a computer that has never run it, follow "How to run" in `docs/STATUS.md` from installing Node.js and uv to the dashboard, in Chrome and in Edge.
- **Criterion 8:** compare the app with mockup 3 by eye at 1280 and 1920 pixels wide, and check every screen against the brand.
- **Criterion 9:** use every section and every action as a salesperson would, with the browser's console open, and note anything that's wrong or awkward.
- **Offline:** with the network off, start the app and use it.
- **Restart:** stop the app with Ctrl+C, start it again, and check that the last change is still there.

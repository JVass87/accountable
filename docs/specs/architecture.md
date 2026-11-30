# Spec: Architecture

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

## 4.1 How it fits together

```
Browser (Chrome or Edge)
   │  http://localhost:5173
   ▼
Vite dev server ── serves the React app
   │  /api/* is passed through to the backend
   ▼
FastAPI on http://localhost:8000
   │  SQLAlchemy Core
   ▼
SQLite file: data/accountable.db (ignored by git)
```

- The frontend only talks to the backend through the JSON API under `/api`.
- The backend holds every rule in section 3: validation, stage changes, deleting, timelines and the dashboard figures. The frontend repeats only what it needs to feel instant and to keep the console clean: form checks, the pipeline's figures while a card moves, and the checks that would otherwise end in a refused request (a duplicate organization name, moving a main contact to another organization). Chrome logs every refused request as a console error, so the frontend checks first; the backend still enforces every rule.
- On start, if the database has no tables, the backend creates them and loads the sample data. A database whose records have all been deleted is left empty.
- `npm run dev` runs `scripts/preflight.mjs` (the checks in section 2), then the backend, the frontend and `scripts/open-when-ready.mjs`, which waits until both answer through `/api/health` and opens the browser. The backend runs without auto-reload, because the reloader's extra process isn't always stopped on Windows. The frontend's dev server is started with `--bypass-lock`, because Vite otherwise refuses a second dev server for the same project, which would stop the end-to-end tests from running while the app is open.

**Settings.** All optional, read from environment variables by the programs themselves, so no npm script has to set them. Normal use sets none of them; the end-to-end tests set them all.

| Variable | Default | What it does |
|---|---|---|
| `ACCOUNTABLE_DB` | `data/accountable.db`, relative to the repo root | The database file, for the backend and the seed command |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port, also used by Vite's proxy, the preflight and the open script |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port, also used by the preflight and the open script |
| `ACCOUNTABLE_NO_OPEN` | unset | When set, `npm run dev` waits for the app but doesn't open a browser |
| `ACCOUNTABLE_TESTING` | unset | When `1`, the backend adds `POST /api/testing/reset` (4.3) |

## 4.2 Data model

Four tables, in SQLAlchemy Core with no raw SQL, using types that work in both SQLite and PostgreSQL. Every table has `id` (integer primary key), `created_at` and `updated_at` (UTC timestamps).

**organizations:** `name` text, not null, unique ignoring case; `website`, `industry`, `notes` text, nullable.

**contacts:** `organization_id` foreign key, not null; `name` text, not null; `email`, `phone`, `job_title` text, nullable; `status` text, not null, one of `lead`, `qualified`, `customer`.

**deals:** `name` text, not null; `organization_id` foreign key, not null; `contact_id` foreign key, not null; `stage` text, not null, one of `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`; `value_usd` integer, not null, 0 or more; `probability` integer, not null, 0 to 100; `close_date` date, not null; `board_position` integer, not null, the order within its stage starting at 0 at the top.

**activities:** `kind` text, not null, one of `note`, `call`, `email`, `stage_change`; `contact_id` and `deal_id` foreign keys, nullable, with exactly one of them set; `description` text, not null; `occurred_at` UTC timestamp, not null; `follow_up_date` date, nullable; `follow_up_done` boolean, not null, false by default; `from_stage` and `to_stage` text, set only on stage-change entries.

Indexes on every foreign key, on `deals.stage` and `deals.close_date`, and on `activities.follow_up_date`.

Rules the database can't hold alone, such as "the main contact works at the deal's organization", are checked by the backend in the same transaction as the change. Deletes are done by the backend in a set order inside one transaction (activities, then deals, then contacts, then the organization), with foreign keys switched on as a safety net. SQLite waits up to 5 seconds for a lock, so `npm run seed` and the running app don't fail when they meet.

## 4.3 API

JSON over HTTP. Dates are `YYYY-MM-DD`; times are ISO 8601 in UTC, shown in local time by the frontend. Money is whole dollars. The API describes itself at `/api/docs`.

| Method and path | What it does |
|---|---|
| `GET /api/health` | Says the backend is up |
| `GET /api/organizations` | All organizations, with contact count, open deal count and open pipeline |
| `POST /api/organizations` | Adds one |
| `GET /api/organizations/{id}` | One organization, with its contacts and deals |
| `PATCH /api/organizations/{id}` | Changes one |
| `DELETE /api/organizations/{id}` | Deletes it and everything linked to it |
| `GET /api/organizations/{id}/delete-check` | `{contacts, deals, activities}` counts |
| `GET /api/organizations/{id}/timeline` | Its timeline |
| `GET /api/contacts` | All contacts, with organization name |
| `POST /api/contacts` | Adds one |
| `GET /api/contacts/{id}` | One contact, with organization and deals |
| `PATCH /api/contacts/{id}` | Changes one; 409 if moving a main contact to another organization |
| `DELETE /api/contacts/{id}` | Deletes it; 409 if they're a main contact |
| `GET /api/contacts/{id}/delete-check` | `{activities, blocking_deals: [{id, name}]}` |
| `GET /api/contacts/{id}/timeline` | Its timeline |
| `GET /api/deals` | All deals, with organization and contact names, expected revenue and whether it's late |
| `POST /api/deals` | Adds one, at the top of its column |
| `GET /api/deals/{id}` | One deal |
| `PATCH /api/deals/{id}` | Changes one, with the rules in 3.3 |
| `DELETE /api/deals/{id}` | Deletes it and its activities |
| `GET /api/deals/{id}/delete-check` | `{activities}` count |
| `GET /api/deals/{id}/timeline` | Its timeline |
| `POST /api/deals/{id}/move` | `{stage, before_deal_id}`: puts the deal in that stage, just above `before_deal_id`, or at the bottom if it's null, with the rules in 3.3 |
| `GET /api/pipeline` | The six columns in order, each with its cards in board order (open deals, and Won and Lost from the last 30 days) |
| `POST /api/activities` | Logs one on a contact or deal |
| `PATCH /api/activities/{id}` | Changes one; 409 for a stage-change entry |
| `DELETE /api/activities/{id}` | Deletes one; 409 for a stage-change entry |
| `GET /api/dashboard` | Everything in 3.10, and the overdue count |
| `POST /api/testing/reset` | Only when `ACCOUNTABLE_TESTING=1`: reloads the sample data, so each end-to-end test starts from it. Absent otherwise |

- `move` renumbers the whole stage, hidden Won and Lost deals included, so the order stays whole numbers and survives a refresh.
- Every list is small enough to send whole; the frontend searches, sorts and pages it.
- Errors come back as `{"detail": "message", "fields": {"name": "message"}}`, with 404 for a missing record, 409 for a blocked change and 422 for invalid input. The messages are written to be shown to the user as they are.

## 4.4 Frontend

React, Vite and TypeScript in `frontend/`. Mature libraries do the heavy lifting, as `docs/TECH_STACK.md` asks:

| Need | Library |
|---|---|
| Pages and addresses | React Router |
| Fetching, caching and updating data, including instant pipeline moves | TanStack Query |
| Tables: search, sort and pages | TanStack Table |
| Drag and drop, with keyboard support | dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`) |
| Charts, with their tooltips | Recharts |
| Dialogs | Radix UI |
| Styling, with the brand's tokens | Tailwind CSS |
| Forms and their checks | React Hook Form with Zod |
| Dates | date-fns |
| Icons | Lucide |
| Short messages after an action | Sonner |
| Fonts, bundled for offline use | Fontsource (Instrument Sans, Instrument Serif, JetBrains Mono) |

The pickers in forms are the browser's own selects, which are accessible and keyboard-friendly as they are. The Industry field suggests from a list of the industries in use.

Pages and their addresses: `/` Dashboard, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`. Any other address shows "Page not found" with a link to the dashboard.

After any change, the data it affects is fetched again: tables, record pages, timelines, the pipeline and the dashboard. A pipeline move updates the board at once and puts it back if the backend refuses. Record pages find their record in the lists already loaded, so the address of a deleted record shows "doesn't exist any more" without a request that fails.

Date-only values (`YYYY-MM-DD`) are always read as local dates, never through `new Date(string)`, which would read them as UTC midnight and show the day before in the Americas.

**Light and dark.** Every color is a token (4.6), defined once in `frontend/src/styles.css` with its light value, and again with its dark value under `[data-theme="dark"]` on the `<html>` element. Color values appear nowhere else: components, the stage and status colors and the charts all use the tokens by name, and there are no `dark:` variants. A lint rule fails any color written into the code (4.8). The messages after an action keep Sonner's own light look in light mode, as before dark mode was added, and in dark mode `styles.css` points Sonner's color variables at `raised` and `ink`. Switching the mode changes that one attribute, so everything on screen changes together, charts included. The choice is kept in the browser's local storage under `accountable-theme`, as `light` or `dark`. A short script in `index.html` reads it and sets the attribute before the app's code loads, so the first paint is already in the right mode. The page also sets `color-scheme` to the mode, so the browser's own selects, date and time pickers and scrollbars match it. No library is added; the button's icons come from Lucide.

## 4.5 Backend

Python 3.12 with uv, FastAPI and SQLAlchemy Core in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root. Pydantic checks every request. Each request runs in one transaction. The rules live in plain functions, separate from the API routes, so pytest can test them directly with a fixed "today". The stage-change rules of 3.3 are in one function, used by every way a stage can change. "Today" and "now" come from one place, `clock.py`. The sample data is a Python module, and `npm run seed` runs it as a command with an optional `--yes`.

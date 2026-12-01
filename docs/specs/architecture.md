# Spec: Architecture

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

How sign-in works is in 4.9, in `docs/specs/sign-in.md`, and deploying to Render is in 4.10, in `docs/specs/running.md`.

## 4.1 How it fits together

```
Browser (Chrome or Edge)
   │  On the web: https://<service name>.onrender.com
   │  On this computer: http://localhost:5173 (npm run dev) or http://localhost:8000 (npm start)
   │
   ├──── sign in, renew, sign out ────▶ Supabase Auth
   │
   ▼
npm run dev: Vite dev server ── serves the React app, and passes /api/* to the backend
On Render and with npm start: FastAPI serves the built app itself
   │
   ▼
FastAPI ── checks each request's token against Supabase's signing keys (4.9)
   │  SQLAlchemy Core
   ▼
PostgreSQL on Supabase, through its session pooler (DATABASE_URL)
The tests and test mode: a SQLite file of their own instead
```

- The frontend only talks to the backend through the JSON API under `/api`, and to Supabase Auth to sign in. It never reaches the database itself.
- The backend holds every rule in section 3: validation, stage changes, deleting, timelines, the dashboard figures, and who added and changed each record. The frontend repeats only what it needs to feel instant and to keep the console clean: form checks, the pipeline's figures while a card moves, and the checks that would otherwise end in a refused request (a duplicate organization name, moving a main contact to another organization). Chrome logs every refused request as a console error, so the frontend checks first; the backend still enforces every rule.
- On start, the backend runs any migrations not yet run (4.2). If that created the tables, it loads the sample data. A database whose records have all been deleted is left empty.
- `npm run dev` runs `scripts/preflight.mjs` (the checks in section 2), then the backend, the frontend and `scripts/open-when-ready.mjs`, which waits until both answer through `/api/health` and opens the browser. The backend runs without auto-reload, because the reloader's extra process isn't always stopped on Windows. The frontend's dev server is started with `--bypass-lock`, because Vite otherwise refuses a second dev server for the same project, which would stop the end-to-end tests from running while the app is open.
- `npm run dev` and `npm start` read `.env` and pass its settings on (`scripts/with-env.mjs`); settings already in the environment win. The backend reads its settings from the environment, so on Render the same names come from Render's own settings. In test mode `.env` isn't read at all, and the backend never reads the Supabase settings (decision 12).

**Settings.** Read from environment variables by the programs themselves. Locally, the three Supabase settings come from `.env`; on Render, from its settings.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_URL` | none | Supabase's PostgreSQL, through its session pooler. Required, except in test mode |
| `SUPABASE_URL` | none | The Supabase project's address, for signing in and for its signing keys. Required, except in test mode |
| `SUPABASE_PUBLISHABLE_KEY` | none | The key the browser signs in with. It's public by design, and the backend hands it to the browser through `/api/config`. Required, except in test mode |
| `ACCOUNTABLE_TIME_ZONE` | `Europe/Paris` | The team's time zone, for today and now (decision 14) |
| `ACCOUNTABLE_TESTING` | unset | When `1`, test mode (decision 12): a local SQLite file, the test sign-in (4.9), and `POST /api/testing/reset` (4.3). The Supabase settings are never read |
| `ACCOUNTABLE_DB` | `data/e2e.db`, relative to the repo root | In test mode, the SQLite file, for the backend and the seed command |
| `ACCOUNTABLE_API_PORT` | `8000` | The backend's port, also used by Vite's proxy, the preflight and the open script, and the port `npm start` serves on |
| `ACCOUNTABLE_WEB_PORT` | `5173` | The frontend's port, also used by the preflight and the open script |
| `ACCOUNTABLE_NO_OPEN` | unset | When set, `npm run dev` waits for the app but doesn't open a browser |
| `PORT` | unset | Set by Render. When set, the backend listens on that port on every network interface. It refuses to start in test mode with `PORT` set (decision 12). The built frontend is served when the backend starts with `--built`, as Render's start command and `npm start` do |

## 4.2 Data model

Five tables, in SQLAlchemy Core with no raw SQL, using types that work in both PostgreSQL and SQLite: PostgreSQL on Supabase for the app, and SQLite for the tests and test mode. Every table but `users` has `id` (integer primary key), `created_at` and `updated_at` (UTC timestamps), and `created_by` and `updated_by`, foreign keys to `users`, not null.

**users:** `id` text primary key, the person's Supabase user id (for the made-up teammates, a fixed made-up one); `email` text, not null; `full_name` text, nullable; `created_at` and `updated_at`. It's kept up to date from each person's token (decision 15), and nothing is ever deleted from it.

**organizations:** `name` text, not null, unique ignoring case; `website`, `industry`, `notes` text, nullable.

**contacts:** `organization_id` foreign key, not null; `name` text, not null; `email`, `phone`, `job_title` text, nullable; `status` text, not null, one of `lead`, `qualified`, `customer`.

**deals:** `name` text, not null; `organization_id` foreign key, not null; `contact_id` foreign key, not null; `stage` text, not null, one of `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`; `value_usd` integer, not null, 0 or more; `probability` integer, not null, 0 to 100; `close_date` date, not null; `board_position` integer, not null, the order within its stage starting at 0 at the top.

**activities:** `kind` text, not null, one of `note`, `call`, `email`, `stage_change`; `contact_id` and `deal_id` foreign keys, nullable, with exactly one of them set; `description` text, not null; `occurred_at` UTC timestamp, not null; `follow_up_date` date, nullable; `follow_up_done` boolean, not null, false by default; `from_stage` and `to_stage` text, set only on stage-change entries.

Indexes on every foreign key between records, on `deals.stage` and `deals.close_date`, and on `activities.follow_up_date`.

Rules the database can't hold alone, such as "the main contact works at the deal's organization", are checked by the backend in the same transaction as the change. Deletes are done by the backend in a set order inside one transaction (activities, then deals, then contacts, then the organization). In SQLite, foreign keys are switched on as a safety net, and SQLite waits up to 5 seconds for a lock, so `npm run seed` and a test copy of the app don't fail when they meet. SQLite runs table changes inside the transaction too, as PostgreSQL does (Python's `sqlite3` with `autocommit=False`).

**Migrations.** Every change to the tables is a numbered migration in the backend (`backend/accountable/migrations/`), run in order when the backend starts, and recorded in the database so it runs only once. They're Alembic's, configured in code (`db.py`), with no `alembic.ini`. The migrations not yet run, and the first load of the sample data when they created the tables, happen together in one transaction, so a first start that fails half-way leaves the database as it was, and the next start tries again. The first builds the tables as this section describes them. A unit test checks that the migrations build the same tables as `tables.py`. The unit tests build their tables straight from `tables.py`, marked as migrated, which is quicker.

**Row-level security.** On PostgreSQL, a migration turns on row-level security for every table, Alembic's own `alembic_version` included, with no policies. Supabase's Data API then serves none of the data to anyone holding the publishable key, which is public. The backend connects as the tables' owner, which row-level security doesn't restrict. Every table a later change adds turns it on too. This is the one place with raw SQL, because SQLAlchemy has no way to say it, and it's skipped on SQLite.

## 4.3 API

JSON over HTTP. Every route needs a signed-in person's token (4.9), except `/api/health` and `/api/config` (decision 16). Dates are `YYYY-MM-DD`; times are ISO 8601 in UTC, shown in the team's time zone by the frontend (decision 14). Money is whole dollars. The API describes itself at `/api/docs` with `npm run dev` and in test mode. On Render and with `npm start` that page is switched off, because a browser opening it can't send a token, and signed-out visitors shouldn't see it.

| Method and path | What it does |
|---|---|
| `GET /api/health` | Says the backend is up. Needs no sign-in |
| `GET /api/config` | What the sign-in screen needs: the kind of sign-in (Supabase, or the test kind in test mode), Supabase's address and publishable key, and the team's time zone. Needs no sign-in |
| `GET /api/me` | The signed-in person: id, email and full name |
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
| `POST /api/testing/sign-in` | Only in test mode: `{email, password}` for a made-up teammate gives a token (4.9). Absent otherwise |
| `POST /api/testing/reset` | Only in test mode, and with a token like every other route: reloads the sample data, so each end-to-end test starts from it. Absent otherwise |

- Every record, timeline entry and recent activity comes with who added it and who changed it last, each as `{id, name}`, where the name is the full name or the email address (3.14), and when.
- `move` renumbers the whole stage, hidden Won and Lost deals included, so the order stays whole numbers and survives a refresh.
- Every list is small enough to send whole; the frontend searches, sorts and pages it.
- Errors come back as `{"detail": "message", "fields": {"name": "message"}}`, with 401 for a missing or bad token ("Sign in to continue."), 404 for a missing record, 409 for a blocked change, 422 for invalid input and 503 when the database can't be reached, or Supabase can't be reached for its signing keys ("Accountable can't reach its sign-in service. Try again in a moment."). The messages are written to be shown to the user as they are.
- In the built app (4.10), any address outside `/api` gets the frontend's page, and an unknown address under `/api` gets 404.

## 4.4 Frontend

React, Vite and TypeScript in `frontend/`. Mature libraries do the heavy lifting, as `docs/TECH_STACK.md` asks:

| Need | Library |
|---|---|
| Pages and addresses | React Router |
| Fetching, caching and updating data, including instant pipeline moves | TanStack Query |
| Tables: search, sort and pages | TanStack Table |
| Drag and drop, with keyboard support | dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`) |
| Charts, with their tooltips | Recharts |
| Dialogs and the menu | Radix UI |
| Styling, with the brand's tokens | Tailwind CSS |
| Forms and their checks | React Hook Form with Zod |
| Dates | date-fns |
| Icons | Lucide |
| Short messages after an action | Sonner |
| Fonts, bundled with the app | Fontsource (Instrument Sans, Instrument Serif, JetBrains Mono) |

The pickers in forms are the browser's own selects, which are accessible and keyboard-friendly as they are. The Industry field suggests from a list of the industries in use.

Pages and their addresses: `/` Dashboard, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`. Any other address shows "Page not found" with a link to the dashboard. Signed out, every address shows the sign-in screen instead, and keeps its address (3.14).

**Signing in.** The frontend signs in through Supabase Auth's HTTP API, or the test sign-in in test mode, and sends the token with every request (4.9). Signing out clears TanStack Query's cache, so the next person to sign in on the same browser sees nothing of the last one's.

After any change, the data it affects is fetched again: tables, record pages, timelines, the pipeline and the dashboard. A pipeline move updates the board at once and puts it back if the backend refuses. Record pages find their record in the lists already loaded, so the address of a deleted record shows "doesn't exist any more" without a request that fails.

**Search** (3.16) matches against the organizations, contacts and deals lists, fetched again when the field gets the focus, with the same matching as the tables' search (decision 13).

**Dates and times** are shown in the team's time zone, which `/api/config` gives, and "today" is worked out in it, for the band's date, Late, follow-ups, day headings and the forms' starting values (decision 14). Date-only values (`YYYY-MM-DD`) are always read as calendar dates, never through `new Date(string)`, which would read them as UTC midnight and show the day before in the Americas. A time typed in a form is read as the team's (`@date-fns/tz` and its offsets): in the hour that happens twice when the clocks go back it's the first of the two, and in the hour skipped when they go forward it moves on an hour, whatever the computer's own time zone.

**Light and dark.** Every color is a token (4.6), defined once in `frontend/src/styles.css` with its light value, and again with its dark value under `[data-theme="dark"]` on the `<html>` element. Color values appear nowhere else: components, the stage and status colors and the charts all use the tokens by name, and there are no `dark:` variants. A lint rule fails any color written into the code (4.8). The messages after an action keep Sonner's own light look in light mode, as before dark mode was added, and in dark mode `styles.css` points Sonner's color variables at `raised` and `ink`. Switching the mode changes that one attribute, so everything on screen changes together, charts included. The choice is kept in the browser's local storage under `accountable-theme`, as `light`, `dark` or `system`. A short script in `index.html` reads it and sets the attribute before the app's code loads, so the first paint is already in the right mode, the sign-in screen included. For `system` it asks the browser whether the device is in dark mode (`prefers-color-scheme`), and the app then follows the device's changes as they happen. The page also sets `color-scheme` to the mode, so the browser's own selects, date and time pickers and scrollbars match it. No library is added; the menu's icons come from Lucide.

`npm run build` builds the frontend into `frontend/dist`, which FastAPI serves on Render and with `npm start` (4.10).

## 4.5 Backend

Python 3.12 with uv, FastAPI and SQLAlchemy Core in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root. Pydantic checks every request. Each request runs in one transaction. The rules live in plain functions, separate from the API routes, so pytest can test them directly with a fixed "today" and a made-up person. The stage-change rules of 3.3 are in one function, used by every way a stage can change. "Today" and "now" come from one place, `clock.py`, in the team's time zone (decision 14). The person behind each request comes from one dependency that reads the token (4.9), and the services take their id as an argument. The sample data is a Python module, and `npm run seed` runs it as a command with an optional `--yes`, in test mode only (section 2).

The engine is PostgreSQL on Supabase, with a small pool whose connections are checked before use (4.10), or a SQLite file in test mode and in the unit tests. Started with `--built`, as on Render and from `npm start`, the backend also serves the built frontend from `frontend/dist`.

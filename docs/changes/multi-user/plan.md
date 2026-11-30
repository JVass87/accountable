# Plan: sign-in, search and a user menu

This plan builds `docs/changes/multi-user/intent.md` as `docs/spec.md` and its area files describe it: `sign-in.md` (3.14, 3.15, 4.9), `records.md` (3.16), `running.md` (section 2, 3.11, 3.12, 4.10), `architecture.md` (4.1 to 4.5), `look-and-feel.md` (3.13, 4.6, 4.7) and `testing.md` (4.8), with decisions 10 to 16.

## Files that change

The work is split into seven parts. **Every file belongs to exactly one part**, so seven agents could build them at once without two of them editing the same file. An agent edits only its own part's files. When it needs something from another part, it builds against the contracts at the end of this section, and asks that part's owner for anything they don't cover. Each agent works in its own git worktree, and the lead merges the parts at the end of each step in Order of work. "New" marks a file that doesn't exist yet, and "deleted" one that goes.

### Part A: the database and the server

The tables, migrations, settings, clock and startup, and serving the app the way Render does.

- `pyproject.toml`, `uv.lock`: the four new backend packages (below), and the `accountable-serve` command keeps its name.
- `backend/accountable/settings.py`: `database_url()`, `supabase_url()`, `supabase_publishable_key()`, `time_zone()` (a `ZoneInfo`, `Europe/Paris` unless `ACCOUNTABLE_TIME_ZONE` says otherwise), `testing()`, `db_path()` (default `data/e2e.db`, test mode only), `api_port()`, `render_port()` (`PORT`). In test mode the three Supabase functions are never called.
- `backend/accountable/clock.py`: `today()` and `now_utc()` from the team's time zone (decision 14).
- `backend/accountable/tables.py`: the `users` table, and `created_by` and `updated_by` on the four record tables (4.2).
- `backend/accountable/db.py`: `make_engine()` for PostgreSQL (a pool of 3 with 2 more at a pinch, connections checked before use) or a SQLite file (foreign keys on, 5-second wait, as now). `prepare_database(engine)` runs the migrations not yet run and, if that created the tables, loads the sample data, in one transaction. `create_schema()` stays, for the unit tests' speed.
- `backend/accountable/migrations/env.py`, `backend/accountable/migrations/versions/0001_tables.py`, `backend/accountable/migrations/versions/0002_row_level_security.py` (all new): Alembic, configured in code with no `alembic.ini`. 0001 builds the five tables. 0002 turns on row-level security for every table on PostgreSQL and does nothing on SQLite.
- `backend/accountable/main.py`: startup through `prepare_database()`. Includes Part B's routers. Serves `frontend/dist` with the app's page for any address outside `/api`, and switches `/api/docs` off, when started with `--built`. Refuses to start in test mode when `PORT` is set, so test mode can never answer on Render.
- `backend/accountable/serve.py`: `--built`; with `PORT` set, listens on `0.0.0.0` at that port, and otherwise on `127.0.0.1` at `ACCOUNTABLE_API_PORT`.
- `render.yaml` (new): one free web service, as 4.10 describes it, with `autoDeployTrigger: checksPass`, no branch, the health check on `/api/health`, and the three Supabase settings as `sync: false`.
- `.env.example` (new): the three names with no values.
- `backend/tests/test_app.py`: startup, serving the built app, `/api/docs` switched off, and the test-mode guard.
- `backend/tests/test_migrations.py`, `backend/tests/test_clock.py`, `backend/tests/test_settings.py` (all new).

### Part B: sign-in and who added it, in the backend

The token check, the people, every service recording who, and the sample data's teammates.

- `backend/accountable/auth.py` (new): the `CurrentUser` dependency (4.9). A key source that fetches Supabase's signing keys and fetches them again for an unknown key, or a test key source in test mode. `open_router`, with `GET /api/health` (moved from `api.py`) and `GET /api/config`. `testing_router`, with `POST /api/testing/sign-in`.
- `backend/accountable/services/users.py` (new): bringing a person's row up to date from their token, writing only when the email or name has changed.
- `backend/accountable/api.py`: every route through `CurrentUser`; `GET /api/me`; passes `Stamp` to the services.
- `backend/accountable/stamp.py` (new): `Stamp(now, by)`, the time and the person behind a change, which every write takes in place of `now`.
- `backend/accountable/schemas.py`: `PersonRef {id, name}`, with `created_by`, `updated_by`, `created_at` and `updated_at` on every record, timeline entry and recent activity; `Me`; `Config`.
- `backend/accountable/errors.py`: 401 ("Sign in to continue."), and 503 ("Accountable can't reach its database. Try again in a moment.") when the database can't be reached.
- `backend/accountable/services/organizations.py`, `contacts.py`, `deals.py`, `activities.py`, `pipeline.py`, `timelines.py`, `dashboard.py`: the `Stamp` on every insert and update, names joined in from `users`. `pipeline.py` also locks the stage's rows before renumbering (Risks).
- `backend/accountable/stages.py`: `apply_stage_change()` records who on the deal, the stage-change entry and a contact made a customer.
- `backend/accountable/sample_data.py`, `backend/accountable/seed.py`: the three teammates with fixed ids at `example.com` (3.11, decision 11), who added and changed each sample record, the seed's two questions (section 2), and loading into the connection `prepare_database()` hands it.
- `backend/tests/conftest.py`: a made-up person behind every request by default, a fixture for requests with no person, and the one-second limit (4.8), which is off when `CI` is set.
- `backend/tests/test_dashboard.py`: builds its known data once per module and copies the database file for each test, which brings its three slowest tests (1.2 to 1.3 seconds today, all in setup) well under a second.
- `backend/tests/test_records.py`, `test_stage_changes.py`, `test_timelines.py`, `test_activities.py`, `test_pipeline.py`, `test_deletes.py`, `test_seed.py`: whatever the new fields and the `Stamp` change, and the new checks in Proof.
- `backend/tests/test_auth.py`, `backend/tests/test_who_added.py`, `backend/tests/test_users.py` (all new).

### Part C: the commands, the test harness and the docs

How Accountable is started, the end-to-end harness, ui-check, the frontend tests' speed, and the docs.

- `package.json`: `dev` and `seed` through `scripts/with-env.mjs`; `predev`, `prestart` and `preseed` check `.env`; `start` (builds, then `accountable-serve --built`); `build` (the frontend workspace's `build`); `dev:test`.
- `scripts/preflight.mjs`: with `--env`, checks the three settings in `.env` and stops with section 2's message, naming each one that's missing. Skipped in test mode. `npm test` and `npm run check` don't pass `--env`.
- `scripts/with-env.mjs` (new): loads `.env` with Node's own `process.loadEnvFile()`, unless `ACCOUNTABLE_TESTING=1`, then runs the command it's given.
- `scripts/dev-test.mjs` (new): `npm run dev:test` deletes `data/ui-check.db`, then runs `npm run dev` in test mode on ports 5175 and 8002, without opening a browser, and writes its process id to `data/ui-check.pid`. `npm run dev:test -- --stop` stops it. It also stops itself after an hour.
- `frontend/vite.config.ts`: the one-second limit for Vitest (`testTimeout` and `hookTimeout`), and five seconds on CI.
- `frontend/src/components/DataTable.test.tsx`, `frontend/src/pages/OrganizationsPage.test.tsx`, `frontend/src/components/forms/OrganizationForm.test.tsx`, `frontend/src/components/forms/DealForm.test.tsx`, `frontend/src/components/forms/ContactForm.test.tsx`: brought under a second. They're 1.0 to 1.75 seconds today, mostly from typing a character at a time and rendering 50-row pages.
- `e2e/fixtures.ts`: signs in as Maya Ito before each test, unless the test says `signedIn: false`, by calling `POST /api/testing/sign-in` and putting the session in local storage before the page loads. Fails any test whose page sends a request anywhere but the app.
- `e2e/helpers.ts`: `signIn(page, email)` through the screen, `testPassword`, and the teammates' emails.
- `e2e/smoke.spec.ts`, `e2e/reset.spec.ts`, `e2e/organizations.spec.ts`, `e2e/contacts.spec.ts`, `e2e/deals.spec.ts`, `e2e/pipeline.spec.ts`: signed in. `reset.spec.ts` checks the test-mode question.
- `.claude/agents/ui-check.md`: starts and stops its own copy, signs in as Maya Ito, chooses the theme in the menu, and checks the sign-in screen, the search's matches and the open menu too (4.8).
- `.claude/hooks/ui-check-bash.mjs` (new): lets ui-check's shell run only `npm run dev:test` and `npm run dev:test -- --stop`.
- `AGENTS.md`: the commands (`npm start`, `npm run dev:test`, `.env`), and ui-check starting its own copy.
- `docs/STATUS.md`: "How to run" (setting up Supabase, writing `.env`, adding a teammate with the one line of SQL that sets their name, `npm start`, deploying to Render) and this change's section.
- `docs/spec.md` and `docs/specs/*.md`: only where the build departs from the spec. The other parts report each departure to Part C instead of editing the spec.

### Part D: sign-in, in the frontend

- `frontend/src/auth/session.ts` (new): reading, writing and clearing the stored session (`accountable-session`), and when it runs out.
- `frontend/src/auth/supabase.ts` (new): Supabase Auth's HTTP API with `fetch`: sign in with a password, renew, sign out, and each failure mapped to 3.14's messages.
- `frontend/src/auth/testSignIn.ts` (new): the test-mode sign-in, through `POST /api/testing/sign-in`.
- `frontend/src/auth/SessionProvider.tsx` (new): loads `/api/config`, hands its time zone to Part E's `setTeamTimeZone()`, keeps the session, renews it a minute before it runs out, loads `/api/me`, signs out (clearing TanStack Query's cache), follows other tabs through the `storage` event, and gives `useSession()`.
- `frontend/src/auth/test-session.tsx` (new): wraps a component in a signed-in session as Maya Ito, for other parts' unit tests.
- `frontend/src/api/client.ts`: sends the token with every request, ends the session on a 401, and has the two wordings of the connection message (3.12).
- `frontend/src/components/ConnectionBanner.tsx`: the wording for the web or for `npm run dev`.
- `frontend/src/pages/SignInPage.tsx` (new): the sign-in screen (3.14, 4.7).
- `frontend/src/components/Logo.tsx` (new): the logo mark and the wordmark, for the sign-in screen and the band.
- `frontend/src/App.tsx`: shows the sign-in screen at any address while signed out, and nothing until `/api/config` has answered.
- `frontend/src/main.tsx`: wraps the app in `SessionProvider`.
- `frontend/src/pages/pages-test-helpers.tsx`: `renderApp()` starts signed in as Maya Ito, with `/api/config` and `/api/me` answered, or signed out when a test asks.
- Tests: `frontend/src/auth/session.test.ts`, `supabase.test.ts`, `SessionProvider.test.tsx`, `frontend/src/pages/SignInPage.test.tsx` (all new); `frontend/src/api/client.test.ts`, `frontend/src/App.test.tsx`, `frontend/src/components/ConnectionBanner.test.tsx`.
- `e2e/sign-in.spec.ts` (new).

### Part E: who added it and the team's time zone, in the frontend

- `frontend/package.json`, `package-lock.json`: `@date-fns/tz` (below), and a `build` script (`vite build`).
- `frontend/src/api/types.ts`: `Me`, `PersonRef`, and `created_by`, `updated_by`, `created_at` and `updated_at` on records, timeline entries and recent activity.
- `frontend/src/lib/dates.ts`: `setTeamTimeZone()`, with today, days and the `datetime-local` value worked out in the team's zone, and `fromZonedInput()` to read a typed date and time as the team's.
- `frontend/src/lib/format.ts`: dates and times shown in the team's zone; `formatToday(style)` for the band and the dashboard's accent line; `displayName(person)` and `personInitials(person)` (3.14).
- `frontend/src/components/AddedBy.tsx` (new): "Added by Maya Ito on Nov 20, 2026. Last changed by Leo Martins on Nov 27, 2026." (3.8).
- `frontend/src/components/Timeline.tsx`: who added each entry (3.4).
- `frontend/src/pages/OrganizationPage.tsx`, `ContactPage.tsx`, `DealPage.tsx`: `AddedBy` under the details.
- `frontend/src/pages/DashboardPage.tsx`: who added each recent activity, and the accent line from `formatToday()`.
- `frontend/src/components/forms/ActivityForm.tsx`: When starts at the team's now, and is read as the team's time.
- `frontend/src/test-utils.tsx`: the record builders gain the new fields.
- Tests: `frontend/src/lib/dates.test.ts`, `format.test.ts`, `frontend/src/components/Timeline.test.tsx`, `frontend/src/components/forms/ActivityForm.test.tsx` (also under a second: 1.3 seconds today), `frontend/src/pages/OrganizationPage.test.tsx`, `ContactPage.test.tsx`, `DealPage.test.tsx`, `DashboardPage.test.tsx` (also under a second: 1.2 seconds today); `frontend/src/components/AddedBy.test.tsx` (new).
- `e2e/activities.spec.ts`, `e2e/record-pages.spec.ts`, `e2e/dashboard.spec.ts`: who added, as Proof lists.

### Part F: search and the band

- `frontend/src/lib/search.ts` (new): matching (both sides lowercased, then a part of the name, as the tables' `includesString` does), the three groups sorted by name, five in each, and the count for "See all".
- `frontend/src/components/SearchField.tsx` (new): the combo box and its matches (3.16, 4.7). It fetches the three lists again when it gets the focus, and "See all" opens `/contacts?q=…` and the like.
- `frontend/src/styles.css`: `band-field` and `band-field-hover`, in both modes, with their contrast checked (4.6).
- `frontend/src/components/Layout.tsx`: the band's date from `formatToday()` and the logo from `Logo` in phase 1, the search field in phase 2, and the menu in place of the dark mode button in phase 3.
- Tests: `frontend/src/lib/search.test.ts`, `frontend/src/components/SearchField.test.tsx` (both new), `frontend/src/components/Layout.test.tsx`.
- `e2e/search.spec.ts` (new), `e2e/screens.spec.ts` (every section and the sign-in screen at 1280 without scrolling sideways).

### Part G: the menu and the theme

- `frontend/src/lib/theme.ts`: `light`, `dark` or `system` stored, light by default; `resolveTheme()`; applying the choice.
- `frontend/index.html`: resolves `system` before the first paint, and follows the device's changes while the choice is `system`. It lives here, so it covers the sign-in screen too without touching `main.tsx`.
- `frontend/src/components/UserMenu.tsx` (new): the initials button and the Radix dropdown menu (3.15, 4.7), with sign-out through `useSession()`.
- `frontend/src/components/DarkModeButton.tsx`, `frontend/src/components/DarkModeButton.test.tsx` (deleted, once Part F has taken the button out of the band).
- Tests: `frontend/src/lib/theme.test.ts`, `frontend/src/components/UserMenu.test.tsx` (new).
- `e2e/theme.spec.ts` (new), `e2e/dark-mode.spec.ts` (deleted, replaced by `theme.spec.ts`).

### Not changed

`.github/workflows/ci.yml`, because GitHub already sets `CI`, the checks need no secrets, and the end-to-end tests run in test mode. `playwright.config.ts`, which already starts the app with `ACCOUNTABLE_TESTING=1`, its own ports and `data/e2e.db`. Also `lefthook.yml`, `.gitignore` (it already ignores `data/`, `dist/` and `.env` but not `.env.example`), `frontend/src/api/queries.ts` and `frontend/src/components/DataTable.tsx`.

### New packages, and the case for each

The intent allows a new package only when the plan makes the case for it.

- **`psycopg[binary]`** (Part A): SQLAlchemy needs a driver to reach PostgreSQL, and Python has none built in. psycopg 3 is the main one, and SQLAlchemy supports it directly. The `binary` extra bundles the client library, so nothing else is installed on Mac, Windows or Render.
- **`alembic`** (Part A): migrations that run on start, each once, in order, recorded in the database. Alembic is SQLAlchemy's own migration tool, by the same author. The migrations test needs its comparison of a database with `tables.py`. A hand-written runner would be small at first, but `docs/TECH_STACK.md` says not to hand-roll what a mature library does.
- **`pyjwt[crypto]`** (Part B): Supabase signs tokens with an elliptic-curve key (ES256), and Python's standard library can't check that signature. PyJWT's `PyJWKClient` also fetches and caches the signing keys. It signs the test tokens too. The other way is to ask Supabase's `/auth/v1/user` about every request, which puts a network round trip and Supabase itself in the path of every API call, and breaks the half-second rule (3.12).
- **`tzdata`** (Part A): `zoneinfo` reads the operating system's time-zone database, and Windows has none, so `ZoneInfo("Europe/Paris")` fails there. `tzdata` is the Python core team's copy of that database, and holds only data.
- **`@date-fns/tz`** (Part E): showing times in a zone other than the browser's, and reading a typed time as Paris time, means converting across daylight saving. It's date-fns's own companion package (`TZDate`), for the date-fns 4 already in use. Hand-written conversions with `Intl` go wrong in exactly the hour that happens twice, or not at all, each year.

No other package is added. Sign-in uses `fetch` and the menu uses Radix, which is already installed.

### Contracts between the parts

These names and shapes are fixed now, so that each part can build against the others before they exist.

- **`users` and the record tables** (A, for B): `users.id` text, `email` text, `full_name` text or null. `created_by` and `updated_by` are text, not null, and point at `users.id`.
- **Startup** (A, B): `prepare_database(engine)` calls `seed.load_sample_data(conn, today, now)` with the open connection. `main.py` includes `api.router`, `auth.open_router`, and `auth.testing_router` in test mode.
- **Settings** (A, for B): the function names in Part A; `auth.py` reads Supabase's address only through `settings.supabase_url()`, and only outside test mode.
- **`GET /api/config`** (B, for D): `{"sign_in": "supabase" | "test", "supabase_url": str | null, "supabase_publishable_key": str | null, "time_zone": "Europe/Paris"}`.
- **`GET /api/me`** (B, for D): `{"id": str, "email": str, "full_name": str | null}`.
- **`POST /api/testing/sign-in`** (B, for C and D): `{"email", "password"}` gives `{"access_token": str, "expires_in": 86400}`, or 400 with "That email and password don't match." The password is `TEST_PASSWORD` in `auth.py`, which `e2e/helpers.ts` and `ui-check.md` repeat.
- **`PersonRef`** (B, for E): `{"id": str, "name": str}`, where the name is the full name, or the email address.
- **The stored session** (D, for C): local storage `accountable-session` holds `{"access_token": str, "refresh_token": str | null, "expires_at": number}`, with `expires_at` in seconds since 1970.
- **Frontend** (D, E, F, G): E's `types.ts` has `Me` (the shape of `/api/me`) and `PersonRef`. `useSession()` gives `{person: Me, signOut(): Promise<void>}`. E's `setTeamTimeZone(zone)`, `formatToday(style)`, and `displayName(me)` and `personInitials(me)`, which take a `Me`. D's `Logo`, F's `SearchField` and G's `UserMenu` all take no props.

## Order of work

Three phases: sign-in and the database first, then search, then the user menu. Inside a phase, the parts named in one step work at the same time. The lead merges their worktrees at the end of each step, runs `npm run check:quick`, and runs `npm run check` at the end of each phase. A phase is done when `npm run check` passes and its own proof holds.

### Phase 1: sign-in and the database

**Step 1.1: the ground.** Parts A, B, C and E, at once.

- A: the four backend packages, `settings.py`, `clock.py`, the `users` table and the new columns in `tables.py`, the two migrations, `db.py`, and `test_migrations.py`, `test_clock.py` and `test_settings.py`.
- B: the one-second limit in `conftest.py`, and `test_dashboard.py` built once per module. Then `stamp.py`, and `sample_data.py` and `seed.py` with the teammates and who added each record, against A's columns.
- C: the one-second limit in `vite.config.ts`, and its five slow test files brought under it.
- E: `@date-fns/tz`, `types.ts`, `dates.ts` and `format.ts` in the team's zone, and `ActivityForm.test.tsx` and `DashboardPage.test.tsx` brought under a second.
- Done when: `npm run check:quick` passes with no unit test over a second, and the migrations build the same tables as `tables.py`.

**Step 1.2: the backend signs everyone in.** Part B.

- `auth.py`, `services/users.py`, `api.py` through `CurrentUser`, `schemas.py`, `errors.py`, `Stamp` in every service and in `stages.py`, the stage lock in `pipeline.py`, and `test_auth.py`, `test_who_added.py` and `test_users.py`.
- Done when: every route but the two open ones refuses each kind of bad token, and every way a record changes records who did it.

**Step 1.3: running it.** Parts A and C, at once.

- A: `main.py` (startup in one transaction, B's routers, the built app, `/api/docs` off when built, the test-mode guard), `serve.py`, `render.yaml`, `.env.example` and `test_app.py`.
- C: `package.json`, `preflight.mjs`, `with-env.mjs`, `dev-test.mjs`, the sign-in fixture and the outside-request check in `e2e/fixtures.ts`, and `helpers.ts`.
- Done when: in a scratch clone with no `.env`, `npm run dev` and `npm start` stop with the plain message. With the person's `.env`, the backend migrates Supabase and loads the sample data, and `GET /api/me` with no token gets 401.

**Step 1.4: the frontend signs in and shows who.** Parts C, D, E and F, at once.

- D: everything in Part D.
- E: `AddedBy`, the timeline, the record pages, the dashboard, `ActivityForm`, `test-utils.tsx`, and its e2e specs.
- F: in `Layout.tsx`, the band's date from `formatToday()`, and the logo from `Logo`.
- C: the six e2e specs it owns signed in, `ui-check.md` and its hook, `AGENTS.md`, and "How to run" in `docs/STATUS.md`.
- Done when: `npm run check` passes, and the phase 1 checks by hand in Proof hold.

### Phase 2: search

**Step 2.1.** Part F, with Part C.

- F: `search.ts`, `SearchField.tsx`, the two tokens in `styles.css`, the field in the band, their tests, `e2e/search.spec.ts`, and `e2e/screens.spec.ts` with the wider band.
- C: `ui-check.md` also looks at the search's matches.
- Done when: `npm run check` passes, search finds each kind of record by part of its name in any case, and no section scrolls sideways at 1280.

### Phase 3: the user menu

**Step 3.1.** Part G.

- `theme.ts`, `index.html`, `UserMenu.tsx`, their tests and `e2e/theme.spec.ts`.

**Step 3.2.** Parts F, G, D and C.

- F: `UserMenu` in the band in place of `DarkModeButton`, with `Layout.test.tsx` and `screens.spec.ts`.
- D: signing out from the menu, in `e2e/sign-in.spec.ts`. Until the menu is in the band, there's nothing to click.
- G, once F is merged: deletes `DarkModeButton.tsx`, its test and `e2e/dark-mode.spec.ts`.
- C: `ui-check.md` chooses the theme in the menu. Then `docs/STATUS.md`, and any departures reported to it in the spec.
- Done when: `npm run check` passes, ui-check reports nothing broken in either mode, and every check by hand in Proof holds.

## Risks

1. **Questions still open from Design.** Three are left, so ask the person before step 1.1.
   - Which region is the Supabase project in? `render.yaml` needs the Render region nearest it, and the region can't change once the service exists.
   - Should `npm run seed` run against Supabase at all? The spec lets it, after a question that says it replaces the whole team's data. The safer choice is to let it run only in test mode.
   - Is ui-check's shell, limited to `npm run dev:test`, acceptable?
2. **`npm run dev` works on the team's live data**, as the intent says, so anything typed while trying a change is real for everyone. Mitigation: the tests and ui-check never use `.env` (decision 12), and "How to run" says so plainly.
3. **The one-second rule already fails, and is close to failing for many more tests.** Today 3 backend tests (1.2 to 1.3 seconds) and 8 frontend tests (1.0 to 1.75 seconds) take longer, and 35 more frontend tests take over half a second, so a busy moment could push them over. Mitigation: step 1.1 brings the 11 under the limit before anything else, aiming for half a second. The limit is off on CI. If a test still trips it now and then, it gets faster, rather than the limit getting looser.
4. **Test mode on the web would let anyone in.** Its sign-in accepts a password written in the repo. Mitigation: it never reads the Supabase settings, so it can't reach the team's data. The backend refuses to start in test mode when `PORT` is set, as it is on Render. A unit test checks that `render.yaml` never sets `ACCOUNTABLE_TESTING`. The guard is one line more than 4.10 says, so Part C adds it to the spec.
5. **Supabase's signing keys.** New projects sign with an ES256 key published at `/auth/v1/.well-known/jwks.json`, and older ones with a shared secret that this design doesn't accept. Mitigation: in step 1.3, check the project's keys address, which is public, and stop to ask if it lists no keys.
6. **Supabase starts empty if the first start fails half-way.** If the migrations ran but loading the sample data failed, the next start would see the tables and skip it. Mitigation: migrations and the sample data run in one transaction, which PostgreSQL allows for table changes, so either both happen or neither does.
7. **Two people moving cards in the same column at once.** On PostgreSQL, two renumberings could interleave and undo one move. Mitigation: `move` locks the stage's deals first (`with_for_update()`, which SQLite ignores), so the second waits for the first.
8. **The free plans' limits.** The session pooler allows few connections, so the pool stays at 3 with 2 more at a pinch. Render's free service sleeps after 15 minutes, and its first visit takes about a minute, which 3.12 already allows.
9. **Render's Python runtime may not have Node** to build the frontend. Mitigation: the first deploy shows it. If it doesn't, the service uses Render's Node runtime and installs uv in the build command, and Part C updates 4.10.
10. **The band at 1280 pixels.** It gains a 240-pixel search field and a 32-pixel menu button, and loses the 36-pixel dark mode button. Mitigation: `screens.spec.ts` checks every section in phases 2 and 3. If it's too tight, the field goes down to 200 pixels before anything else changes, and Part C updates 4.7.
11. **Times in another time zone.** A typed When is read as Paris time whatever the browser's zone, which is easy to get wrong across daylight saving. Mitigation: `@date-fns/tz`, and unit tests in a browser zone far from Paris (America/Los_Angeles) on the days the clocks change.
12. **The session in local storage** can be read by any script on the page, as with Supabase's own library. Mitigation: React escapes everything shown, the app shows no raw HTML, and nothing new is loaded from other sites.
13. **Parallel agents and the Stop hook.** Each agent's worktree runs `npm run check:quick` when it stops, and a part can fail there because of a contract another part hasn't delivered yet. Mitigation: the steps are ordered so that each part's contracts land before the parts that use them. The lead judges each step by the merged result. Only the lead runs the end-to-end tests, which use fixed ports, so two worktrees never run them at once.
14. **gitleaks and the test password.** A password in the repo could look like a secret. Mitigation: a plain word with nothing secret about it, and `npm run check`'s secrets check proves it passes.

## Proof

### Backend unit tests (pytest)

- `test_migrations.py` (new): the migrations build the same tables, columns and indexes as `tables.py`, by Alembic's comparison, on SQLite. Running them a second time changes nothing. The row-level security migration does nothing on SQLite, and on PostgreSQL turns it on for all five tables, checked from the SQL it would run.
- `test_clock.py` (new): at 23:30 UTC on a winter day, today is already the next day in Paris. At 22:30 UTC in summer, it's the next day too. Another zone in `ACCOUNTABLE_TIME_ZONE` is used.
- `test_settings.py` (new): the defaults; test mode never calls the Supabase settings, even when they're set; `render.yaml` never sets `ACCOUNTABLE_TESTING`, and sets the time zone to `Europe/Paris`.
- `test_app.py`: a new database is migrated and given the sample data, in one go. One with every record deleted is left empty. With `--built`, any address outside `/api` gets the app's page, an unknown `/api` address gets 404, and `/api/docs` is gone. Test mode with `PORT` set refuses to start.
- `test_auth.py` (new):
  - Every route but `/api/health` and `/api/config` refuses, with 401 and "Sign in to continue.": no token, a run-out token, one signed with another key, and one with the wrong audience or issuer. The routes are listed from the app itself, so a new route can't be missed.
  - A good token is accepted, and a token naming an unknown key makes the backend fetch the keys again, once. The keys come from a key source the test makes, with no network.
  - The person comes from the token, even when the body names another.
  - `/api/config` in both modes. `/api/me`.
  - Test mode: its sign-in takes each teammate with the test password, refuses a wrong password and an unknown email with the same message, and its tokens are refused outside test mode.
- `test_users.py` (new): a first request adds the person; a changed name or email updates them; an unchanged one writes nothing; a person without a name is shown by their email.
- `test_who_added.py` (new): who added and who changed it last, for adding and editing each kind of record, a stage change through the form and through a move, the stage-change entry, marking a follow-up done, and a contact made a customer by a win. Timelines and recent activity carry the name.
- `test_seed.py`: the three teammates; every sample record has who added it and who changed it last, both among the teammates; some records were changed by someone other than who added them; a deal's stage-change entries are all by the person who added the deal; the two wordings of the question.
- `test_pipeline.py`: a move locks its stage, checked through the query it runs.
- The existing tests for records, stage changes, timelines, activities, deletes and the dashboard pass with the new fields, each under a second.

### Frontend unit tests (Vitest)

- `session.test.ts` (new): storing, reading and clearing the session, and when it runs out.
- `supabase.test.ts` (new): the requests for signing in, renewing and signing out, each with the publishable key. A wrong password, too many tries and no network each give 3.14's message.
- `SessionProvider.test.tsx` (new): renews a minute before the token runs out; a 401 brings back the sign-in screen with "Your session has ended. Sign in again."; signing out clears the cache, shows "You're signed out." and reaches another tab through `storage`; the time zone from `/api/config` reaches `setTeamTimeZone()`.
- `SignInPage.test.tsx` (new): the fields' checks and messages; "Signing in" while it waits; test mode posts to the backend instead of Supabase.
- `client.test.ts`: the token on every request; a 401 ends the session; the two wordings of the connection message.
- `App.test.tsx`: signed out, every address shows the sign-in screen; after signing in, the page at that address opens.
- `ConnectionBanner.test.tsx`: the right wording on the web and from `npm run dev`.
- `dates.test.ts`, `format.test.ts`: today, day headings, follow-ups and times in Paris, with the browser in America/Los_Angeles, including the days the clocks change; a typed When read as Paris time; `displayName()` and `personInitials()` by 3.14's rule ("Dana Whitfield" DW, "Prince" P, the email's first letter).
- `AddedBy.test.tsx` (new), and `OrganizationPage.test.tsx`, `ContactPage.test.tsx`, `DealPage.test.tsx`: "Added by", and "Last changed by" only once the record has changed.
- `Timeline.test.tsx`, `DashboardPage.test.tsx`: who added each entry and each recent activity, and who moved a deal.
- `ActivityForm.test.tsx`: When starts at the team's now, and is saved as the team's time.
- `search.test.ts` (new): part of a name in any case; the three groups sorted by name; five in each and the count for "See all"; empty groups left out.
- `SearchField.test.tsx` (new): matches from the first character; Up, Down, Enter and two Escapes; opening a match empties the field; "See all" opens the table searched; "No matches for "acme"."; the lists fetched again on focus; the combo box's roles and the count announced.
- `Layout.test.tsx`: the band's date in Paris, the search field and the menu button, and no dark mode button.
- `theme.test.ts`: the three choices stored; light by default; `system` follows the device and its changes; blocked storage still changes the theme until the page closes.
- `UserMenu.test.tsx` (new): the button's name ("Menu for Dana Whitfield") and initials; the name and email, or only the email; Light, Dark and System as one group with the chosen one ticked; Escape returns the focus; "Sign out" signs out.
- Every unit test, old and new, under a second on this computer.

### End-to-end tests (Playwright)

Every test runs in test mode, signed in as Maya Ito unless it says otherwise. It fails on a console error, or on any request that leaves the app.

- `sign-in.spec.ts` (new): signed out, each of the five sections shows the sign-in screen, and a request to `/api/deals` with no token gets 401; a wrong password is refused with its message; signing in at `/deals/3` opens that deal; the session survives a reload; signing out from the menu shows "You're signed out."
- `activities.spec.ts`, `record-pages.spec.ts`: a contact added in the test shows "Added by Maya Ito"; a note logged on a deal shows Maya Ito on its timeline entry; a sample record shows a teammate; a drag to Won shows who moved it.
- `dashboard.spec.ts`: recent activity shows who added each entry, and the figures still follow a win and a new follow-up.
- `search.spec.ts` (new): "LARKSPUR" finds the organization, "whitf" finds Dana Whitfield, part of a deal's name finds the deal, and each opens its page; "See all" opens the table searched; the keyboard alone finds and opens one; "zzzz" says "No matches for "zzzz"."
- `theme.spec.ts` (new):
  - light by default;
  - Dark, then Light again, from the menu;
  - dark still on after a reload, in another section, after the test reset, and after signing out and in;
  - System follows the device's setting both ways while the page is open, through `emulateMedia`;
  - the app opens dark from `index.html` alone, with the app's code blocked;
  - with local storage refused, the menu still changes the theme, and the next visit starts in light mode.
- `screens.spec.ts`: every section and the sign-in screen at 1280 without scrolling sideways, with Chrome's scrollbars showing.
- `smoke.spec.ts`, `reset.spec.ts`, `organizations.spec.ts`, `contacts.spec.ts`, `deals.spec.ts`, `pipeline.spec.ts`: everything they checked before, signed in; the reset command in test mode asks its own question.

### The intent's success criteria

1. **`npm run check` passes and never touches Supabase, with or without `.env`.** It passes here with the person's `.env` in place, and on CI, which has none. The end-to-end tests fail on any request that leaves the app, and pytest's settings test checks that test mode never reads the Supabase settings.
2. **Signed out, every page shows the sign-in screen and every API route refuses; signed in, everything works.** `test_auth.py` covers every route and every bad token, and `sign-in.spec.ts` every section. All the other tests run signed in.
3. **Every record and activity shows who added it.** `test_who_added.py`, the page and timeline unit tests, and `record-pages.spec.ts` and `activities.spec.ts`.
4. **Search finds each kind of record by part of a name, in any case.** `search.test.ts` and `search.spec.ts`. The database plays no part (decision 13).
5. **The theme is remembered, and System follows the device.** `theme.test.ts` and `theme.spec.ts`.
6. **The built app runs on this computer the way Render runs it, signed in against Supabase.** By hand, below. `test_app.py` checks the built app's serving.

### Checks by hand

- **End of phase 1:**
  - with the person's `.env`, `npm run dev`: the sign-in screen, a real Supabase account, the sample data on Supabase, and a new record showing their name;
  - `npm start` at `http://localhost:8000`, the same way;
  - through Supabase's MCP server, read-only: the five tables, row-level security on each, and the sample data;
  - the signing keys address lists a key.
- **End of phase 3:** the remaining checks by hand in 4.8:
  - "How to run" on a computer that has never run Accountable;
  - adding a teammate and their name;
  - two people in two browsers;
  - the brand and the mockup at 1280 and 1920;
  - every section in each theme, with the console open;
  - the network off;
  - Ctrl+C and a restart.
  
  ui-check's report in both modes.
- **At Deploy:** the Blueprint on Render with the three settings, signing in at the `onrender.com` address, and the first visit after the service has slept.

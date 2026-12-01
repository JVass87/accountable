# Spec: Running Accountable

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

How the backend, the frontend, the database and the settings fit together is in 4.1, in `docs/specs/architecture.md`. Signing in is in `docs/specs/sign-in.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**8. Setup steps.** `README.md` belongs to the course, so the written steps are in `docs/STATUS.md`, under "How to run": installing Node.js and uv on Mac, Linux and Windows, setting up Supabase and writing `.env`, adding a teammate with their name, running Accountable on this computer, and deploying it to Render. Accountable needs an internet connection to reach Supabase, and the first run of `npm run dev` also downloads the packages and Python 3.12.

**11. Made-up teammates in the sample data.** Every record shows who added it, so the sample data needs people too. Three made-up teammates, Maya Ito, Jordan Hayes and Leo Martins, added and changed the sample records. They aren't Supabase accounts, so nobody can sign in as them on the web. In test mode they're the people the tests sign in as (decision 12).

**14. One time zone for the team.** Render's clock runs on UTC, and a teammate's computer may be set to another zone, so "today" and "now" belong to the team: `ACCOUNTABLE_TIME_ZONE`, which is Europe/Paris unless it's set to another. The backend works out today and now in it. The frontend shows every date and time in it and works out today in it too. So everyone sees the same day and the same figures. Times are still stored in UTC.

## 2. The users and how they start it

- A small sales team at a B2B software business, a handful of people, each using Accountable every day on their own laptop or desktop, with a screen at least 1280 pixels wide and the latest Chrome or Edge. They aren't technical. They open Accountable at its address on the web and sign in (3.14).
- One of them looks after Accountable. Following the written steps once (decision 8), they set up Supabase and Render, add each teammate in Supabase, and can run Accountable on their own computer.
- Two other systems are involved, both on their free plans: Supabase, for sign-in and the database, and Render, which serves the app on the web (4.10).
- It works the same on Mac, Linux and Windows. The only things installed beforehand are Node.js (version 24 or later) and uv, once, following the written steps for each operating system in `docs/STATUS.md`.
- The Supabase settings are in `.env` in the `accountable` folder, which git ignores: `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (4.1). The person who looks after Accountable writes it themselves. `.env.example` lists the three names, with no values.
- From the `accountable` folder they run `npm run dev`. The command:
  1. checks that Node.js 24 or later and uv are installed, and if not, says in plain words what to install;
  2. checks that `.env` has the three settings, and if not, stops with "Accountable needs its Supabase settings in .env: DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Missing: SUPABASE_URL. "How to run" in docs/STATUS.md says where to find them.", naming each one that's missing;
  3. installs or updates the npm packages if they're missing or out of date (uv installs Python 3.12 and the Python packages by itself when the backend starts);
  4. starts the backend and the frontend together, and stops both on Ctrl+C;
  5. brings the database on Supabase up to date (4.2), and loads the sample data if that created its tables;
  6. prints `Accountable is running at http://localhost:5173` and opens that address in the default browser, at the sign-in screen.
- `npm run dev` works on the team's own data on Supabase, the same data the team sees on the web. The local file `data/accountable.db` is no longer used.
- The app always runs at `http://localhost:5173`. If the port is taken, the command stops with "Port 5173 is already in use. Is Accountable already running in another window?", instead of quietly picking another port.
- `npm start` runs Accountable on this computer the way Render runs it (4.10), with the same checks as `npm run dev`. It builds the frontend, brings the database up to date, then starts one server that serves the app and the API, against Supabase, and prints `Accountable is running at http://localhost:8000`. It doesn't open a browser.
- `npm run seed` resets the test data to the sample data, in test mode only (decision 12), so it can never replace the team's data on Supabase. It says "This replaces the test data in data/e2e.db with the sample data. Type yes to continue:", naming the file, and goes ahead only if the answer is exactly `yes`. Anything else prints "Cancelled. Nothing was changed." `npm run seed -- --yes` skips the question; the tests run it that way. Outside test mode it changes nothing, prints "npm run seed resets only the test data, with ACCOUNTABLE_TESTING=1. It never replaces your team's data on Supabase." and fails. It works whether or not the app is running. A refresh then shows the sample data. Sessions and the theme are left alone.

## 3.11 Sample data

The backend loads the sample data when it has just created the database's tables, and in test mode `npm run seed` loads it again. On Supabase, that's the first time the app starts. It's fixed, not random, so every load gives the same records, and every screen looks alive the first time the app starts. Every date is set relative to the day it's loaded, so it looks current whenever it's loaded, and the rules below hold whatever day that is.

The business sells B2B software: subscriptions, licences, implementation, training and support.

- **17 organizations** that buy it, across 13 industries, such as healthcare, financial services, manufacturing, logistics, retail, education, professional services and hospitality. Every name is made up. Three have contacts but no deals yet.
- **48 contacts**, two to four per organization: 22 leads, 12 qualified and 14 customers. Every main contact of a Won deal is a customer.
- **48 deals**, from $8,000 to $210,000:
  - 24 open, six at each open stage, with four of them late and the rest closing over the next three months or so;
  - 16 Won across the past 12 months, rising over the year, with three in the last 30 days and at least one this month;
  - 8 Lost across the past 12 months, with two in the last 30 days, two lost from each open stage.
- **198 activities:** 81 notes, calls and emails over the past 90 days, and 117 stage-change entries that match each deal's history, so the funnel and timelines agree. Follow-ups: four overdue, two due today, eight coming up over the next three weeks and six done.
- Four probabilities are set by hand, so the table shows that they can differ from the stage's usual one.
- **Three made-up teammates** (decision 11), Maya Ito, Jordan Hayes and Leo Martins, with addresses at `example.com`. Each of them added some of every kind of record. Some records were last changed by someone other than the person who added them, so record pages show both. A deal's stage-change entries were all added by the person who added the deal, so its history reads as one person's work.

Loaded on the 27th of a month, the sample data gives the dashboard and pipeline the figures of the chosen mockup (4.7), except expected revenue, which the hand-set probabilities change.

## 3.12 Other requirements

- **Everything is kept.** Every change is saved in the database on Supabase as it's made. It survives a refresh, closing the browser, signing out and restarting the app or the server. The exceptions are the theme and the session, which are kept in the browser (decision 10, 3.14).
- **Internet.** Accountable needs an internet connection, for Supabase. Nothing else is fetched from the internet while it runs, including the fonts, which are bundled with the app. The tests need no internet (4.8).
- **Speed.** With the sample data, each page shows its data within half a second of opening, once the app is awake. On Render's free plan the app sleeps after 15 minutes without visits, and the first visit after that takes about a minute (4.10).
- **Errors.** Form errors show beside the field, in plain words ("Choose an organization."). If the backend can't be reached, a banner says "Accountable can't reach its server. Check your internet connection." From `npm run dev`, it says "Accountable can't reach its server. Check that `npm run dev` is still running." instead. While it shows, the app checks the server every few seconds and fetches everything again once it answers. If the backend can't reach the database, the request fails with "Accountable can't reach its database. Try again in a moment." Nothing fails silently, and the browser's console stays free of errors.
- **Keyboard and screen readers.** Every control can be reached and used with the keyboard, shows a visible focus ring, and has an accessible name. The end-to-end tests find controls by their names, as a person would.
- **Screens.** Designed for 1280 to 1920 pixels wide. A 1280-pixel window doesn't scroll sideways, even when a scrollbar down its side takes some of the width. Below 1280 the page may scroll sideways. There's no phone layout.
- **Browsers.** The latest Chrome and Edge.
- **Who can reach it.** On Render, anyone can open the sign-in screen at the app's `onrender.com` address, over HTTPS, and only people who have signed in can see or change anything (3.14). `npm run dev` and `npm start` listen only on this computer (`127.0.0.1`), so nobody else on the same network can open them.

## 4.10 Deploying to Render

- Accountable runs on Render's free plan as one web service, described in `render.yaml` at the repo root. It answers at `https://<service name>.onrender.com`.
- **Build.** Render installs the Python packages with uv (`uv sync --locked --no-dev`) and the npm packages, then builds the frontend into `frontend/dist` (`npm run build`).
- **Start.** `uv run --no-dev accountable-serve --built` brings the database up to date with any migrations not yet run (4.2), loads the sample data if that created the tables, then serves the built frontend and the API from FastAPI, on Render's `PORT` and every network interface. Any address outside `/api` gets the app's page, so a link to `/deals/12` opens the deal after sign-in. `npm start` does the same on this computer, on port 8000 and `127.0.0.1` only. The backend refuses to start in test mode when `PORT` is set, so test mode, whose sign-in takes a password written in the repo, can never answer on the web (decision 12).
- **Settings.** `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are entered in Render when the Blueprint is set up (`sync: false`), and never written in `render.yaml`. The file sets `ACCOUNTABLE_TIME_ZONE` to `Europe/Paris` (decision 14), and `PYTHON_VERSION` to a 3.12 release, because Render's default Python is newer than the one `pyproject.toml` allows. It never sets `ACCOUNTABLE_TESTING` (decision 12).
- **Region.** Frankfurt, the Render region nearest the Supabase project, because every query crosses between the two.
- **When it deploys.** Each push to `main`, once CI has passed on it. `render.yaml` names no branch, so the service deploys the one chosen when the Blueprint is set up.
- **Health check.** Render checks `/api/health`.
- **The database connection** goes through Supabase's session pooler on port 5432, because the direct connection is IPv6 only on the free plan and Render can't reach it. The connection pool stays small, within the free plan's limit, and each connection is checked before it's used, since the pooler closes idle ones.
- **The free plan** puts the service to sleep after 15 minutes without visits, and it takes about a minute to wake.

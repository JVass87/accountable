# Spec: Running Accountable

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**8. Setup steps.** `README.md` belongs to the course, so the written steps for installing Node.js and uv on Mac, Linux and Windows are in `docs/STATUS.md`, under "How to run". The first run of `npm run dev` needs an internet connection to download the packages and Python 3.12. After that, it works offline.

## 2. The user and how they start it

- One salesperson at a small B2B software business, using Accountable every day on their own laptop or desktop, with a screen at least 1280 pixels wide and the latest Chrome or Edge. They aren't technical: they can follow written steps to install something once, and after that they only run the one command. The rest of the sales team joins later (5).
- No other systems are involved.
- It works the same on Mac, Linux and Windows. The only things installed beforehand are Node.js (version 24 or later) and uv, once, following the written steps for each operating system in `docs/STATUS.md`.
- From the `accountable` folder they run `npm run dev`. The command:
  1. checks that Node.js 24 or later and uv are installed, and if not, says in plain words what to install;
  2. installs or updates the npm packages if they're missing or out of date (uv installs Python 3.12 and the Python packages by itself when the backend starts);
  3. starts the backend and the frontend together, and stops both on Ctrl+C;
  4. creates the database with the sample data if it doesn't exist yet;
  5. prints `Accountable is running at http://localhost:5173` and opens that address in the default browser.
- The app always runs at `http://localhost:5173`. If the port is taken, the command stops with "Port 5173 is already in use. Is Accountable already running in another window?", instead of quietly picking another port.
- `npm run seed` resets the data. It prints "This replaces every change you've made with the sample data. Type yes to continue:" and goes ahead only if the answer is exactly `yes`. Anything else prints "Cancelled. Nothing was changed." The tests run it as `npm run seed -- --yes`, which skips the question. It works whether or not the app is running. A refresh then shows the sample data.

## 3.11 Sample data

The backend loads the sample data when the database is new, and `npm run seed` loads it again. It's fixed, not random, so every load gives the same records, and every screen looks alive the first time the app starts. Every date is set relative to the day it's loaded, so it looks current whenever it's loaded, and the rules below hold whatever day that is.

The business sells B2B software: subscriptions, licences, implementation, training and support.

- **17 organizations** that buy it, across 13 industries, such as healthcare, financial services, manufacturing, logistics, retail, education, professional services and hospitality. Every name is made up. Three have contacts but no deals yet.
- **48 contacts**, two to four per organization: 22 leads, 12 qualified and 14 customers. Every main contact of a Won deal is a customer.
- **48 deals**, from $8,000 to $210,000:
  - 24 open, six at each open stage, with four of them late and the rest closing over the next three months or so;
  - 16 Won across the past 12 months, rising over the year, with three in the last 30 days and at least one this month;
  - 8 Lost across the past 12 months, with two in the last 30 days, two lost from each open stage.
- **198 activities:** 81 notes, calls and emails over the past 90 days, and 117 stage-change entries that match each deal's history, so the funnel and timelines agree. Follow-ups: four overdue, two due today, eight coming up over the next three weeks and six done.
- Four probabilities are set by hand, so the table shows that they can differ from the stage's usual one.

Loaded on the 27th of a month, the sample data gives the dashboard and pipeline the figures of the chosen mockup (4.7), except expected revenue, which the hand-set probabilities change.

## 3.12 Other requirements

- **Everything is kept.** Every change is saved in the database as it's made. It survives a refresh, closing the browser and restarting the app. The one exception is the choice of light or dark mode, which is kept in the browser (decision 10).
- **Offline.** Nothing is fetched from the internet while it runs, including the fonts, which are bundled with the app.
- **Speed.** With the sample data, each page shows its data within half a second of opening.
- **Errors.** Form errors show beside the field, in plain words ("Choose an organization."). If the backend can't be reached, a banner says "Accountable can't reach its server. Check that `npm run dev` is still running." While it shows, the app checks the server every few seconds and fetches everything again once it answers. Nothing fails silently, and the browser's console stays free of errors.
- **Keyboard and screen readers.** Every control can be reached and used with the keyboard, shows a visible focus ring, and has an accessible name. The end-to-end tests find controls by their names, as a person would.
- **Screens.** Designed for 1280 to 1920 pixels wide. A 1280-pixel window doesn't scroll sideways, even when a scrollbar down its side takes some of the width. Below 1280 the page may scroll sideways. There's no phone layout.
- **Browsers.** The latest Chrome and Edge.
- **Only on this computer.** There's no sign-in, so the backend and the frontend listen only on this computer (`127.0.0.1`). Nobody else on the same network can open the app or reach its data.

# Spec: Accountable

This spec describes the whole of Accountable as it stands today: the problem it solves, what it does, and how it's designed and built. It's the first thing to read before changing anything. It follows the stack in `docs/TECH_STACK.md` and the brand skill.

The spec is kept up to date. Each change updates it in the change's own branch, so it describes the product as it will be once the change is merged. Why each change was made and how it was built are recorded in its folder in `docs/changes/`.

## The problem

A small business that sells B2B software keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies they deal with, who their contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one person, running on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

## Decisions

These choices shape the rest of the spec, and the sections below follow them.

1. **Stage colors.** The brand has five colors in order for things side by side, but the pipeline has six stages and Raspberry is the alert color. So: New Sea Mist, Qualified Cerulean, Proposal Marigold, Negotiation Coral, Won Sea Green, Lost Midnight (Sea Mist in dark mode, decision 9). Raspberry is kept for alerts: late deals, overdue follow-ups and delete. This changes the brand's order so that green always means won.
2. **Contrast.** White on Cerulean (about 4.0:1) and white on Raspberry (about 3.6:1) are below the usual 4.5:1 for small text. The brand colors are used exactly as given for chart marks, dots and tinted backgrounds. Buttons with white text and small colored text use deeper shades: Cerulean `#0C6F90` and Raspberry `#C8264F`. Pills are a light tint of their color with Midnight text. Dark mode keeps the same rules with its own shades (decision 9).
3. **Moving a contact to another organization** is blocked while they are the main contact on a deal, the same way deleting is. The dialog lists the deals, so each one can be given another main contact first.
4. **Changing a deal's main contact** moves the deal's history to the new contact's timeline, because a contact's timeline includes the deals where they're the main contact now. Activities logged on the old contact directly stay with them.
5. **Stage-change entries can't be edited or deleted.** They're the record of what happened, and the sales funnel uses them to know how far a lost deal got. They're deleted with their deal and counted among its activities in the delete dialog.
6. **No Log activity button on an organization's page.** Activities are logged on a contact or a deal, which is one click away on the same page.
7. **Small rules:**
   - Organization names are unique, ignoring capital letters.
   - Won and Lost deals always have 100% and 0%. Probability can only be set by hand on the four open stages.
   - A Won or Lost deal's close date can't be in the future.
   - In the deal form, choosing a stage fills in its probability, and choosing Won or Lost fills in today's date. Both can be changed before saving.
   - Changing a deal's organization in the form clears its main contact.
8. **Setup steps.** `README.md` belongs to the course, so the written steps for installing Node.js and uv on Mac, Linux and Windows are in `docs/STATUS.md`, under "How to run". The first run of `npm run dev` needs an internet connection to download the packages and Python 3.12. After that, it works offline.
9. **Dark mode colors.** The brand gives dark mode a `#04232E` page, black panels and cards, and Sea Mist as the ink. The rest follows from that:
   - Some things are Midnight in light mode because Midnight is the ink: the Lost stage, the revenue line and its markers, and the Lost bars. In dark mode they're Sea Mist, because Midnight would disappear on black. Every other stage and chart color stays the same. New (`#9DB4BB`) and Lost are then two greys, and each one always sits beside its name.
   - The band stays Midnight in both modes, so the frame of every page, with its figures and the dark mode button, looks the same either way.
   - A shadow doesn't show on black, so anything that floats over the page sits on Midnight in dark mode instead: dialogs, chart tooltips, the messages after an action and the card being dragged.
   - The brand says to lighten Sea Green and Marigold for text on dark backgrounds, so in dark mode all small colored text uses lighter shades. Pills are a dark tint of their color with Sea Mist text. Fills behind white text (Cerulean, Raspberry) keep their deeper shades in both modes.
10. **Dark mode is remembered in the browser, not the database.** It's a setting for the screen, not business data, and the page has to open in the right mode before anything is fetched. So `npm run seed` and the test reset leave it alone, and a different browser starts in light mode. Light mode is always the default, whatever the device's own setting is (5).

## 1. Scope

Accountable has five sections:

- **Dashboard**, the landing page: how sales are going at a glance, with headline figures, charts, follow-ups and recent activity (3.10).
- **Organizations**: the companies we do business with, each with its contacts, deals and timeline.
- **Contacts**: the people we deal with, including leads and customers, filtered by status, each with their organization, deals and timeline.
- **Deals**: the potential sales, with each one's stage, value and close date, and its timeline.
- **Pipeline**: the deals as cards on a board, one column per stage, moved by dragging (3.9).

It keeps four kinds of record (3.1), deletes with clear rules (3.6), rolls activity up into timelines (3.4), tracks follow-ups (3.5), comes with sample data (3.11), has a dark mode that can be switched on from every page (3.13), and has one command to run it and one to reset it (2).

Not in Accountable yet: sign-in, user accounts or several users; a layout for phones; following the device's own dark mode setting; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data. Section 5 says what's planned for later.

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

## 3. Requirements

### 3.1 Records

Required fields are marked with *. Every record also has a created and an updated time, kept by the backend.

**Organization**

| Field | Rules |
|---|---|
| Name * | Unique, ignoring capital letters. Up to 200 characters. |
| Website | Optional. `https://` is added if no scheme is typed. Shown as a link that opens in a new tab. |
| Industry | Optional free text. The field suggests the industries already in use. |
| Notes | Optional, several lines. |

**Contact**

| Field | Rules |
|---|---|
| Name * | One field for the full name. Up to 200 characters. |
| Organization * | One of the existing organizations. |
| Email | Optional. Must look like an email address. Shown as a `mailto:` link. |
| Phone | Optional free text. |
| Job title | Optional. |
| Status * | Lead, Qualified or Customer. New contacts start as Lead. A lead is a contact with the Lead status, so there's no separate list of leads. |

A contact can't move to another organization while they are the main contact on a deal (decision 3).

**Deal**

| Field | Rules |
|---|---|
| Name * | Up to 200 characters, for example "Platform subscription, 3 years". |
| Organization * | One of the existing organizations. |
| Main contact * | One of that organization's contacts. The picker only offers them. If the organization has no contacts, the form says "Add a contact to this organization first." |
| Stage * | New, Qualified, Proposal, Negotiation, Won or Lost. Starts at New, or at the column's stage when added from the pipeline. |
| Value * | Whole US dollars, from $0 to $100,000,000. |
| Probability * | A whole percentage from 0 to 100. Takes the stage's usual probability. Can be changed by hand on open stages only. |
| Close date * | The expected close date while the deal is open, and the actual one once it's Won or Lost. Starts 30 days from today, or today for a deal added as Won or Lost. |

**Activity**

| Field | Rules |
|---|---|
| Type * | Note, Call or Email. An email activity is a record of an email; Accountable doesn't send email. |
| Relates to * | Exactly one contact or one deal: the record it was logged on. It can't be changed afterwards. |
| Description * | Free text, several lines. |
| When * | Date and time. Starts at now. Can be in the past or the future. |
| Follow-up date | Optional. |
| Done | Only shown when there is a follow-up date. Starts unticked. |

There's also a fifth kind of activity, the stage-change entry, which only the app creates (3.3).

### 3.2 Stages

| Stage | Usual probability | Open or closed | Color |
|---|---|---|---|
| New | 5% | Open | Sea Mist |
| Qualified | 20% | Open | Cerulean |
| Proposal | 50% | Open | Marigold |
| Negotiation | 80% | Open | Coral |
| Won | 100% | Closed | Sea Green |
| Lost | 0% | Closed | Midnight |

The colors follow decision 1. In dark mode Lost is Sea Mist (decision 9).

- **Expected revenue** of a deal is its value times its probability. Totals add up the unrounded figures and are shown rounded to the dollar.
- **Open pipeline** is the deals at New, Qualified, Proposal or Negotiation.
- **A late deal** is an open deal whose close date is before today. On its close date it isn't late yet.
- **Today** is the date on the computer Accountable runs on.

### 3.3 When a deal changes stage

The same rules apply however the stage changes: by dragging a card, with the stage selector on the deal's page, or in the deal form.

1. **Probability.** The deal takes the new stage's usual probability. If the deal form sends a probability in the same save, that one is used instead, except on Won (always 100%) and Lost (always 0%). A probability set by hand is kept until the stage changes.
2. **Close date.** Moving to Won or Lost sets the close date to today, unless the deal form sends another date in the same save. Moving from Won to Lost, or Lost to Won, sets it to today again. Reopening a deal (moving it from Won or Lost to an open stage) leaves the close date as it is. A Won or Lost deal can still be edited.
3. **Customer.** Moving to Won makes the main contact a Customer if they aren't one already. Nothing ever moves a contact's status back by itself; otherwise status is set by hand. The app says so: "Marked as won. Dana Whitfield is now a customer."
4. **Timeline entry.** A stage-change entry is added to the deal: "Moved from Proposal to Negotiation", dated now. It shows in the deal's timeline, in the timelines that include it (3.4) and in the dashboard's recent activity.
5. **Place on the board.** A card dragged to a column stays where it was dropped. A deal whose stage changes in the deal form goes to the top of its new column.

All of a change's effects are saved together, or not at all.

### 3.4 Timelines

- **A deal's timeline:** its activities and its stage-change entries.
- **A contact's timeline:** the activities logged on them, and everything in the timelines of the deals where they are the main contact now (decision 4).
- **An organization's timeline:** everything in the timelines of its contacts and its deals, each entry shown once.

Every timeline is newest first, by its When date and time, grouped under day headings ("Today", "Yesterday", "Nov 20, 2026"). Each entry shows its type, its description, its date and time, and its follow-up if it has one: "Due Dec 2", "3 days overdue" or "Done". On a contact's or an organization's timeline, each entry also says what it's on: "on Platform subscription, 3 years" or "with Dana Whitfield", as a link.

Each activity has Edit and Delete, wherever it shows. Stage-change entries have neither (decision 5).

### 3.5 Follow-ups

- An activity with a follow-up date that isn't done is a follow-up.
- Every follow-up shows on the dashboard until it's marked done, however far ahead its date is. It's **overdue** if its date is before today, **due today** on its date and **coming up** after that.
- A follow-up can be marked done from the dashboard or from any timeline, and unmarked from a timeline. Once done, it leaves the dashboard.
- The Dashboard item in the navigation shows how many follow-ups are overdue, when there are any.

### 3.6 Deleting

Every delete asks first, in a dialog that says what else will be deleted, with how many of each. The counts come from the backend when the dialog opens. Everything is deleted together, or nothing is.

| Deleting | Also deletes | Blocked when |
|---|---|---|
| An organization | Its contacts, its deals, and all their activities | Never |
| A contact | Their activities | They're the main contact on any deal |
| A deal | Its activities, including stage-change entries | Never |
| An activity | Nothing | It's a stage-change entry (there's no Delete for those) |

The dialogs say, for example:

- "Delete Larkspur Learning? This also deletes 4 contacts, 3 deals and 27 activities. This can't be undone." with Cancel and Delete.
- "Dana Whitfield is the main contact on 2 deals, so can't be deleted yet. Give each deal another main contact first:" followed by the deals, each a link to its page, and a Close button. The dialog uses the contact's name, never a pronoun.

After a record is deleted from its own page, the app goes to that section's table.

### 3.7 Tables

The Organizations, Contacts and Deals pages each have a table that works the same way:

- **Search box** above the table. Matches any part of any text column, ignoring capital letters, as you type.
- **Sorting.** Clicking a column heading sorts by it; clicking again reverses it. An arrow shows the column and direction. Stage sorts in pipeline order and status in the order Lead, Qualified, Customer.
- **Add button** at the top right: "Add organization", "Add contact", "Add deal". It opens the record's form in a dialog.
- **Edit and Delete** buttons on every row, as icons with accessible names ("Edit Larkspur Learning").
- **Clicking a row** opens the record's page.
- **Pages of 50 rows**, with Previous and Next, when there are more than 50.
- The search, sort, page and filter are kept in the address, so a refresh or the Back button returns to the same view.
- When there's nothing to show, the table says so: "No contacts yet. Add the first one." or "No contacts match "acme"."

| Table | Columns | Starts sorted by |
|---|---|---|
| Organizations | Name, Industry, Website, Contacts, Open deals, Open pipeline | Name |
| Contacts | Name, Job title, Organization, Email, Phone, Status | Name |
| Deals | Name, Organization, Main contact, Stage, Value, Probability, Expected revenue, Close date | Stage, then close date |

- **Contacts** has a status filter above the table: All, Leads, Qualified, Customers, each with its count.
- **Deals** shows a "Late" pill beside the close date of a late deal, and the date in Raspberry text (`alert-text`: deep in light mode, light in dark mode).

### 3.8 Record pages

Each record has its own page. Each page has Edit and Delete at the top, and shows the records it's linked to as compact lists, without search or sorting.

- **Organization:** name, industry, website and notes; figures for open pipeline, expected revenue and revenue won; its contacts with an "Add contact" button; its deals with an "Add deal" button; and its timeline. Adding from here fills in the organization.
- **Contact:** name, status, job title, organization (a link), email and phone; the deals where they're the main contact, with an "Add deal" button that fills in the organization and contact; a "Log activity" button; and their timeline.
- **Deal:** name, stage, value, probability, expected revenue and close date, with the Late pill if it's late; its organization and main contact as links; a stage selector showing the six stages in order, which changes the stage when clicked; a "Log activity" button; and its timeline.

Opening a record that no longer exists shows "This deal doesn't exist any more." with a link back to its table.

### 3.9 Pipeline

- One column per stage, in pipeline order. Each open column shows all of its deals. Won and Lost show only the deals whose close date is in the last 30 days, today included, and their figures cover only those deals. Older ones are still in the Deals table.
- Each column's heading shows the stage, its number of cards, their total value and their expected revenue.
- Above the board: the open pipeline's total value, expected revenue, number of deals and number of late deals, and a bar that splits the open pipeline's value by stage, with each stage's name and share. Won and Lost cards don't count towards these.
- **Cards** show the deal's name, its organization, its value, its probability, its close date and its main contact's initials. A late deal's card shows a "Late" pill and its close date in Raspberry text (`alert-text`). Clicking a card opens the deal's page.
- **Dragging.** A card can be dropped anywhere in any column, including higher or lower in its own column. A line shows where it will land. The target is whatever is under the pointer: in the gap between two columns the card keeps its last target, and off the board it has none. The page doesn't scroll while a card is dragged. Dropping it:
  - changes the stage, with everything in 3.3, if the column is different;
  - keeps its place in the column after a refresh;
  - updates the column and board figures at once, before the backend has answered.
  If the backend refuses the move or can't be reached, the card goes back where it was and a message says why.
- Cards can also be moved with the keyboard: Space to pick up, the arrow keys to move, Space to drop and Escape to cancel. Left and right move a picked-up card to the next column, at the same height. Each pick-up, move and drop is announced to screen readers.
- **Adding.** Each column has an "Add deal" button that opens the deal form with that stage chosen. The new card goes to the top of the column.
- All six columns fit side by side on a 1280-pixel screen, each at least 176 pixels wide, without scrolling sideways. The board is sized to fit the window, and a column with more cards than fit scrolls by itself, fading at its foot while there's more below. At 1280 by 800 about four and a half cards show per column.

### 3.10 Dashboard

The dashboard is the landing page. All money is in US dollars, and months are calendar months.

**Four headline figures**

| Figure | Definition | Second line |
|---|---|---|
| Revenue won this month | Total value of deals Won with a close date this month | Last month's figure |
| Open pipeline | Total value of open deals | How many open deals, and how many of them are late |
| Expected revenue | Total expected revenue of open deals | Share of the open pipeline, as a percentage |
| Win rate | Deals Won divided by deals Won or Lost, among those with a close date in the last 90 days | "8 won of 11 closed" |

**Charts**

- **Line chart, "Revenue won":** total value of deals Won, by month of close date, for the last 12 months including this one. Months with nothing show $0.
- **Bar chart, "Deals won and lost":** the number of deals Won and the number Lost, by month of close date, stacked in one bar per month with Won at the bottom, for the same 12 months.
- **Sales funnel:** how much value reached each stage, in five steps from New to Won. A deal counts at a step if it has reached that stage or a later one. A Won deal has reached every stage. An open or Lost deal has reached the furthest open stage it has ever been at, taken from its current stage and its stage-change entries. Each step shows its total value, its number of deals and the share of the previous step's value that reached it.

**Lists**

- **Follow-ups:** every follow-up (3.5), in three groups, Overdue, Today and Coming up, each sorted by date. Each shows its description, its date, what it's on (a link) and a box to mark it done.
- **Recent activity:** the 10 newest entries across all records, logged activities and stage changes alike, whose When is now or earlier. Each shows its type, its description, what it's on (a link) and how long ago it was.

The dashboard's figures come from the backend, so the unit tests can check them against known data. After any change, such as a deal marked won or a new follow-up, the next visit to the dashboard shows the new figures.

### 3.11 Sample data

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

### 3.12 Other requirements

- **Everything is kept.** Every change is saved in the database as it's made. It survives a refresh, closing the browser and restarting the app. The one exception is the choice of light or dark mode, which is kept in the browser (decision 10).
- **Offline.** Nothing is fetched from the internet while it runs, including the fonts, which are bundled with the app.
- **Speed.** With the sample data, each page shows its data within half a second of opening.
- **Errors.** Form errors show beside the field, in plain words ("Choose an organization."). If the backend can't be reached, a banner says "Accountable can't reach its server. Check that `npm run dev` is still running." While it shows, the app checks the server every few seconds and fetches everything again once it answers. Nothing fails silently, and the browser's console stays free of errors.
- **Keyboard and screen readers.** Every control can be reached and used with the keyboard, shows a visible focus ring, and has an accessible name. The end-to-end tests find controls by their names, as a person would.
- **Screens.** Designed for 1280 to 1920 pixels wide. A 1280-pixel window doesn't scroll sideways, even when a scrollbar down its side takes some of the width. Below 1280 the page may scroll sideways. There's no phone layout.
- **Browsers.** The latest Chrome and Edge.
- **Only on this computer.** There's no sign-in, so the backend and the frontend listen only on this computer (`127.0.0.1`). Nobody else on the same network can open the app or reach its data.

### 3.13 Dark mode

- Light mode is the default. A "Dark mode" button in the band, on every page, switches the whole app to dark mode and back. The change happens at once, without a reload, and covers the band, panels, tables, forms, charts, dialogs, the messages after an action and the connection banner.
- The choice is remembered in this browser (decision 10). It survives a refresh, closing the browser and restarting the app. `npm run seed` and the test reset leave it alone. A different browser, or one whose site data has been cleared, starts in light mode.
- The app opens in the remembered mode, with no flash of light mode first.
- The device's own dark mode setting changes nothing (5).
- If the browser won't let the app keep the choice, the button still works until the page is closed, the next visit starts in light mode, and the console stays free of errors.

## 4. Design

### 4.1 How it fits together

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

### 4.2 Data model

Four tables, in SQLAlchemy Core with no raw SQL, using types that work in both SQLite and PostgreSQL. Every table has `id` (integer primary key), `created_at` and `updated_at` (UTC timestamps).

**organizations:** `name` text, not null, unique ignoring case; `website`, `industry`, `notes` text, nullable.

**contacts:** `organization_id` foreign key, not null; `name` text, not null; `email`, `phone`, `job_title` text, nullable; `status` text, not null, one of `lead`, `qualified`, `customer`.

**deals:** `name` text, not null; `organization_id` foreign key, not null; `contact_id` foreign key, not null; `stage` text, not null, one of `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost`; `value_usd` integer, not null, 0 or more; `probability` integer, not null, 0 to 100; `close_date` date, not null; `board_position` integer, not null, the order within its stage starting at 0 at the top.

**activities:** `kind` text, not null, one of `note`, `call`, `email`, `stage_change`; `contact_id` and `deal_id` foreign keys, nullable, with exactly one of them set; `description` text, not null; `occurred_at` UTC timestamp, not null; `follow_up_date` date, nullable; `follow_up_done` boolean, not null, false by default; `from_stage` and `to_stage` text, set only on stage-change entries.

Indexes on every foreign key, on `deals.stage` and `deals.close_date`, and on `activities.follow_up_date`.

Rules the database can't hold alone, such as "the main contact works at the deal's organization", are checked by the backend in the same transaction as the change. Deletes are done by the backend in a set order inside one transaction (activities, then deals, then contacts, then the organization), with foreign keys switched on as a safety net. SQLite waits up to 5 seconds for a lock, so `npm run seed` and the running app don't fail when they meet.

### 4.3 API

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

### 4.4 Frontend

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

### 4.5 Backend

Python 3.12 with uv, FastAPI and SQLAlchemy Core in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root. Pydantic checks every request. Each request runs in one transaction. The rules live in plain functions, separate from the API routes, so pytest can test them directly with a fixed "today". The stage-change rules of 3.3 are in one function, used by every way a stage can change. "Today" and "now" come from one place, `clock.py`. The sample data is a Python module, and `npm run seed` runs it as a command with an optional `--yes`.

### 4.6 Look and feel

The brand skill decides everything here, and takes priority over general design guidance. Light mode is the default. Dark mode (3.13) has the same fonts, sizes and layout, with its own colors (decision 9).

**Fonts**

- Instrument Sans for headings, labels and body text.
- JetBrains Mono for money, percentages, counts, and dates in tables and on cards.
- Instrument Serif, sparingly, as the accent: the short line beside each page's title in the band, such as today's date on the dashboard.

| Use | Size and weight |
|---|---|
| Page title | 28 px, 600 |
| Panel title | 16 px, 600 |
| Body and table text | 14 px, 400 |
| Labels and secondary text | 12 px, 500 |
| Headline figures | JetBrains Mono, 32 px, 500 |

**Colors**

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `#F0F4F5` | `#04232E` | Page background |
| `panel` | `#FFFFFF` | `#000000` | Panels, cards, tables and fields |
| `raised` | `#FFFFFF` | `#073B4C` Midnight | What floats over the page: dialogs, chart tooltips, the messages after an action and the card being dragged (decision 9) |
| `scrim` | Midnight at 45% | Black at 60% | The veil over the page behind a dialog |
| `band` | `#073B4C` Midnight | `#073B4C` Midnight | The band across the top of every page |
| `ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Text and icons; the Lost stage, the revenue line and the Lost bars (decision 9) |
| `ink-muted` | `#456C79` | `#93ABB3` | Secondary text (at least 5:1 on the panels and on the page) |
| `ink-on-dark` | `#CDD8DB` Sea Mist | `#CDD8DB` Sea Mist | Text on the band |
| `ink-on-bright` | `#073B4C` Midnight | `#073B4C` Midnight | Text on Sea Green, Marigold and Coral, such as the main button and the logo mark |
| `primary` | `#06D6A0` Sea Green | the same | Main buttons, with Midnight text; Won |
| `secondary` | `#FFC145` Marigold | the same | Proposal; chart series |
| `tertiary` | `#F78C6B` Coral | the same | Negotiation; chart series |
| `info` | `#118AB2` Cerulean | the same | Qualified; chart series |
| `alert` | `#EF476F` Raspberry | the same | Late deals, overdue follow-ups, delete |
| `focus` | `#118AB2` Cerulean | `#64B3CD` | The focus ring |
| `primary-text` | `#037A5A` | `#51E2BD` | Sea Green for text and links: darkened on light, lightened on dark |
| `secondary-text` | `#8F6200` | `#FFD47D` | Marigold for text |
| `tertiary-text` | `#B04A2A` | `#F9AF97` | Coral for text |
| `info-text` | `#0C6F90` | `#64B3CD` | Cerulean for small text (decision 2) |
| `alert-text` | `#C8264F` | `#F98CA6` | Raspberry for small alert text, such as a late close date (decision 2) |
| `info-strong` | `#0C6F90` | the same | Cerulean behind white text (decision 2) |
| `alert-strong` | `#C8264F` | the same | Raspberry behind white text: the Delete button, the overdue count and the connection banner (decision 2) |
| `alert-on-dark` | `#F98CA6` | the same | Raspberry lightened for alert text on the band, such as the late count |

Tints, hairlines, hover backgrounds, field outlines, the charts' grid and hover line (`chart-grid`, `chart-cursor`), the dot of a stage not yet reached (`dot-idle`) and the shadows' colors (`shadow-panel`, `shadow-lift`) are tokens too, with a light and a dark value each. `stage-lost` is the Lost stage's color and always equals `ink`. In light mode a tint is a pale wash of its color. In dark mode it's the color at about 22% over black.

**Contrast in dark mode.** The rules of decision 2 hold in dark mode too. Sea Mist ink is 14.4:1 on the black panels, 11.2:1 on the page and 8.3:1 on Midnight. `ink-muted` is 8.7:1, 6.8:1 and 5.0:1. Every `-text` color is at least 5:1 on all three, and Sea Mist on a dark tint is at least 9:1. The focus ring is at least 5:1 against everything it sits on. The fills behind white text keep their light-mode shades, at about 5.5:1.

**Stage and status colors.** Stages use the colors in 3.2. Contact statuses match the stages they lead to: Lead Sea Mist, Qualified Cerulean, Customer Sea Green. New and Lead use a deeper Sea Mist, `#9DB4BB`, in both modes, so they show on white. In light mode a pill is a light tint of its color with a solid dot and Midnight text, so it stays readable at 12 px. In dark mode it's a dark tint with a solid dot and Sea Mist text. Charts and the funnel use the solid colors, with Lost in Sea Mist in dark mode (decision 9). A stage color always sits beside the stage's name, because some of the brand colors are hard to tell apart (Marigold and Coral, and in dark mode New and Lost) or faint on white (Sea Green, Marigold and Coral).

**Surfaces.** White panels on the `#F0F4F5` page, with rounded corners (16 px for panels, 12 px for cards, 10 px for buttons and fields) and no outline. A very soft shadow may separate a panel from the page. There's no colored border on one edge of a panel or card, and no single line across the top of the page. Gradients are used at most once, if at all; the line chart's area uses a flat tint. A list that scrolls fades its own foot while there's more below, which is a mask on the list's edge, not a gradient fill. Table rows are divided by hairlines in a pale tint of Midnight.

In dark mode the page is `#04232E` and the panels and cards are black, with the same corners and no outline. The band stays Midnight. Dialogs, chart tooltips, the messages after an action and the card being dragged sit on Midnight (`raised`), because a shadow doesn't show on black. Table rows are divided by hairlines a little lighter than black. Behind a dialog the page is veiled in Midnight in light mode and in black in dark mode.

**Buttons.** Main action: Sea Green with Midnight text, in both modes. Other actions: the panel's color or transparent, with ink text. Delete: `alert-strong` with white text. Focus: a 2 px ring in `focus`, Cerulean in light mode and a lighter Cerulean in dark mode.

**Numbers and dates**

- Money always shows its currency: `$48,000` in tables, cards and headline figures, and `$480k` or `$1.2M` only on chart axes. Form fields say "Value (USD)".
- Percentages: `50%`.
- Dates: `Nov 27, 2026`. Times: `2:05 PM`. Follow-ups: "Due today", "Due in 3 days", "3 days overdue".

**Words.** Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Save", "Cancel", "Delete", "Mark done". Messages after an action are short: "Contact saved", "Deal deleted".

### 4.7 Screens

**Chosen mockup: mockup 3, "Midnight band", for both the dashboard and the pipeline.** It's in `docs/mockups/mockup-3.html`, with the screenshots `mockup-3-dashboard.png` and `mockup-3-pipeline.png`. The app follows it, except where this section says otherwise. Mockups 1 and 2 are kept for reference.

What it brings:

- The headline figures sit in the dark band, the first thing on the page, and the white panels lift over it. The page reads as a dashboard straight away.
- One band carries the navigation and the page's own figures on every page, so the app has a strong, consistent frame, and the content below it stays light.
- It's the densest of the three: the dashboard shows the follow-ups and recent activity beside the bar chart, without scrolling far.
- On the pipeline, the band shows how the open pipeline splits across the stages before you look at a single card, and the compact cards keep all six columns readable at 1280 pixels.

**Layout**

- A Midnight band runs across the top of every page, at full width with no outline. It holds:
  - the navigation: the Sea Green logo mark and the Accountable wordmark, then the five sections as tabs in the order Dashboard, Organizations, Contacts, Deals, Pipeline. The active tab is Sea Green text on a light Sea Green tint. The Dashboard tab shows the overdue count;
  - on the right, today's date in JetBrains Mono, the dark mode button and the "Add deal" button. The dark mode button is a square icon button named "Dark mode", shown as pressed while dark mode is on (`aria-pressed`). It shows a moon in light mode and a sun in dark mode;
  - the page's title in white, with an accent line in Instrument Serif beside it;
  - the page's own figures, in Sea Mist.
- The page's white panels (black in dark mode) start inside the band and overlap its bottom edge by about 70 pixels.
- Text in the band is Sea Mist. Good news is Sea Green, and alerts are `alert-on-dark`.
- The content is 24 pixels from the sides and at most 1440 pixels wide.
- Tables, record pages and forms keep the same band, with the page's title and its main button in it.

**Dashboard**

```
Midnight band
  [A] Accountable   Dashboard (4)  Organizations  Contacts  Deals  Pipeline   Fri, Nov 27, 2026  [+ Add deal]
  Dashboard   Friday, November 27, 2026   (Instrument Serif)
  Revenue won this month    | Open pipeline     | Expected revenue   | Win rate, last 90 days
  $134,000   (sparkline)    | $1,349,500        | $682,550           | 56%
  ▲ 39% on October's ...    | 24 open, 4 late   | 51% of pipeline    | 5 won of 9 closed
White panels, lifted over the band
  [ Revenue won: line chart, 7 of 12 columns ]  [ Sales funnel, 5 of 12 columns ]
  [ Deals won and lost ]  [ Follow-ups ]  [ Recent activity ]   (4 columns each)
```

- **Headline figures:** four in the band, divided by faint lines. Revenue won this month has a small Sea Green sparkline of the last 12 months beside it.
- **Revenue won:** a Midnight line (Sea Mist in dark mode) with a marker for each month. This month's marker is Sea Green and labelled with its value, on a light Sea Green column. The total for the 12 months is at the top right.
- **Sales funnel:** a tapered funnel in the stage colors, with each stage's name, value, number of deals and share of the value before it listed beside the shape.
- **Deals won and lost:** stacked bars, Won in Sea Green under Lost in Midnight (Sea Mist in dark mode), with a 2-pixel gap between them.
- **Follow-ups and Recent activity:** compact lists that scroll inside their panels and fade at the foot while there's more to scroll to. Follow-ups are grouped Overdue, Today and Coming up, each with a box to mark it done.
- Every chart has tooltips on hover.

**Pipeline**

```
Midnight band
  (navigation)
  Pipeline   Drag a card to change its stage   (Instrument Serif)
  Open pipeline $1,349,500   Expected revenue $682,550   Open deals 24   Late 4
  [ New 13% ][ Qualified 17% ][    Proposal 30%    ][    Negotiation 39%    ]
White column panels, lifted over the band
  [ New 6 ] [ Qualified 6 ] [ Proposal 6 ] [ Negotiation 6 ] [ Won 3 ] [ Lost 2 ]
  each: total, expected revenue, compact cards, + Add deal
```

- Each column is a white panel lifted over the band, headed by the stage's dot and name, the number of cards, the total value and the expected revenue. Won and Lost say "Closed in the last 30 days", under the hairline.
- Cards are compact rows divided by hairlines:
  - the deal's name, which can wrap to two lines, with the main contact's initials on the right;
  - the organization, with the "Late" pill on the right when the deal is late;
  - the value, the probability in a pill tinted with the stage's color, and the close date on the right.
- The "Add deal" button is at the foot of each column.
- A card being dragged lifts off the column with a stronger shadow, and a line shows where it will land. Mockup 3 doesn't show this; mockup 1 does.

**Where the app differs from the mockup**

- Money is shown in full in the column headings ("Expected $422,800" on its own line under the total), following 4.6. The mockup shortens it to "Exp. $423k".
- Expected revenue differs from the mockup's figures, because four of the sample deals have probabilities set by hand (3.11).
- In a window too short for every card, a column scrolls by itself (3.9). The mockup's full-page screenshot shows every card.
- The fonts are bundled with the app. The mockup loads them from Google Fonts.

**Dark mode** has no mockup. It's the same layout with the dark colors in 4.6, and the band is Midnight in both modes. Screenshots of the dashboard and the pipeline in both modes are in `docs/changes/dark-mode/`.

**Tables and record pages** as in 3.7 and 3.8, in white panels lifted over the band. Record pages put the record's details and linked records on the left and the timeline on the right.

**Dialogs.** Add and edit forms open in a dialog over the page, with the fields in a single column, Save and Cancel at the bottom, and errors under each field. Escape or Cancel closes without saving. Delete dialogs are as in 3.6.

### 4.8 Testing

`npm test` installs what's missing, then runs four checks in turn: the type check (tsc), the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright). It carries on after a failure so every failure shows, prints a summary, and exits with 1 if any check failed. A test left focused with `.only` fails the run, because it would skip every other test. The tests use their own database and ports, so they never touch your data and can run while the app is open. Each unit test suite fails under 80% coverage: pytest of the backend's lines and branches, and Vitest of the frontend's lines, statements, functions and branches, leaving out only `main.tsx`, which mounts the app and is covered end to end.

`npm run check` runs `npm test`'s four checks after six more, with the same summary (`scripts/check.mjs`), and `npm run check:quick` leaves out the end-to-end tests. `npm run format` fixes the formatting.

- **Formatting:** Prettier for the frontend, `e2e/`, `scripts/` and `.claude/hooks/` (no semicolons, single quotes, 120 characters), and ruff format for the backend (120 characters).
- **Lint:** ESLint with the recommended rules of ESLint, typescript-eslint, React Hooks and jsx-a11y, failing on warnings too, and ruff check with its default rules. Both fail any function with a cyclomatic complexity over 15 (ESLint's `complexity`, ruff's C901). In `frontend/src`, ESLint also fails any string or template that contains a hex, `rgb()` or `hsl()` color, so every color stays a token in `styles.css` (4.4).
- **Types:** ty for the backend, beside tsc for the frontend.
- **Secrets:** gitleaks over every commit on every branch, then over the files git would commit next, including changes not yet committed (`scripts/secrets.mjs`). Files git ignores, such as `.env`, stay out of that second scan; if one is ever committed, the first scan finds it. gitleaks must be installed.

**Hooks.** A lefthook pre-commit hook (`lefthook.yml`), which `npm install` installs, formats the staged files with Prettier and ruff format and stages the result. It then runs ESLint and ruff check on the staged files, tsc and ty on the whole project, and gitleaks on the staged changes (`scripts/secrets.mjs --staged`). It leaves out the tests to stay quick. Claude Code runs two hooks from `.claude/settings.json`, with their scripts in `.claude/hooks/`:

- **When Claude finishes a turn:** `npm run check:quick`. If it fails, Claude gets the output of the failed checks and keeps working. It does this once: the next time Claude finishes, it stops whatever the result, so it can't loop.
- **Before a file edit or shell command:** an edit to `.env`, or to `.env.local` and the like but not `.env.example`, is refused, and so is any shell command that names one, since a hook can't tell whether a command reads a file or writes it.

**Subagents.** Claude Code has two project subagents in `.claude/agents/`, both on Sonnet:

- **reviewer** reviews a branch, a commit or a range of commits against `docs/REVIEW.md`, and reports its findings by severity, Important first. It reads files and runs only shell commands that read. Claude Code can't limit a subagent's shell through its tool list, so a hook in the reviewer's own file (`.claude/hooks/read-only-bash.mjs`) refuses anything else. It allows a short list of commands: git diff, log, show, grep, status and the like, grep, rg, ls, cat, head, tail, find, and `sed -n` to print lines. It refuses any output written to a file and any command run inside another.
- **ui-check** opens the running app with the Playwright MCP server (`.mcp.json`). It takes a full-page screenshot of each page at 1280 wide, in light mode and then dark mode, checks it against the brand skill and this spec, and reports anything broken or off-brand. Its screenshots go in `.playwright-mcp/`, which git ignores. It has no tool that writes code, and it doesn't save forms or change data. The app has to be running already (`npm run dev`).

**CI.** GitHub Actions (`.github/workflows/ci.yml`) runs one job, `check`, on Ubuntu for every push to any branch. It installs gitleaks and scans every commit on every branch first, so a leaked secret fails the run before anything else is installed. Then it installs Node 26, uv and the packages, and runs `npm run check`, with the end-to-end tests in the Google Chrome already on the runner. On CI, Playwright also writes an HTML report, which the run uploads when it fails. The workflow uses no secrets and only reads the repo.

- **Backend unit tests (pytest, `backend/tests/`):** every rule in section 3: required fields and links, unique organization names, stage changes (probability, close date, customer, stage-change entry, board order), deleting with its counts and blocks, the three timelines, the 30-day Won and Lost columns, every dashboard figure against known data (also on the first and last day of a month), the sample data's rules on several load days, and the seed's confirmation. Each test has its own database file and a fixed today, Friday, November 27, 2026.
- **Frontend unit tests (Vitest, beside the code they test):** money, date and follow-up formatting, reading date-only values in a negative time zone, the stages, the pipeline's figures and card moves, the API client and every query and mutation, each form's checks, saving and server errors, the deal form's rules, the delete dialog, the table's search, sorting and pages, and the timeline. Each page is tested through what a salesperson sees and the requests it sends: the dashboard's figures, charts and follow-ups; the three tables with the address keeping the view; the three record pages with editing, deleting and a record that doesn't exist any more; the pipeline's moves by keyboard and mouse, including a refused move; the layout, the connection banner and the 404 page; and the dark mode button: its name and pressed state, the stored choice, and what happens when the browser won't store it.
- **End-to-end tests (Playwright Test, installed Chrome, `e2e/`):** a salesperson's path through every section, including a drag to Won, a drag within a column followed by a refresh, a move refused by the backend, a keyboard move, a blocked contact delete, the reset command, and every section in a 1280-pixel window without scrolling sideways, with Chrome's scrollbars showing (Playwright hides them by default). Dark mode: it starts in light mode, the button turns it on and off again, and it's still on after a reload, in another section and after the test reset. It opens dark from the script in `index.html` alone, with the app's code blocked. The device's own dark mode setting changes nothing. With local storage refused, the button still works and the next visit starts in light mode. They start the app themselves with `npm run dev`, on ports 5174 and 8001 with `data/e2e.db` and the settings in 4.1, in one worker, and reload the sample data before each test. Any test whose page logs a console error or throws fails.

| What | How it's checked |
|---|---|
| Starts with one command on the dashboard, with sample data | End-to-end: the tests start the app the same way and land on a dashboard with data |
| Add, search, sort, edit, delete; kept after refresh and restart; required links | End-to-end for each table, with a refresh; pytest for the required links and for a restart |
| Deleting and its counts; reset | pytest for counts, cascades and blocks; end-to-end for the dialogs; pytest for the seed's `yes`; end-to-end for the reset |
| Status filter, linked records, rolled-up timelines | pytest for the timelines; end-to-end for the filter and the record pages |
| Pipeline drag, probabilities, close date, customer, order, figures, late, 30 days | pytest for the rules; end-to-end for dragging, the figures and a refresh |
| Activities and stage changes in timelines; follow-ups on the dashboard | pytest and end-to-end |
| Dashboard figures match the data | pytest against known data; end-to-end after a win and a new follow-up |
| Sharp, modern, on brand; the dashboard's charts | Comparing screenshots with the chosen mockup, and checking by eye |
| No sideways scrolling at 1280 | End-to-end, in every section, with Chrome's scrollbars showing |
| Dark mode: the button, remembered after a reload and the test reset, light by default, no flash of light mode, the device's setting ignored, storage refused | End-to-end, with a reload, the app's code blocked and storage refused; Vitest for the stored choice and blocked storage |
| Dark mode on brand, in every section, charts, dialogs and messages included | Screenshots of the dashboard and the pipeline in both modes, and checking by eye |

**Checks by hand.** Passing tests is necessary, but it isn't enough. Some things only a person can check: following "How to run" on a computer that has never run Accountable, in Chrome and in Edge; comparing the app with the chosen mockup and the brand by eye at 1280 and 1920 pixels wide; using every section and every action the way a salesperson would, with the browser's console open, in light mode and again in dark mode, with its dialogs, charts, messages and the browser's own pickers; running it with the network off; and stopping it with Ctrl+C, starting it again, and finding the last change still there.

## 5. Room for later

These questions are left for later changes. Accountable doesn't do any of them yet, but nothing in its design stands in the way:

- **Sign-in and several people sharing the data.** The frontend reaches the data only through `/api`, so sign-in can be added in one place. Each record's owner is a new column.
- **A record of who did what.** Stage-change entries already record when each deal moved. Adding who made each change is a new column on those entries and on the records.
- **Following the device's dark mode setting.** Every color switches on one attribute (4.4), so following the device only changes how that attribute is first set. Once there's sign-in, the choice could also follow each person from browser to browser.
- **Use beyond this computer.** For now the app is reachable only from this computer (3.12), because there's no sign-in. The tables use SQLAlchemy Core with types that PostgreSQL also supports, so the same code can move to Supabase. "Today" comes from one place in the backend, so a server can be given the team's time zone.

# Spec: Accountable

This spec describes the whole of Accountable as it stands today: the problem it solves, what it does, and how it's designed and built. It's the first thing to read before changing anything. It follows the stack in `docs/TECH_STACK.md` and the brand skill.

This file is the summary of the whole product, with an index. The detail is in one file per area in `docs/specs/`. Read this file first, then only the area files the change touches.

The spec is kept up to date. Each change updates it in the change's own branch, so it describes the product as it will be once the change is merged: each area file the change affects, and this file too when the summary or the index changes. Why each change was made and how it was built are recorded in its folder in `docs/changes/`.

## The problem

A small business that sells B2B software keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies they deal with, who their contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small sales team, who share it on the web and each sign in. Think of it as a private Salesforce that does the everyday CRM essentials really well. It's sharp, modern and professional, and a pleasure to use.

## 1. Scope

Accountable has five sections:

- **Dashboard**, the landing page: how sales are going at a glance, with headline figures, charts, follow-ups and recent activity (3.10).
- **Organizations**: the companies we do business with, each with its contacts, deals and timeline.
- **Contacts**: the people we deal with, including leads and customers, filtered by status, each with their organization, deals and timeline.
- **Deals**: the potential sales, with each one's stage, value and close date, and its timeline.
- **Pipeline**: the deals as cards on a board, one column per stage, moved by dragging (3.9).

Everyone signs in with their email and password (3.14). Every page has a search field that finds any organization, contact or deal (3.16), and a menu under your initials with the theme and signing out (3.15).

It keeps four kinds of record (3.1), each showing who added it, deletes with clear rules (3.6), rolls activity up into timelines (3.4), tracks follow-ups (3.5), comes with sample data (3.11), and has light, dark and system themes (3.13). It runs on the web on Render, with its sign-in and data on Supabase (4.10), and one team time zone gives everyone the same today (decision 14). One command runs it on your own computer, and in test mode another resets its test data (2).

Not in Accountable yet: roles and permissions, since everyone can do everything; signing up, resetting a password, or signing in with Google or a magic link; a history of every change; a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data. Section 5 says what's planned for later.

## Index

The detail is in these files in `docs/specs/`:

| File | What it covers |
|---|---|
| `running.md` | Who uses Accountable and on what, Supabase and `.env`, how they start it and reset it, the team's time zone, the sample data and its made-up teammates, what holds everywhere (saving, the internet, speed, errors, the keyboard, screens, browsers and who can reach it), and deploying to Render |
| `records.md` | What organizations, contacts, deals and activities share: how required fields are marked and who added each, deleting, the tables, the record pages, and the search in the band |
| `sign-in.md` | Signing in and out, staying signed in, names and initials, who added and changed each record, the menu, how tokens are checked, and the tests' own sign-in |
| `organizations.md` | The organization record and the organization's page |
| `contacts.md` | The contact record, moving a contact to another organization, and the contact's page |
| `deals.md` | The deal record and its small rules, the stages, what happens when a deal changes stage, and the deal's page |
| `activities.md` | The activity record, stage-change entries, timelines and follow-ups |
| `pipeline.md` | The board: its columns, figures and cards, and moving cards by dragging or with the keyboard |
| `dashboard.md` | The headline figures, the charts, the follow-ups and recent activity |
| `look-and-feel.md` | The light, dark and system themes, fonts, colors and contrast, surfaces, numbers and words, the screens, the sign-in screen, the search field and menu in the band, and the chosen mockup |
| `architecture.md` | How it fits together and its settings, the data model with its users and migrations, the API, the frontend and the backend |
| `testing.md` | The checks and tests, keeping them away from Supabase and under a second each, the hooks, the subagents, CI and the checks by hand |

Sections and decisions keep the numbers they had before the spec was split, because the code and the docs cite them, as in "spec 3.3" or "decision 7". A new section or decision takes the next free number. This is where each one is:

- **1. Scope** and **5. Room for later:** this file.
- **2. The users and how they start it:** `running.md`.
- **3. Requirements:**
  - 3.1 Records: how required fields are marked is in `records.md`, and each record's fields are in its own file (`organizations.md`, `contacts.md`, `deals.md`, `activities.md`).
  - 3.2 Stages and 3.3 When a deal changes stage: `deals.md`.
  - 3.4 Timelines and 3.5 Follow-ups: `activities.md`.
  - 3.6 Deleting and 3.7 Tables: `records.md`.
  - 3.8 Record pages: what every page shares is in `records.md`, and each record's page is in its own file (`organizations.md`, `contacts.md`, `deals.md`).
  - 3.9 Pipeline: `pipeline.md`.
  - 3.10 Dashboard: `dashboard.md`.
  - 3.11 Sample data and 3.12 Other requirements: `running.md`.
  - 3.13 Theme: `look-and-feel.md`.
  - 3.14 Sign-in and 3.15 The menu: `sign-in.md`.
  - 3.16 Search: `records.md`.
- **4. Design:**
  - 4.1 How it fits together, 4.2 Data model, 4.3 API, 4.4 Frontend and 4.5 Backend: `architecture.md`.
  - 4.6 Look and feel and 4.7 Screens: `look-and-feel.md`.
  - 4.8 Testing: `testing.md`.
  - 4.9 How sign-in works: `sign-in.md`.
  - 4.10 Deploying to Render: `running.md`.
- **Decisions.** Sixteen numbered choices shape the rest of the spec, and its sections follow them. Each is in the file of the area it shapes:
  - 1 Stage colors, 2 Contrast, 9 Dark mode colors and 10 The theme remembered in the browser: `look-and-feel.md`.
  - 3 Moving a contact to another organization: `contacts.md`.
  - 4 Changing a deal's main contact, and 5 Stage-change entries can't be edited or deleted: `activities.md`.
  - 6 No Log activity button on an organization's page: `organizations.md`.
  - 7 Small rules: `deals.md`.
  - 8 Setup steps, 11 Made-up teammates in the sample data, and 14 One time zone for the team: `running.md`.
  - 12 The tests sign in without Supabase, 15 People kept in Accountable's own database, and 16 Two routes answer without sign-in: `sign-in.md`.
  - 13 Search runs in the browser: `records.md`.

## 5. Room for later

These questions are left for later changes. Accountable doesn't do any of them yet, but nothing in its design stands in the way:

- **Roles and permissions.** Everyone can do everything. Every request already knows who is asking, through one dependency (4.9), so a role can be checked in one place.
- **A full history of who did what.** Each record keeps who added it and who changed it last, and stage-change entries say who moved each deal and when. A full history is a new table of changes.
- **Other ways to sign in, and resetting a password.** Supabase Auth offers Google, magic links and password resets. The sign-in screen and `/api/config` are the places that would change.
- **The theme following each person.** It's kept in the browser (decision 10), so it starts in light mode in a new browser. It could also be kept against each person in `users`, as long as the page can still open in the right mode before anything is fetched.

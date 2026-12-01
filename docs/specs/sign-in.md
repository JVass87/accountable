# Spec: Sign-in

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

Where each record shows who added it is in `docs/specs/records.md` (3.8), `docs/specs/activities.md` (3.4) and `docs/specs/dashboard.md` (3.10). The theme in the menu is in 3.13, in `docs/specs/look-and-feel.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**12. The tests sign in without Supabase.** The end-to-end tests, ui-check and CI must never touch Supabase or need its secrets. So test mode (`ACCOUNTABLE_TESTING=1`) swaps Supabase for a local SQLite file and a sign-in of the backend's own, for the sample data's made-up teammates (decision 11). Test mode never reads the Supabase settings, even when `.env` has them, so it can't reach the team's data. `render.yaml` never sets it.

**15. People are kept in Accountable's own database.** A sign-in token carries only the signed-in person's own name, but a record has to show everyone the name of whoever added it. So the backend keeps a `users` table, brought up to date from each person's token, and records point at it. A new name shows everywhere once its owner's session renews or they sign in again. Nobody is deleted from it, so a person removed from Supabase keeps their name on what they added.

**16. Two routes answer without sign-in.** `/api/health`, which Render and `npm run dev` use to see that the app is up, and `/api/config`, which tells the sign-in screen where to sign in. Neither holds any business data. Every other route refuses a request without a valid token.

## 3.14 Sign-in

- Everyone signs in with their email and password. Signed out, every address shows the sign-in screen, and every API route refuses, except the two in decision 16. After signing in, the page at that address opens, so a link to a deal still leads to the deal.
- The sign-in screen has an Email field, a Password field and a "Sign in" button. Under them it says "No account, or forgot your password? Ask whoever looks after Accountable." Password managers can fill both fields.
- There's no sign-up page and no password reset in the app. The person who looks after Accountable adds each teammate in Supabase's dashboard with an email and a password, then sets their full name with one line in Supabase's SQL editor. The steps are in `docs/STATUS.md` (decision 8). Sign-ups are switched off in Supabase, because the key the browser uses to sign in is public.
- **Messages.** A field left empty says "Enter your email." or "Enter your password." beside it, and an email that doesn't look like one says "Enter an email address like dana@example.com." A wrong email or password says "That email and password don't match." above the button, without saying which one was wrong. Too many tries say "Too many tries. Wait a minute, then try again." If Supabase can't be reached: "Accountable can't reach its sign-in service. Check your internet connection." While it signs in, the button says "Signing in" and can't be pressed again.
- **Staying signed in.** The session is kept in this browser, so a refresh, a new tab or closing and opening the browser keeps you signed in. It's renewed in the background before it runs out, and lasts until you sign out or Supabase ends it, for example when the person is removed. Once it has ended, the next request shows the sign-in screen with "Your session has ended. Sign in again."
- **Signing out** (3.15) ends this browser's session in Supabase, leaving the person's other browsers signed in, forgets everything the browser had loaded, and shows the sign-in screen with "You're signed out." The browser's other tabs of Accountable show the sign-in screen at once. The theme stays as it was (3.13).
- **Names and initials.** Each person's full name comes from their Supabase account. Wherever the app shows a person, it shows their full name, or their email address if they have none. Initials are the first letters of the name's first and last words, in capitals ("Dana Whitfield" is DW, "Prince" is P), or the first letter of the email address.
- **Who added it.** Every organization, contact, deal and activity records who added it and who changed it last. The backend sets both from the signed-in person's token, never from what the browser sends. Moving a deal changes the deal, and its stage-change entry is added by the person who moved it. Marking a follow-up done changes the activity. A deal moved to Won that makes its main contact a customer changes the contact too.
- **One team, the same data.** Everyone sees and can change everything: there are no roles. Changes by others show the next time a page fetches its data, such as on opening it or after a refresh. When two people change the same record at once, the last save wins.

## 3.15 The menu

- At the far right of the band, on every page, a round button shows the signed-in person's initials. Its name is "Menu for Dana Whitfield".
- It opens a menu with:
  - the person's name and email address (only the email if they have no name);
  - "Theme", with Light, Dark and System, the current one ticked (3.13);
  - "Sign out".
- Enter, Space or the Down arrow open it. The arrow keys move through it, Enter chooses, and Escape closes it and puts the focus back on the button. Light, Dark and System are announced as a group of three choices, one of them chosen.

## 4.9 How sign-in works

**On the web.** Supabase Auth checks each email and password. The browser gets the project's address and its publishable key from `GET /api/config`, and calls Supabase Auth's own HTTP API with `fetch`: sign in with a password, renew with the refresh token, and sign out. It needs no Supabase library. The session (the access token, the refresh token and when the access token runs out) is kept in the browser's local storage under `accountable-session`. It's renewed a minute before the access token runs out, or 30 seconds later again if Supabase couldn't be reached. When two tabs renew at once and Supabase refuses the second, that tab takes the session the first one kept. A browser that refuses local storage keeps the session in memory until the page closes. Every API request sends the access token as `Authorization: Bearer <token>`. A 401 from the API ends the session in the browser and shows the sign-in screen. Another tab learns of a sign-out from the change to local storage.

**In the backend.** One FastAPI dependency reads the token, and every route uses it except the two in decision 16. It checks the token's signature against the project's signing keys, which it fetches from Supabase (`/auth/v1/.well-known/jwks.json`) and keeps in memory, fetching them again when a token names a key it doesn't know, at most once every 30 seconds, so forged key names can't flood Supabase. If Supabase can't be reached for them, the request gets 503 with "Accountable can't reach its sign-in service. Try again in a moment." It also checks that the token hasn't run out, that its audience is `authenticated` and that its issuer is the project's (`<SUPABASE_URL>/auth/v1`). From the token it takes the person's id, their email and their full name (`user_metadata.full_name`). A missing, run-out or forged token, or one from an anonymous sign-in, gets 401, with the message "Sign in to continue." The dependency then makes sure the person's row in `users` has the token's email and name, writing only when one of them has changed. The services take the person's id as an argument, the way they take today.

**In test mode** (decision 12). `GET /api/config` says sign-in is the test kind, and the sign-in screen sends the email and password to `POST /api/testing/sign-in` instead of Supabase. It accepts the made-up teammates' email addresses with the password the tests use, and refuses anything else with the same message as a wrong password. Its tokens are signed with a key the backend makes when it starts, and last a day, so the tests never need to renew one. In test mode the backend accepts only those tokens, and never reads the Supabase settings or reaches the internet. It refuses to start in test mode when `PORT` is set, as it is on Render, so test mode can never answer on the web. The rest of the app works the same in both modes.

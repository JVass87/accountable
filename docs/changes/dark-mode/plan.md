# Plan: dark mode

How the change in `intent.md` is built. The product it builds is described in `docs/spec.md`: decisions 9 and 10, 3.13, 4.4 ("Light and dark"), 4.6 and 4.7. Only the frontend changes. The backend, the API and the database stay as they are, and no package is added.

## Files that change

**The switch**

- `frontend/index.html`: a short script in `<head>`, before anything else loads. It reads `accountable-theme` from local storage and, if it's `dark`, sets `data-theme="dark"` on `<html>`. It also sets `color-scheme`, so the empty page before the styles arrive is already dark. A browser that refuses local storage leaves the page in light mode.
- `frontend/src/lib/theme.ts` (new): the `Theme` type (`light` or `dark`), the storage key, and four small functions:
  - read the stored choice, which is light when nothing is stored, the value is unknown or storage can't be read;
  - store a choice, ignoring a browser that refuses;
  - apply a mode to `<html>`, setting the attribute and `color-scheme`;
  - say which mode the page is in now.
- `frontend/src/components/DarkModeButton.tsx` (new): the square icon button named "Dark mode", with `aria-pressed`. It shows a Lucide moon in light mode and a sun in dark mode. It starts from the mode the page is already in, and each click applies and stores the other mode. It uses the band's `onDark` button look.
- `frontend/src/components/Layout.tsx`: puts the button between today's date and "Add deal". The band becomes `bg-band`, and the logo letter becomes `text-ink-on-bright`.

**The tokens**

- `frontend/src/styles.css`:
  - New tokens, each with today's value in light mode: `raised`, `scrim`, `band`, `ink-on-bright`, `focus`, `info-text`, `alert-text`, `stage-lost` (pointing at `ink`), `chart-grid`, `chart-cursor` and `dot-idle`.
  - A `:root[data-theme='dark']` block that gives every color token its dark value: the ones in the spec's table, plus tints, hairlines, hover backgrounds, field outlines and shadows.
  - The focus outline uses `focus`. `color-scheme` is set for each mode. Sonner's own color variables point at `raised` and `ink`.
- `eslint.config.js`: a `no-restricted-syntax` rule for `frontend/src` that fails a string or template literal containing a hex, `rgb()` or `hsl()` color, pointing to the tokens. This keeps the intent's "colors stay in one place" true after this change.

**Colors that move into tokens**

These files write a color directly, or use a fixed color where the token has to change with the mode:

- `frontend/src/lib/stages.ts`: stage and status colors and tints become `var(--color-…)`. Lost uses `stage-lost`, and the pill tints use the existing `tint-*` tokens, whose light values match today's exactly.
- `frontend/src/components/Timeline.tsx`: the activity type icons use the existing tints with `info-text`, `secondary-text`, `ink` and `primary-text`. Overdue text uses `alert-text`.
- `frontend/src/components/charts/ChartTooltip.tsx`: the tooltip sits on `raised`. The axis text uses `ink-muted` and the grid uses `chart-grid`.
- `frontend/src/components/charts/RevenueLine.tsx`: the line, the markers and the value label use `ink` (Midnight, or Sea Mist in dark mode). Hollow markers and the active dot's ring use `panel`, the hover line uses `chart-cursor`, and this month's column uses `primary`.
- `frontend/src/components/charts/WonLostBars.tsx`: Won uses `primary`, Lost uses `stage-lost`, and the hover column uses `soft`.
- `frontend/src/components/charts/Sparkline.tsx`: uses `primary`.
- `frontend/src/components/Dialog.tsx`: the veil uses `scrim` instead of `ink/45`, and the dialog sits on `raised`.
- `frontend/src/components/pipeline/DealCard.tsx`: the card being dragged sits on `raised`. A late date uses `alert-text`, and the focus outline uses `focus`.
- `frontend/src/components/Button.tsx`: the main button's text uses `ink-on-bright`, and the secondary button sits on `panel`, not `white`. The danger icon button's hover text uses `alert-text`.
- `frontend/src/components/forms/Field.tsx`, `forms/ActivityForm.tsx` and `DataTable.tsx`: fields sit on `panel`, the focus ring uses `focus`, and error text uses `alert-text`.
- `frontend/src/components/Pill.tsx`: the Late pill and the alert count use `alert-text`.
- `frontend/src/pages/DashboardPage.tsx`: overdue dates use `alert-text`, and the Lost legend swatch uses `stage-lost`.
- `frontend/src/pages/DealPage.tsx`: the dot of a stage not yet reached uses `dot-idle`, and the late date uses `alert-text`.
- `frontend/src/pages/DealsPage.tsx`: the late date uses `alert-text`.
- `frontend/src/pages/ContactsPage.tsx`: the active status filter sits on `panel`.
- `frontend/src/components/useMoreBelow.ts`: the fade mask says `black` instead of `#000`. A mask only uses the color's opacity, so nothing on screen changes, and the new lint rule passes.

Left as they are: `Funnel.tsx`, `StageBar.tsx` and `Column.tsx`, which take their colors from `stages.ts`. Also unchanged is everything in the band that is fixed by design: white title, Sea Mist text, the `onDark` buttons, the overdue badge and the connection banner. The band is Midnight in both modes, and white on `alert-strong` is the same in both.

**Tests**

- `frontend/src/lib/theme.test.ts` (new)
- `frontend/src/components/DarkModeButton.test.tsx` (new)
- `frontend/src/components/Layout.test.tsx`: one more test, for the button in the band
- `frontend/src/test-setup.ts`: after each test, clear local storage and put `<html>` back in light mode, so no test leaks its mode into the next
- `e2e/dark-mode.spec.ts` (new)

**Docs**

- `docs/changes/dark-mode/dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png`, `pipeline-dark.png` (new)
- `docs/spec.md`: 4.8 gains the new lint rule. The token names in 4.6 are corrected if building shows the spec got any wrong.
- `docs/STATUS.md`: dark mode is done

## Order of work

Each phase ends with `npm run check:quick` passing, and the last phase ends with `npm run check`.

**Phase 0: a baseline of light mode.** Before touching any code, reset the sample data and take a screenshot of each of these at 1280 × 800:

- the dashboard
- the three tables
- one record page of each kind
- the pipeline
- the deal form open in a dialog

Save them in `tmp/dark-mode-baseline/`, which git ignores. Use a throwaway Playwright spec and config kept in `tmp/`. They take the screenshots with Playwright's own `toHaveScreenshot`, which later phases rerun to compare. Nothing in `tmp/` is committed.

**Phase 1: every color becomes a token, and light mode doesn't change.**

1. Check the one thing the charts depend on: in Chrome, a Recharts `stroke="var(--color-ink)"` draws in the token's color. Try it on the revenue line first. If it doesn't work, use the fallback in Risks before going further.
2. Add the new tokens to `styles.css` with today's values, and no dark values yet.
3. Move every file under "Colors that move into tokens" onto them.
4. Add the lint rule. It should pass now that nothing writes a color directly.
5. Rerun the baseline comparison. It must match, apart from the band's date if the day has changed.

Done when the lint rule passes, the existing unit and end-to-end tests pass unchanged, and the screenshots match.

**Phase 2: dark values and the switch.**

1. Add the dark block to `styles.css`, using the values in the spec's table. Tints are the color at about 22% over black. Hairlines, hover backgrounds, field outlines, `chart-grid`, `chart-cursor` and `dot-idle` get dark values chosen to sit quietly on black.
2. Point Sonner's variables at the tokens.
3. Write `lib/theme.ts` and its tests.
4. Add the script to `index.html`.
5. Check by setting `data-theme="dark"` by hand in the browser: every page should turn dark with nothing left light.

**Phase 3: the button.** Write `DarkModeButton.tsx` and its tests, put it in the band in `Layout.tsx`, and add the Layout test. Clean up `test-setup.ts`.

**Phase 4: a dark mode pass by eye.** With the app open in dark mode, go through:

- every section and record page
- each form and delete dialog
- a message after an action
- the connection banner (stop the backend)
- the chart tooltips
- a card being dragged and a keyboard move
- focus rings everywhere
- the browser's own selects and date pickers
- the follow-up checkboxes

Then do it again at 1920 wide. Adjust the values that the spec leaves open, such as hairlines and hover backgrounds. Then rerun the contrast calculation for every dark pair in 4.6, including Sea Mist and the `-text` colors on each dark tint. If a number differs from the spec, change the value, or correct the spec if the spec is wrong.

**Phase 5: the end-to-end test and the screenshots.** Write `e2e/dark-mode.spec.ts`. With fresh sample data at 1280 wide, take the four screenshots for `docs/changes/dark-mode/`, full page, with the throwaway spec in `tmp/`.

**Phase 6: finish.**

1. Run `npm run check`.
2. Rerun the Phase 0 comparison one last time, hiding the band's right-hand corner, where the button now sits.
3. Update `docs/STATUS.md`, and `docs/spec.md` where building changed anything.
4. Commit.

Then comes Deploy as usual: the review and its fixes, `docs/IMPROVE.md`, and the merge.

## Risks

- **Light mode drifts while colors move into tokens.** Today about 45 colors are written directly in the code, and each one could change by mistake. Phase 1 moves them with no dark values present, and screenshots of every page are compared against the baseline. The sample data and the band's date follow today, so the comparison runs on the day the baseline was taken, or the baseline is taken again.
- **`ink` is used where it must stay Midnight.** The band (`bg-ink`), the logo letter and the main button's text use `ink`, which becomes Sea Mist in dark mode. They move to `band` and `ink-on-bright` in Phase 1. I checked the other colored fills: text on the band's stage bar sits below the segments, not on them.
- **SVG and CSS variables.** The charts pass colors to Recharts, which writes them as SVG attributes. Chrome and Edge, the only browsers supported, resolve `var()` in those attributes, but Phase 1 checks this before going further. Fallback: a small hook that reads the token values with `getComputedStyle` and reads them again when the mode changes.
- **Tailwind's theme variables.** Overriding them only works if `@theme` stays as it is, not `@theme inline`, which would copy the values into each class. The dark block uses `:root[data-theme='dark']`, so it wins over Tailwind's `:root` whatever order the CSS loads in.
- **A flash of light mode.** `npm run dev` serves the styles through JavaScript, so for a moment the page has no CSS. The script in `index.html` sets the attribute and `color-scheme` before that, so the empty page is dark from the start. Both `index.html` and `theme.ts` name the storage key. The end-to-end test turns dark mode on with the button and checks that `index.html` picks it up, so a mismatch fails.
- **The script in `index.html` isn't linted, type checked or counted in coverage.** It stays a few lines, with every storage access inside a `try`. Two end-to-end tests cover it: the one that blocks the app's code, and the one where storage is blocked.
- **Sonner has its own light theme.** Its color variables are overridden in `styles.css` with a selector strong enough to win over Sonner's own. Those variable names belong to Sonner, so an upgrade could rename them. The Phase 4 check and the dark screenshots would show it.
- **`color-scheme: dark` changes the browser's own controls.** That covers checkboxes, select arrows, date pickers and scrollbars. That's the aim, but each one is checked by eye in Phase 4. In light mode, `color-scheme: light` is what Chrome already uses, so nothing changes.
- **Unit tests can't see colors.** Vitest runs with `css: false` in jsdom. So the end-to-end tests check the colors that matter (the page background in each mode), and the screenshots and the Phase 4 check cover the rest.
- **Choices already accepted:** black panels on the `#04232E` page are only 1.3:1 apart, and New and Lost are 1.5:1 apart in dark mode. Both are kept as the spec says. If the screenshots show either one causing trouble, it goes back to you before anything changes.

## Proof

**Every check passes.** `npm run check` passes: formatting, lint with the new rule, types, secrets, and the unit and end-to-end tests with coverage of at least 80%. Every existing test passes unchanged, which shows light mode still works the same way.

**Unit tests (Vitest)**

`frontend/src/lib/theme.test.ts`:

- reads a stored dark choice as dark, and a stored light choice as light
- reads light when nothing is stored, when the stored value is unknown, and when local storage throws
- stores the choice under `accountable-theme`
- doesn't throw when local storage refuses to store it
- applying dark mode sets `data-theme="dark"` and `color-scheme: dark` on `<html>`, and applying light mode puts both back
- says which mode the page is in

`frontend/src/components/DarkModeButton.test.tsx`:

- is a button named "Dark mode", not pressed while light mode is on
- a click turns dark mode on: pressed, the page in dark mode, and the choice stored
- a second click turns it off again
- starts pressed when the page opened in dark mode
- still switches the mode when local storage throws, without an error

`frontend/src/components/Layout.test.tsx`:

- the band has the Dark mode button on every page

**End-to-end tests (Playwright, `e2e/dark-mode.spec.ts`)**

Each test gets a new browser context, so it starts with empty local storage, and the existing tests stay in light mode.

- **Starts in light mode and switches both ways.** The "Dark mode" button isn't pressed and the page background is `#F0F4F5`. A click makes it pressed with a `#04232E` background, and another click goes back.
- **Remembered after a reload and in every section.** After turning dark mode on and reloading, it's still on. It's also on after moving to the Pipeline through the navigation, and after `POST /api/testing/reset` and another reload. This is success criterion 2.
- **Opens in dark mode before the app's code runs.** Turn dark mode on with the button, then serve an empty `/src/main.tsx` and reload. `<html>` still has `data-theme="dark"` and `color-scheme: dark`, so `index.html` alone sets the mode before the first paint.
- **Ignores the device's setting.** With the browser set to prefer dark (`emulateMedia`), a fresh visit still opens in light mode.
- **Still works when the browser won't store the choice.** With local storage set to throw, the page opens in light mode, the button still switches to dark mode, and the console stays free of errors. The shared fixture fails the test if anything is logged.

**Light mode looks as it does today.** The Phase 0 screenshots match the Phase 6 ones, apart from the band's right-hand corner, where the button sits.

**Screenshots.** `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png` and `pipeline-dark.png` are in `docs/changes/dark-mode/`. This is success criterion 3.

**Contrast.** The Phase 4 calculation shows every dark pair meets the figures in spec 4.6: Sea Mist ink at least 8.3:1, `ink-muted` and every `-text` color at least 5:1 on the panels, page and Midnight, Sea Mist on a dark tint at least 9:1, and the focus ring at least 5:1.

**By hand.** The Phase 4 pass, in dark mode, of every section with its dialogs, charts, messages and the browser's own pickers, at 1280 and 1920 wide, with the browser's console open.

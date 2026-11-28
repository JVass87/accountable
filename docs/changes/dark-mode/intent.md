# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- The choice is kept in this browser, not in the database. It survives a refresh, closing the browser and restarting the app, and `npm run seed` and the test reset leave it alone. Another browser, or one whose data was cleared, starts in light mode. The page opens in the chosen mode, with no flash of light mode first.
- Light mode looks exactly as it does today, apart from the toggle.
- Dark mode follows the brand: a `#04232E` page with black panels and cards.
- Whatever is Midnight in light mode (Lost, the revenue line, the Lost bars) is Sea Mist `#CDD8DB` in dark mode, because Midnight is the ink on light backgrounds and Sea Mist is the ink on dark ones. Every other stage color stays the same.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.

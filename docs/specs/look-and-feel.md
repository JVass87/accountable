# Spec: Look and feel

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

How the two modes are built is in 4.4, in `docs/specs/architecture.md`. What holds on every page, such as the keyboard, screen sizes and how errors show, is in 3.12, in `docs/specs/running.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**1. Stage colors.** The brand has five colors in order for things side by side, but the pipeline has six stages and Raspberry is the alert color. So: New Sea Mist, Qualified Cerulean, Proposal Marigold, Negotiation Coral, Won Sea Green, Lost Midnight (Sea Mist in dark mode, decision 9). Raspberry is kept for alerts: late deals, overdue follow-ups and delete. This changes the brand's order so that green always means won.

**2. Contrast.** White on Cerulean (about 4.0:1) and white on Raspberry (about 3.6:1) are below the usual 4.5:1 for small text. The brand colors are used exactly as given for chart marks, dots and tinted backgrounds. Buttons with white text and small colored text use deeper shades: Cerulean `#0C6F90` and Raspberry `#C8264F`. Pills are a light tint of their color with Midnight text. Dark mode keeps the same rules with its own shades (decision 9).

**9. Dark mode colors.** The brand gives dark mode a `#04232E` page, black panels and cards, and Sea Mist as the ink. The rest follows from that:
- Some things are Midnight in light mode because Midnight is the ink: the Lost stage, the revenue line and its markers, and the Lost bars. In dark mode they're Sea Mist, because Midnight would disappear on black. Every other stage and chart color stays the same. New (`#9DB4BB`) and Lost are then two greys, and each one always sits beside its name.
- The band stays Midnight in both modes, so the frame of every page, with its figures, the search field and the menu button, looks the same either way.
- A shadow doesn't show on black, so anything that floats over the page sits on Midnight in dark mode instead: dialogs, chart tooltips, the messages after an action and the card being dragged.
- The brand says to lighten Sea Green and Marigold for text on dark backgrounds, so in dark mode all small colored text uses lighter shades. Pills are a dark tint of their color with Sea Mist text. Fills behind white text (Cerulean, Raspberry) keep their deeper shades in both modes.

**10. The theme is remembered in the browser, not the database.** It's a setting for the screen, not business data, and the page has to open in the right mode before anything is fetched, signed in or not. So `npm run seed` and the test reset leave it alone, signing out keeps it, and a different browser starts in light mode. Light is the default, so the app looks the same for everyone until they choose otherwise. System is there for anyone who wants the device's own setting.

## 3.13 Theme

- There are three themes, chosen in the menu (3.15): Light, Dark and System. Light is the default. System follows the device's own light or dark setting, and changes with it while the app is open, for example when the device switches to dark in the evening.
- A choice changes the whole app at once, without a reload: the band, panels, tables, forms, charts, dialogs, the menu, the search's matches, the messages after an action and the connection banner.
- The choice is remembered in this browser (decision 10). It survives a refresh, closing the browser, signing out and in, and restarting the app. `npm run seed` and the test reset leave it alone. A different browser, or one whose site data has been cleared, starts in light mode. The sign-in screen uses it too.
- The app opens in the remembered mode, with no flash of light mode first.
- If the browser won't let the app keep the choice, the menu still changes the theme until the page is closed, the next visit starts in light mode, and the console stays free of errors.

## 4.6 Look and feel

The brand skill decides everything here, and takes priority over general design guidance. Light mode is the default. Dark mode (3.13) has the same fonts, sizes and layout, with its own colors (decision 9).

**Fonts**

- Instrument Sans for headings, labels and body text.
- JetBrains Mono for money, percentages, counts, and dates in tables and on cards.
- Instrument Serif, sparingly, as the accent: the short line beside each page's title in the band, such as today's date on the dashboard.
- The initials on the menu button are Instrument Sans, 12 px, 600.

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

Tints, hairlines, hover backgrounds, field outlines, the charts' grid and hover line (`chart-grid`, `chart-cursor`), the dot of a stage not yet reached (`dot-idle`) and the shadows' colors (`shadow-panel`, `shadow-lift`) are tokens too, with a light and a dark value each. The search field and the menu button sit on the band in `band-field` (`#255361`, Midnight with 15% Sea Mist), and `band-field-hover` a little lighter again (`#335E6B`, 22%), the same in both modes. Sea Mist text is 5.8:1 on the first and 4.9:1 on the second, and the search's placeholder and icon (`band-field-placeholder`, `#B9C8CC`) 4.9:1 on the field. `stage-lost` is the Lost stage's color and always equals `ink`. In light mode a tint is a pale wash of its color. In dark mode it's the color at about 22% over black.

**Contrast in dark mode.** The rules of decision 2 hold in dark mode too. Sea Mist ink is 14.4:1 on the black panels, 11.2:1 on the page and 8.3:1 on Midnight. `ink-muted` is 8.7:1, 6.8:1 and 5.0:1. Every `-text` color is at least 5:1 on all three, and Sea Mist on a dark tint is at least 9:1. The focus ring is at least 5:1 against everything it sits on. The fills behind white text keep their light-mode shades, at about 5.5:1.

**Stage and status colors.** Stages use the colors in 3.2. Contact statuses match the stages they lead to: Lead Sea Mist, Qualified Cerulean, Customer Sea Green. New and Lead use a deeper Sea Mist, `#9DB4BB`, in both modes, so they show on white. In light mode a pill is a light tint of its color with a solid dot and Midnight text, so it stays readable at 12 px. In dark mode it's a dark tint with a solid dot and Sea Mist text. Charts and the funnel use the solid colors, with Lost in Sea Mist in dark mode (decision 9). A stage color always sits beside the stage's name, because some of the brand colors are hard to tell apart (Marigold and Coral, and in dark mode New and Lost) or faint on white (Sea Green, Marigold and Coral).

**Surfaces.** White panels on the `#F0F4F5` page, with rounded corners (16 px for panels, 12 px for cards, 10 px for buttons and fields) and no outline. A very soft shadow may separate a panel from the page. There's no colored border on one edge of a panel or card, and no single line across the top of the page. Gradients are used at most once, if at all; the line chart's area uses a flat tint. A list that scrolls fades its own foot while there's more below, which is a mask on the list's edge, not a gradient fill. Table rows are divided by hairlines in a pale tint of Midnight.

In dark mode the page is `#04232E` and the panels and cards are black, with the same corners and no outline. The band stays Midnight. Dialogs, chart tooltips, the messages after an action and the card being dragged sit on Midnight (`raised`), because a shadow doesn't show on black. Table rows are divided by hairlines a little lighter than black. Behind a dialog the page is veiled in Midnight in light mode and in black in dark mode.

**Buttons.** Main action: Sea Green with Midnight text, in both modes. Other actions: the panel's color or transparent, with ink text. Delete: `alert-strong` with white text. Focus: a 2 px ring in `focus`, Cerulean in light mode and a lighter Cerulean in dark mode.

**Numbers and dates**

- Money always shows its currency: `$48,000` in tables, cards and headline figures, and `$480k` or `$1.2M` only on chart axes. Form fields say "Value (USD)".
- Percentages: `50%`.
- Dates: `Nov 27, 2026`. Times: `2:05 PM`. Follow-ups: "Due today", "Due in 3 days", "3 days overdue".

**Words.** Plain business English, short labels, no jargon, no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Save", "Cancel", "Delete", "Mark done", "Sign in", "Sign out". Messages after an action are short: "Contact saved", "Deal deleted". People are named as 3.14 says: their full name, or their email address.

## 4.7 Screens

**Chosen mockup: mockup 3, "Midnight band", for both the dashboard and the pipeline.** It's in `docs/mockups/mockup-3.html`, with the screenshots `mockup-3-dashboard.png` and `mockup-3-pipeline.png`. The app follows it, except where this section says otherwise. Mockups 1 and 2 are kept for reference.

What it brings:

- The headline figures sit in the dark band, the first thing on the page, and the white panels lift over it. The page reads as a dashboard straight away.
- One band carries the navigation and the page's own figures on every page, so the app has a strong, consistent frame, and the content below it stays light.
- It's the densest of the three: the dashboard shows the follow-ups and recent activity beside the bar chart, without scrolling far.
- On the pipeline, the band shows how the open pipeline splits across the stages before you look at a single card, and the compact cards keep all six columns readable at 1280 pixels.

**Layout**

- A Midnight band runs across the top of every page, at full width with no outline. It holds:
  - the navigation: the Sea Green logo mark and the Accountable wordmark, then the five sections as tabs in the order Dashboard, Organizations, Contacts, Deals, Pipeline. The active tab is Sea Green text on a light Sea Green tint. The Dashboard tab shows the overdue count;
  - on the right, the search field (3.16), today's date in JetBrains Mono, the "Add deal" button and the menu button (3.15);
  - the page's title in white, with an accent line in Instrument Serif beside it;
  - the page's own figures, in Sea Mist.
- The page's white panels (black in dark mode) start inside the band and overlap its bottom edge by about 70 pixels.
- Text in the band is Sea Mist. Good news is Sea Green, and alerts are `alert-on-dark`.
- The content is 24 pixels from the sides and at most 1440 pixels wide.
- Tables, record pages and forms keep the same band, with the page's title and its main button in it.
- **The search field** is up to 200 pixels wide, and the first thing in the band to narrow when it's short of room, so the date stays on one line and the buttons keep their size: in a 1280-pixel window with a scrollbar it's about 150 pixels. 240 didn't fit beside the band's other controls. The band's items are 24 pixels apart, and those on its right 12 pixels apart. in `band-field` with 10-pixel corners and no outline, with a Lucide search icon and Sea Mist text. Its matches open under it on `raised`, 400 pixels wide, with 12-pixel corners and the lifted shadow, over the panels. Group headings are 12 px, 500, in `ink-muted`. Each match has its name in 14 px `ink` and its organization (and stage, for a deal) in 12 px `ink-muted`. The highlighted match has the hover background. "See all 12 contacts" is in `primary-text`, and is one of the choices the arrow keys go through.
- **The menu button** is a 32-pixel circle in `band-field`, with the initials in Sea Mist, and `band-field-hover` on hover and while the menu is open. The menu opens under it on `raised`, 240 pixels wide, with 12-pixel corners and the lifted shadow, lined up with the button's right edge. At the top are the person's name in 14 px, 600 and their email in 12 px `ink-muted`, then a hairline, then "Theme" in 12 px, 500, `ink-muted`, then Light, Dark and System, each with its Lucide icon (sun, moon, monitor) and a tick beside the chosen one, then a hairline and "Sign out" with its icon.

**Dashboard**

```
Midnight band
  [A] Accountable   Dashboard (4)  Organizations  Contacts  Deals  Pipeline   [Search    ]  Fri, Nov 27, 2026  [+ Add deal]  (MI)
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
- The band has the search field and the menu button, which came after the mockup. It no longer has a dark mode button: the theme is in the menu.

**Dark mode** has no mockup. It's the same layout with the dark colors in 4.6, and the band is Midnight in both modes. Screenshots of the dashboard and the pipeline in both modes are in `docs/changes/dark-mode/`.

**Sign-in screen**

```
Midnight band
  [A] Accountable
  Sign in   Use the email your team added you with   (Instrument Serif)
One white panel, 400 pixels wide, centered, lifted over the band
  Email
  [                              ]
  Password
  [                              ]
  [            Sign in           ]
  No account, or forgot your password? Ask whoever looks after Accountable.
```

- The band has only the logo mark and the wordmark: no tabs, search, date, "Add deal" or menu.
- The fields are full width, in a single column, with their errors under them. "Sign in" is the main button, Sea Green with Midnight text, full width.
- A wrong email or password, or a failed sign-in, shows above the button in `alert-text` with an alert icon. "You're signed out." and "Your session has ended. Sign in again." show above the fields in `ink-muted`.
- The last line is 12 px, in `ink-muted`.

**Tables and record pages** as in 3.7 and 3.8, in white panels lifted over the band. Record pages put the record's details and linked records on the left and the timeline on the right. Who added the record and who changed it last sit under its details in 12 px `ink-muted`. On a timeline entry, who added it follows its time, in `ink-muted`: "2:05 PM by Maya Ito". In recent activity on the dashboard, it's a line of its own under what the entry is on.

**Dialogs.** Add and edit forms open in a dialog over the page, with the fields in a single column, Save and Cancel at the bottom, and errors under each field. Escape or Cancel closes without saving. Delete dialogs are as in 3.6.

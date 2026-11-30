# Spec: Pipeline

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What the board looks like is in 4.7, in `docs/specs/look-and-feel.md`. The stages, and what happens when a deal changes stage, are in `docs/specs/deals.md`.

## 3.9 Pipeline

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

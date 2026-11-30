# Spec: Deals

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What every record shares, such as how required fields are marked, deleting, the tables and the record pages, is in `docs/specs/records.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**7. Small rules:**
- Organization names are unique, ignoring capital letters.
- Won and Lost deals always have 100% and 0%. Probability can only be set by hand on the four open stages.
- A Won or Lost deal's close date can't be in the future.
- In the deal form, choosing a stage fills in its probability, and choosing Won or Lost fills in today's date. Both can be changed before saving.
- Changing a deal's organization in the form clears its main contact.

## 3.1 Records: Deal

| Field | Rules |
|---|---|
| Name * | Up to 200 characters, for example "Platform subscription, 3 years". |
| Organization * | One of the existing organizations. |
| Main contact * | One of that organization's contacts. The picker only offers them. If the organization has no contacts, the form says "Add a contact to this organization first." |
| Stage * | New, Qualified, Proposal, Negotiation, Won or Lost. Starts at New, or at the column's stage when added from the pipeline. |
| Value * | Whole US dollars, from $0 to $100,000,000. |
| Probability * | A whole percentage from 0 to 100. Takes the stage's usual probability. Can be changed by hand on open stages only. |
| Close date * | The expected close date while the deal is open, and the actual one once it's Won or Lost. Starts 30 days from today, or today for a deal added as Won or Lost. |

## 3.2 Stages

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
- **Today** is the date in the team's time zone (decision 14), the same for everyone, wherever the server or their own computer is.

## 3.3 When a deal changes stage

The same rules apply however the stage changes: by dragging a card, with the stage selector on the deal's page, or in the deal form.

1. **Probability.** The deal takes the new stage's usual probability. If the deal form sends a probability in the same save, that one is used instead, except on Won (always 100%) and Lost (always 0%). A probability set by hand is kept until the stage changes.
2. **Close date.** Moving to Won or Lost sets the close date to today, unless the deal form sends another date in the same save. Moving from Won to Lost, or Lost to Won, sets it to today again. Reopening a deal (moving it from Won or Lost to an open stage) leaves the close date as it is. A Won or Lost deal can still be edited.
3. **Customer.** Moving to Won makes the main contact a Customer if they aren't one already. Nothing ever moves a contact's status back by itself; otherwise status is set by hand. The app says so: "Marked as won. Dana Whitfield is now a customer."
4. **Timeline entry.** A stage-change entry is added to the deal: "Moved from Proposal to Negotiation", dated now. It shows in the deal's timeline, in the timelines that include it (3.4) and in the dashboard's recent activity.
5. **Place on the board.** A card dragged to a column stays where it was dropped. A deal whose stage changes in the deal form goes to the top of its new column.

All of a change's effects are saved together, or not at all.

## 3.8 Record pages: Deal

- **Deal:** name, stage, value, probability, expected revenue and close date, with the Late pill if it's late; its organization and main contact as links; a stage selector showing the six stages in order, which changes the stage when clicked; a "Log activity" button; and its timeline.

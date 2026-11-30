# Spec: Activities

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What every record shares, such as how required fields are marked, deleting, the tables and the record pages, is in `docs/specs/records.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**4. Changing a deal's main contact** moves the deal's history to the new contact's timeline, because a contact's timeline includes the deals where they're the main contact now. Activities logged on the old contact directly stay with them.

**5. Stage-change entries can't be edited or deleted.** They're the record of what happened, and the sales funnel uses them to know how far a lost deal got. They're deleted with their deal and counted among its activities in the delete dialog.

## 3.1 Records: Activity

| Field | Rules |
|---|---|
| Type * | Note, Call or Email. An email activity is a record of an email; Accountable doesn't send email. |
| Relates to * | Exactly one contact or one deal: the record it was logged on. It can't be changed afterwards. |
| Description * | Free text, several lines. |
| When * | Date and time. Starts at now. Can be in the past or the future. |
| Follow-up date | Optional. |
| Done | Only shown when there is a follow-up date. Starts unticked. |

There's also a fifth kind of activity, the stage-change entry, which only the app creates (3.3).

## 3.4 Timelines

- **A deal's timeline:** its activities and its stage-change entries.
- **A contact's timeline:** the activities logged on them, and everything in the timelines of the deals where they are the main contact now (decision 4).
- **An organization's timeline:** everything in the timelines of its contacts and its deals, each entry shown once.

Every timeline is newest first, by its When date and time, grouped under day headings ("Today", "Yesterday", "Nov 20, 2026"). Each entry shows its type, its description, its date and time, who added it (3.14), and its follow-up if it has one: "Due Dec 2", "3 days overdue" or "Done". On a stage-change entry, who added it is the person who moved the deal. On a contact's or an organization's timeline, each entry also says what it's on: "on Platform subscription, 3 years" or "with Dana Whitfield", as a link.

Each activity has Edit and Delete, wherever it shows. Stage-change entries have neither (decision 5).

## 3.5 Follow-ups

- An activity with a follow-up date that isn't done is a follow-up.
- Every follow-up shows on the dashboard until it's marked done, however far ahead its date is. It's **overdue** if its date is before today, **due today** on its date and **coming up** after that.
- A follow-up can be marked done from the dashboard or from any timeline, and unmarked from a timeline. Once done, it leaves the dashboard.
- The Dashboard item in the navigation shows how many follow-ups are overdue, when there are any.

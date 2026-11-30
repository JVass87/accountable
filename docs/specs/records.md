# Spec: Records

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

## 3.1 Records

Required fields are marked with *. Every record also has a created and an updated time, kept by the backend.

Each record's fields are in its own file: `docs/specs/organizations.md`, `docs/specs/contacts.md`, `docs/specs/deals.md` and `docs/specs/activities.md`.

## 3.6 Deleting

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

## 3.7 Tables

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

## 3.8 Record pages

Each record has its own page. Each page has Edit and Delete at the top, and shows the records it's linked to as compact lists, without search or sorting.

Each record's page is in its own file: `docs/specs/organizations.md`, `docs/specs/contacts.md` and `docs/specs/deals.md`.

Opening a record that no longer exists shows "This deal doesn't exist any more." with a link back to its table.

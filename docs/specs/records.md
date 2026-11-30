# Spec: Records

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**13. Search runs in the browser.** The search field in the band searches the same organizations, contacts and deals lists the tables load, and matches the way the tables' search does. The database plays no part, so it gives the same answers on PostgreSQL and SQLite, and every list is already small enough to send whole (4.3).

## 3.1 Records

Required fields are marked with *. Every record also has a created and an updated time, and who added it and who changed it last, kept by the backend from the signed-in person (3.14).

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

Under the record's details, each page says who added it and when, and who changed it last and when: "Added by Maya Ito on Nov 20, 2026. Last changed by Leo Martins on Nov 27, 2026." The second sentence is left out until the record has been changed.

Each record's page is in its own file: `docs/specs/organizations.md`, `docs/specs/contacts.md` and `docs/specs/deals.md`.

Opening a record that no longer exists shows "This deal doesn't exist any more." with a link back to its table.

## 3.16 Search

- A search field sits in the band on every page, named "Search organizations, contacts and deals", with "Search" as its placeholder.
- Matches show under it as you type, from the first character: the organizations, contacts and deals whose name contains what's typed, ignoring capital letters. They're in three groups, Organizations, Contacts and Deals, each sorted by name, with at most five in each. Each contact shows its organization, and each deal shows its organization and stage. A group with nothing in it is left out.
- A group with more than five matches ends with "See all 12 contacts", which opens that section's table, searched for the same text (3.7). The table's search covers every text column, so it can show a few more rows.
- When nothing matches: "No matches for "acme"."
- Clicking a match, or choosing it with the Up and Down arrows and Enter, opens its page and empties the field. Escape closes the matches, and a second Escape empties the field.
- The lists are fetched again each time the field gets the focus, so a record a teammate has just added can be found (decision 13).
- Screen readers hear the field as a combo box with a list of matches, and how many there are.

# Spec: Contacts

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What every record shares, such as how required fields are marked, deleting, the tables and the record pages, is in `docs/specs/records.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**3. Moving a contact to another organization** is blocked while they are the main contact on a deal, the same way deleting is. The dialog lists the deals, so each one can be given another main contact first.

## 3.1 Records: Contact

| Field | Rules |
|---|---|
| Name * | One field for the full name. Up to 200 characters. |
| Organization * | One of the existing organizations. |
| Email | Optional. Must look like an email address. Shown as a `mailto:` link. |
| Phone | Optional free text. |
| Job title | Optional. |
| Status * | Lead, Qualified or Customer. New contacts start as Lead. A lead is a contact with the Lead status, so there's no separate list of leads. |

A contact can't move to another organization while they are the main contact on a deal (decision 3).

## 3.8 Record pages: Contact

- **Contact:** name, status, job title, organization (a link), email and phone; the deals where they're the main contact, with an "Add deal" button that fills in the organization and contact; a "Log activity" button; and their timeline.

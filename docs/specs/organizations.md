# Spec: Organizations

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What every record shares, such as how required fields are marked, deleting, the tables and the record pages, is in `docs/specs/records.md`.

## Decisions

These choices shape the rest of the spec, and its sections follow them. `docs/spec.md` lists the others.

**6. No Log activity button on an organization's page.** Activities are logged on a contact or a deal, which is one click away on the same page.

## 3.1 Records: Organization

| Field | Rules |
|---|---|
| Name * | Unique, ignoring capital letters. Up to 200 characters. |
| Website | Optional. `https://` is added if no scheme is typed. Shown as a link that opens in a new tab. |
| Industry | Optional free text. The field suggests the industries already in use. |
| Notes | Optional, several lines. |

## 3.8 Record pages: Organization

- **Organization:** name, industry, website and notes; figures for open pipeline, expected revenue and revenue won; its contacts with an "Add contact" button; its deals with an "Add deal" button; and its timeline. Adding from here fills in the organization.

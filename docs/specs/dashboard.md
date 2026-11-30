# Spec: Dashboard

Part of the spec. Read `docs/spec.md` first: it summarizes the whole product, and its index says which file holds each numbered section and decision.

What the dashboard looks like is in 4.7, in `docs/specs/look-and-feel.md`.

## 3.10 Dashboard

The dashboard is the landing page. All money is in US dollars, and months are calendar months.

**Four headline figures**

| Figure | Definition | Second line |
|---|---|---|
| Revenue won this month | Total value of deals Won with a close date this month | Last month's figure |
| Open pipeline | Total value of open deals | How many open deals, and how many of them are late |
| Expected revenue | Total expected revenue of open deals | Share of the open pipeline, as a percentage |
| Win rate | Deals Won divided by deals Won or Lost, among those with a close date in the last 90 days | "8 won of 11 closed" |

**Charts**

- **Line chart, "Revenue won":** total value of deals Won, by month of close date, for the last 12 months including this one. Months with nothing show $0.
- **Bar chart, "Deals won and lost":** the number of deals Won and the number Lost, by month of close date, stacked in one bar per month with Won at the bottom, for the same 12 months.
- **Sales funnel:** how much value reached each stage, in five steps from New to Won. A deal counts at a step if it has reached that stage or a later one. A Won deal has reached every stage. An open or Lost deal has reached the furthest open stage it has ever been at, taken from its current stage and its stage-change entries. Each step shows its total value, its number of deals and the share of the previous step's value that reached it.

**Lists**

- **Follow-ups:** every follow-up (3.5), in three groups, Overdue, Today and Coming up, each sorted by date. Each shows its description, its date, what it's on (a link) and a box to mark it done.
- **Recent activity:** the 10 newest entries across all records, logged activities and stage changes alike, whose When is now or earlier. Each shows its type, its description, what it's on (a link), who added it (3.14) and how long ago it was.

The dashboard's figures come from the backend, so the unit tests can check them against known data. They cover the whole team's records, and this month, the last 90 days and today are the team's, in its time zone (decision 14). After any change, such as a deal marked won or a new follow-up, the next visit to the dashboard shows the new figures, whoever made the change.

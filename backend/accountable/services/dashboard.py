"""Every figure on the dashboard (spec 3.10), each in its own function."""

from calendar import monthrange
from collections.abc import Sequence
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, Row, and_, func, select

from ..stages import OPEN_STAGES
from ..tables import activities, deals
from .activities import list_activities

FUNNEL_STAGES = ("new", "qualified", "proposal", "negotiation", "won")
WIN_RATE_DAYS = 90
RECENT_ACTIVITY = 10


# ---------- Months ----------


def month_start(day: date) -> date:
    return day.replace(day=1)


def add_months(day: date, months: int) -> date:
    """The first of the month `months` after (or before) `day`'s month."""
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def month_end(first: date) -> date:
    return first.replace(day=monthrange(first.year, first.month)[1])


def last_12_months(today: date) -> list[date]:
    """The first day of each of the last 12 months, oldest first, this month last."""
    this_month = month_start(today)
    return [add_months(this_month, n) for n in range(-11, 1)]


# ---------- Headline figures ----------


def _won_between(conn: Connection, start: date, end: date) -> tuple[int, int]:
    """Total value and number of deals Won with a close date from `start` to `end`."""
    row = conn.execute(
        select(func.coalesce(func.sum(deals.c.value_usd), 0), func.count()).where(
            deals.c.stage == "won", deals.c.close_date >= start, deals.c.close_date <= end
        )
    ).one()
    return int(row[0]), int(row[1])


def revenue_won_this_month(conn: Connection, today: date) -> tuple[int, int]:
    first = month_start(today)
    return _won_between(conn, first, month_end(first))


def revenue_won_last_month(conn: Connection, today: date) -> int:
    first = add_months(today, -1)
    return _won_between(conn, first, month_end(first))[0]


def open_pipeline(conn: Connection, today: date) -> dict[str, Any]:
    """Total value of open deals, how many there are, and how many are late."""
    rows = conn.execute(
        select(deals.c.value_usd, deals.c.probability, deals.c.close_date).where(deals.c.stage.in_(OPEN_STAGES))
    ).all()
    total = sum(r.value_usd for r in rows)
    expected = sum(r.value_usd * r.probability / 100 for r in rows)
    return {
        "open_pipeline": total,
        "open_deal_count": len(rows),
        "late_deal_count": sum(1 for r in rows if r.close_date < today),
        "expected_revenue": expected,
        "expected_share": expected / total if total else None,
    }


def win_rate(conn: Connection, today: date) -> dict[str, Any]:
    """Won divided by Won or Lost, among deals with a close date in the last 90 days."""
    since = today - timedelta(days=WIN_RATE_DAYS)
    rows = conn.execute(
        select(deals.c.stage, func.count())
        .where(deals.c.stage.in_(("won", "lost")), deals.c.close_date >= since, deals.c.close_date <= today)
        .group_by(deals.c.stage)
    ).all()
    counts = {stage: n for stage, n in rows}
    won, closed = counts.get("won", 0), counts.get("won", 0) + counts.get("lost", 0)
    return {"win_rate": won / closed if closed else None, "win_rate_won": won, "win_rate_closed": closed}


def headline(conn: Connection, today: date) -> dict[str, Any]:
    this_month, deals_this_month = revenue_won_this_month(conn, today)
    return {
        "revenue_won_this_month": this_month,
        "deals_won_this_month": deals_this_month,
        "revenue_won_last_month": revenue_won_last_month(conn, today),
        **open_pipeline(conn, today),
        **win_rate(conn, today),
    }


# ---------- Charts ----------


def _closed_in_last_12_months(conn: Connection, today: date) -> Sequence[Row[Any, Any, Any]]:
    start = last_12_months(today)[0]
    return conn.execute(
        select(deals.c.stage, deals.c.value_usd, deals.c.close_date).where(
            deals.c.stage.in_(("won", "lost")),
            deals.c.close_date >= start,
            deals.c.close_date <= month_end(month_start(today)),
        )
    ).all()


def revenue_by_month(conn: Connection, today: date) -> list[dict[str, Any]]:
    """Total value Won by month of close date, 12 entries, oldest first, with zeros."""
    totals = {m.strftime("%Y-%m"): 0 for m in last_12_months(today)}
    for row in _closed_in_last_12_months(conn, today):
        if row.stage == "won":
            totals[row.close_date.strftime("%Y-%m")] += row.value_usd
    return [{"month": month, "value": value} for month, value in totals.items()]


def deals_by_month(conn: Connection, today: date) -> list[dict[str, Any]]:
    """The number of deals Won and Lost by month of close date, 12 entries, oldest first."""
    counts = {m.strftime("%Y-%m"): {"won": 0, "lost": 0} for m in last_12_months(today)}
    for row in _closed_in_last_12_months(conn, today):
        counts[row.close_date.strftime("%Y-%m")][row.stage] += 1
    return [{"month": month, **c} for month, c in counts.items()]


def furthest_stages(conn: Connection) -> dict[int, tuple[int, int]]:
    """For each deal, (its value, the furthest funnel step it has reached).

    A Won deal has reached every step. An open or Lost deal has reached the furthest
    open stage it has ever been at, from its current stage and its stage-change entries.
    """
    reached: dict[int, tuple[int, int]] = {}
    for deal in conn.execute(select(deals.c.id, deals.c.stage, deals.c.value_usd)):
        if deal.stage == "won":
            step = FUNNEL_STAGES.index("won")
        elif deal.stage in OPEN_STAGES:
            step = OPEN_STAGES.index(deal.stage)
        else:
            step = 0
        reached[deal.id] = (deal.value_usd, step)

    entries = select(activities.c.deal_id, activities.c.from_stage, activities.c.to_stage).where(
        activities.c.kind == "stage_change"
    )
    for entry in conn.execute(entries):
        value, step = reached[entry.deal_id]
        if step == FUNNEL_STAGES.index("won"):
            continue
        for stage in (entry.from_stage, entry.to_stage):
            if stage in OPEN_STAGES:
                step = max(step, OPEN_STAGES.index(stage))
        reached[entry.deal_id] = (value, step)
    return reached


def funnel(conn: Connection) -> list[dict[str, Any]]:
    """Five steps from New to Won: value and number of deals that reached each, and the share of the step before."""
    reached = furthest_stages(conn).values()
    steps: list[dict[str, Any]] = []
    for index, stage in enumerate(FUNNEL_STAGES):
        at_step = [value for value, step in reached if step >= index]
        value = sum(at_step)
        previous = steps[-1]["value"] if steps else None
        steps.append(
            {
                "stage": stage,
                "value": value,
                "deals": len(at_step),
                "share": value / previous if previous else None,
            }
        )
    return steps


# ---------- Lists ----------


def follow_ups(conn: Connection, today: date) -> dict[str, list[dict[str, Any]]]:
    """Every follow-up not done, in three groups, each sorted by date."""
    rows = list_activities(
        conn,
        activities.c.follow_up_date.is_not(None),
        activities.c.follow_up_done.is_(False),
        order=(activities.c.follow_up_date, activities.c.occurred_at, activities.c.id),
    )
    return {
        "overdue": [r for r in rows if r["follow_up_date"] < today],
        "today": [r for r in rows if r["follow_up_date"] == today],
        "upcoming": [r for r in rows if r["follow_up_date"] > today],
    }


def overdue_count(conn: Connection, today: date) -> int:
    return (
        conn.scalar(
            select(func.count()).where(
                and_(
                    activities.c.follow_up_date.is_not(None),
                    activities.c.follow_up_date < today,
                    activities.c.follow_up_done.is_(False),
                )
            )
        )
        or 0
    )


def recent_activity(conn: Connection, now: datetime) -> list[dict[str, Any]]:
    """The 10 newest entries whose When is now or earlier, logged and stage changes alike."""
    return list_activities(conn, activities.c.occurred_at <= now, limit=RECENT_ACTIVITY)


def dashboard(conn: Connection, today: date, now: datetime) -> dict[str, Any]:
    return {
        "today": today,
        "headline": headline(conn, today),
        "revenue_by_month": revenue_by_month(conn, today),
        "deals_by_month": deals_by_month(conn, today),
        "funnel": funnel(conn),
        "follow_ups": follow_ups(conn, today),
        "recent_activity": recent_activity(conn, now),
        "overdue_count": overdue_count(conn, today),
    }

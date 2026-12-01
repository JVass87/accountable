"""Every dashboard figure (spec 3.10) against a small dataset built in the test.

The same checks run on an ordinary day, the 1st and the last day of a month.
"""

import shutil
from datetime import UTC, date, datetime, timedelta
from functools import partial
from itertools import pairwise

import pytest
from accountable.services.dashboard import add_months, month_end
from accountable.stamp import Stamp
from accountable.tables import activities
from sqlalchemy import select

from .conftest import PERSON, Make, ServiceMake, make_client, ok, quick_engine

DAYS = [date(2026, 11, 27), date(2026, 12, 1), date(2026, 12, 31), date(2027, 3, 1)]


def build(make: Make | ServiceMake, today: date):
    """Five won, two lost and three open deals, and some follow-ups and activities."""
    this_month = today.replace(day=1)
    last_month_end = this_month - timedelta(days=1)
    eleven_months_ago = add_months(today, -11)
    twelve_months_ago_end = month_end(add_months(today, -12))

    # One contact for everything: no figure depends on who the deals are with, and it saves requests.
    contact = make.contact()
    deal = partial(make.deal, contact)
    deals = {
        "won_today": deal(stage="won", value_usd=10_000, close_date=today),
        "won_first": deal(stage="won", value_usd=20_000, close_date=this_month),
        "won_last_month": deal(stage="won", value_usd=5_000, close_date=last_month_end),
        "won_11_months": deal(stage="won", value_usd=7_000, close_date=eleven_months_ago),
        "won_12_months": deal(stage="won", value_usd=3_000, close_date=twelve_months_ago_end),
        "lost_from_proposal": deal(stage="proposal", value_usd=4_000),
        "lost_long_ago": deal(stage="lost", value_usd=6_000, close_date=today - timedelta(days=91)),
        "late": deal(stage="qualified", value_usd=50_000, close_date=today - timedelta(days=1)),
        "moved_back": deal(stage="negotiation", value_usd=100_000, close_date=today + timedelta(days=10)),
        "new": deal(stage="new", value_usd=1_000),
    }
    make.patch_deal(deals["lost_from_proposal"], stage="lost")
    make.patch_deal(deals["moved_back"], stage="proposal")

    follow_ups = {
        "overdue": make.activity(contact, follow_up_date=today - timedelta(days=2)),
        "today": make.activity(contact, follow_up_date=today),
        "later": make.activity(contact, follow_up_date=today + timedelta(days=5)),
        "sooner": make.activity(contact, follow_up_date=today + timedelta(days=1)),
        "done": make.activity(contact, follow_up_date=today - timedelta(days=1), follow_up_done=True),
    }
    return deals, follow_ups, contact


@pytest.fixture(scope="module", params=DAYS, ids=lambda d: d.isoformat())
def built(request, tmp_path_factory):
    """The known data for one day, built once for the module and kept in a file."""
    today = request.param
    path = tmp_path_factory.mktemp("dashboard") / "built.db"
    engine = quick_engine(path)
    with engine.begin() as conn:
        deals, follow_ups, contact = build(ServiceMake(conn, today, Stamp(noon(today), PERSON["id"])), today)
    engine.dispose()
    return today, path, deals, follow_ups, contact


@pytest.fixture
def setup(built, tmp_path):
    """A copy of the day's known data for each test, so a test that changes it changes only its own."""
    today, path, deals, follow_ups, contact = built
    copy = tmp_path / "test.db"
    shutil.copyfile(path, copy)
    engine = quick_engine(copy, schema=False)
    with make_client(engine, today, noon(today)) as client:
        yield today, client, Make(client), deals, follow_ups, contact, engine
    engine.dispose()


def noon(today: date) -> datetime:
    return datetime(today.year, today.month, today.day, 15, 0, tzinfo=UTC)


def test_headline_figures(setup):
    _, client, *_ = setup
    headline = ok(client.get("/api/dashboard"))["headline"]
    assert headline["revenue_won_this_month"] == 30_000
    assert headline["deals_won_this_month"] == 2
    assert headline["revenue_won_last_month"] == 5_000
    assert headline["open_pipeline"] == 151_000
    assert headline["open_deal_count"] == 3
    assert headline["late_deal_count"] == 1
    assert headline["expected_revenue"] == pytest.approx(50_000 * 0.2 + 100_000 * 0.5 + 1_000 * 0.05)
    assert headline["expected_share"] == pytest.approx(60_050 / 151_000)


def test_win_rate_over_90_days(setup):
    _, client, *_ = setup
    headline = ok(client.get("/api/dashboard"))["headline"]
    # Won today, on the 1st and last month; lost today. Older deals are left out.
    assert (headline["win_rate_won"], headline["win_rate_closed"]) == (3, 4)
    assert headline["win_rate"] == pytest.approx(0.75)


def test_twelve_months_of_revenue_with_zeros(setup):
    today, client, *_ = setup
    months = ok(client.get("/api/dashboard"))["revenue_by_month"]
    assert len(months) == 12
    assert months[0]["month"] == add_months(today, -11).strftime("%Y-%m")
    assert months[-1]["month"] == today.strftime("%Y-%m")
    assert months[-1]["value"] == 30_000
    assert months[-2]["value"] == 5_000
    assert months[0]["value"] == 7_000
    assert sum(m["value"] for m in months) == 42_000


def test_twelve_months_of_won_and_lost_counts(setup):
    today, client, *_ = setup
    months = {m["month"]: (m["won"], m["lost"]) for m in ok(client.get("/api/dashboard"))["deals_by_month"]}
    assert len(months) == 12
    assert months[today.strftime("%Y-%m")] == (2, 1)
    assert months[add_months(today, -1).strftime("%Y-%m")] == (1, 0)
    assert months[add_months(today, -11).strftime("%Y-%m")] == (1, 0)
    lost_long_ago = (today - timedelta(days=91)).strftime("%Y-%m")
    assert months[lost_long_ago][1] == 1
    assert sum(w for w, _ in months.values()) == 4
    assert sum(lost for _, lost in months.values()) == 2


def test_the_funnel(setup):
    _, client, *_ = setup
    funnel = ok(client.get("/api/dashboard"))["funnel"]
    won = 45_000
    # Every deal reaches New. The deal lost from Proposal reached Proposal; the deal
    # lost directly reached only New; the deal moved back still reached Negotiation.
    expected = [
        ("new", won + 4_000 + 6_000 + 50_000 + 100_000 + 1_000, 10),
        ("qualified", won + 4_000 + 50_000 + 100_000, 8),
        ("proposal", won + 4_000 + 100_000, 7),
        ("negotiation", won + 100_000, 6),
        ("won", won, 5),
    ]
    assert [(s["stage"], s["value"], s["deals"]) for s in funnel] == expected
    assert funnel[0]["share"] is None
    for previous, step in pairwise(funnel):
        assert step["share"] == pytest.approx(step["value"] / previous["value"])


def test_follow_ups_in_their_groups_with_done_ones_left_out(setup):
    _, client, _, _, follow_ups, *_ = setup
    groups = ok(client.get("/api/dashboard"))["follow_ups"]
    ids = {name: [a["id"] for a in group] for name, group in groups.items()}
    assert ids == {
        "overdue": [follow_ups["overdue"]["id"]],
        "today": [follow_ups["today"]["id"]],
        "upcoming": [follow_ups["sooner"]["id"], follow_ups["later"]["id"]],
    }


def test_the_overdue_count(setup):
    _, client, *_ = setup
    assert ok(client.get("/api/dashboard"))["overdue_count"] == 1


def test_the_10_newest_entries_with_future_ones_left_out(setup):
    today, client, make, _, _, contact, engine = setup
    for hours in range(1, 9):
        make.activity(
            contact, description=f"{hours} hours ago", occurred_at=f"{today.isoformat()}T{15 - hours:02d}:00:00Z"
        )
    future = make.activity(contact, description="Next week", occurred_at=(today + timedelta(days=7)).isoformat())

    recent = ok(client.get("/api/dashboard"))["recent_activity"]
    with engine.connect() as conn:
        rows = conn.execute(select(activities.c.id, activities.c.occurred_at)).all()
    past = [r for r in rows if r.id != future["id"]]
    newest = sorted(past, key=lambda r: (r.occurred_at, r.id), reverse=True)[:10]
    assert len(past) > 10
    assert [a["id"] for a in recent] == [r.id for r in newest]
    assert future["id"] not in {a["id"] for a in recent}


def test_the_figures_follow_a_win_and_a_new_follow_up(setup):
    today, client, make, deals, _, contact, _ = setup
    before = ok(client.get("/api/dashboard"))
    make.patch_deal(deals["late"], stage="won")
    make.activity(contact, follow_up_date=today + timedelta(days=2))
    after = ok(client.get("/api/dashboard"))
    assert after["headline"]["revenue_won_this_month"] == before["headline"]["revenue_won_this_month"] + 50_000
    assert after["headline"]["open_deal_count"] == 2
    assert len(after["follow_ups"]["upcoming"]) == 3

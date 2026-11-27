"""The sample data (spec 3.11), the reset command's question (spec 2), and seeding on start."""

from collections import Counter
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import pytest
from accountable import seed
from accountable.db import create_schema, make_engine
from accountable.main import create_app
from accountable.seed import load_sample_data
from accountable.stages import OPEN_STAGES
from accountable.tables import activities, contacts, deals, organizations
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from .conftest import make_client, ok

# The 27th, the 1st, the 15th, the 31st, and the 1st after a short February.
LOAD_DAYS = [date(2026, 11, 27), date(2026, 12, 1), date(2026, 12, 15), date(2026, 12, 31), date(2027, 3, 1)]


@pytest.fixture(params=LOAD_DAYS, ids=lambda d: d.isoformat())
def loaded(request, engine):
    today = request.param
    now = datetime(today.year, today.month, today.day, 15, 0, tzinfo=UTC)
    load_sample_data(engine, today, now)
    with engine.connect() as conn:
        data = {
            "today": today,
            "now": now,
            "organizations": [dict(r._mapping) for r in conn.execute(select(organizations))],
            "contacts": [dict(r._mapping) for r in conn.execute(select(contacts))],
            "deals": [dict(r._mapping) for r in conn.execute(select(deals))],
            "activities": [
                dict(r._mapping)
                for r in conn.execute(select(activities).order_by(activities.c.occurred_at, activities.c.id))
            ],
        }
    return data


def closed_within(data, stage, days):
    since = data["today"] - timedelta(days=days)
    return [d for d in data["deals"] if d["stage"] == stage and since <= d["close_date"] <= data["today"]]


# ---------- The counts of spec 3.11 ----------


def test_about_16_organizations_across_at_least_8_industries(loaded):
    assert 14 <= len(loaded["organizations"]) <= 18
    assert len({o["industry"] for o in loaded["organizations"]}) >= 8
    with_deals = {d["organization_id"] for d in loaded["deals"]}
    with_contacts = {c["organization_id"] for c in loaded["contacts"]}
    without_deals = with_contacts - with_deals
    assert 2 <= len(without_deals) <= 4


def test_about_48_contacts_at_every_status(loaded):
    people = loaded["contacts"]
    assert 44 <= len(people) <= 52
    per_org = Counter(c["organization_id"] for c in people)
    assert min(per_org.values()) >= 2 and max(per_org.values()) <= 5
    statuses = Counter(c["status"] for c in people)
    assert 0.40 <= statuses["lead"] / len(people) <= 0.50
    assert 0.20 <= statuses["qualified"] / len(people) <= 0.30
    assert 0.25 <= statuses["customer"] / len(people) <= 0.35


def test_every_stage_has_deals(loaded):
    stages = Counter(d["stage"] for d in loaded["deals"])
    assert all(stages[s] == 6 for s in OPEN_STAGES)
    assert 14 <= stages["won"] <= 18
    assert 6 <= stages["lost"] <= 10
    assert all(5_000 <= d["value_usd"] <= 250_000 for d in loaded["deals"])


def test_four_deals_are_late_and_the_rest_close_over_the_next_four_months(loaded):
    today = loaded["today"]
    open_deals = [d for d in loaded["deals"] if d["stage"] in OPEN_STAGES]
    assert len([d for d in open_deals if d["close_date"] < today]) == 4
    assert all(d["close_date"] <= today + timedelta(days=123) for d in open_deals)


def test_three_won_deals_in_the_last_30_days_and_at_least_one_this_month(loaded):
    today = loaded["today"]
    assert len(closed_within(loaded, "won", 30)) == 3
    this_month = [d for d in loaded["deals"] if d["stage"] == "won" and d["close_date"] >= today.replace(day=1)]
    assert len(this_month) >= 1


def test_won_and_lost_deals_are_spread_over_the_past_12_months(loaded):
    today = loaded["today"]
    closed = [d for d in loaded["deals"] if d["stage"] in ("won", "lost")]
    assert all(d["close_date"] <= today for d in closed)
    assert all(d["close_date"] > today - timedelta(days=366) for d in closed)


def test_two_lost_deals_in_the_last_30_days_lost_from_different_stages(loaded):
    recent = closed_within(loaded, "lost", 30)
    assert len(recent) == 2
    lost_from = {
        a["from_stage"]
        for a in loaded["activities"]
        if a["kind"] == "stage_change" and a["to_stage"] == "lost" and a["deal_id"] in {d["id"] for d in recent}
    }
    assert len(lost_from) == 2


def test_the_follow_ups(loaded):
    today = loaded["today"]
    follow_ups = [a for a in loaded["activities"] if a["follow_up_date"] is not None]
    pending = [a for a in follow_ups if not a["follow_up_done"]]
    assert len([a for a in pending if a["follow_up_date"] < today]) == 4
    assert len([a for a in pending if a["follow_up_date"] == today]) == 2
    upcoming = [a for a in pending if a["follow_up_date"] > today]
    assert len(upcoming) == 8
    assert all(a["follow_up_date"] <= today + timedelta(days=21) for a in upcoming)
    assert len([a for a in follow_ups if a["follow_up_done"]]) == 6


def test_every_won_deals_main_contact_is_a_customer(loaded):
    status = {c["id"]: c["status"] for c in loaded["contacts"]}
    assert all(status[d["contact_id"]] == "customer" for d in loaded["deals"] if d["stage"] == "won")


def test_every_main_contact_works_at_the_deals_organization(loaded):
    org_of = {c["id"]: c["organization_id"] for c in loaded["contacts"]}
    assert all(org_of[d["contact_id"]] == d["organization_id"] for d in loaded["deals"])


def test_every_deals_history_matches_its_stage(loaded):
    entries: dict[int, list] = {}
    for a in loaded["activities"]:
        if a["kind"] == "stage_change":
            entries.setdefault(a["deal_id"], []).append(a)
    for deal in loaded["deals"]:
        history = entries.get(deal["id"], [])
        if deal["stage"] == "new":
            assert history == []
            continue
        assert history[0]["from_stage"] == "new"
        for before, after in pairwise(history):
            assert after["from_stage"] == before["to_stage"]
            assert after["occurred_at"] > before["occurred_at"]
        assert history[-1]["to_stage"] == deal["stage"]
        if deal["stage"] in ("won", "lost"):
            assert history[-1]["occurred_at"].date() in (deal["close_date"], deal["close_date"] - timedelta(days=1))


def test_some_probabilities_are_set_by_hand(loaded):
    usual = {"new": 5, "qualified": 20, "proposal": 50, "negotiation": 80, "won": 100, "lost": 0}
    by_hand = [d for d in loaded["deals"] if d["probability"] != usual[d["stage"]]]
    assert 2 <= len(by_hand) <= 6
    assert all(d["stage"] in OPEN_STAGES for d in by_hand)


def test_activities_are_in_the_past_and_logged_ones_in_the_last_90_days(loaded):
    now, today = loaded["now"], loaded["today"]
    assert all(a["occurred_at"] <= now for a in loaded["activities"])
    logged = [a for a in loaded["activities"] if a["kind"] != "stage_change"]
    assert all(a["occurred_at"].date() >= today - timedelta(days=91) for a in logged)
    assert {a["kind"] for a in logged} == {"note", "call", "email"}
    assert 160 <= len(loaded["activities"]) <= 230


def test_every_organization_has_a_timeline(loaded, engine):
    with make_client(engine, loaded["today"], loaded["now"]) as client:
        for organization in loaded["organizations"]:
            assert ok(client.get(f"/api/organizations/{organization['id']}/timeline"))


def test_loading_twice_gives_the_same_records(engine):
    today, now = date(2026, 11, 27), datetime(2026, 11, 27, 15, 0, tzinfo=UTC)

    def snapshot():
        with engine.connect() as conn:
            return [
                [tuple(r) for r in conn.execute(select(t).order_by(t.c.id))]
                for t in (organizations, contacts, deals, activities)
            ]

    load_sample_data(engine, today, now)
    first = snapshot()
    load_sample_data(engine, today, now)
    assert snapshot() == first


# ---------- The reset command ----------


@pytest.fixture
def seed_db(tmp_path, monkeypatch):
    """A database at ACCOUNTABLE_DB with one record of the user's own."""
    path = tmp_path / "user.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    engine = make_engine(path)
    create_schema(engine)
    with engine.begin() as conn:
        now = datetime.now(UTC)
        conn.execute(organizations.insert().values(name="My own company", created_at=now, updated_at=now))
    yield engine
    engine.dispose()


def organization_names(engine):
    with engine.connect() as conn:
        return set(conn.scalars(select(organizations.c.name)))


@pytest.mark.parametrize("answer", ["y", "YES", "", "no", " yes", "yes please"])
def test_anything_but_yes_cancels_and_changes_nothing(seed_db, monkeypatch, capsys, answer):
    monkeypatch.setattr("builtins.input", lambda prompt: print(prompt, end="") or answer)
    assert seed.main([]) == 0
    out = capsys.readouterr().out
    assert "This replaces every change you've made with the sample data. Type yes to continue:" in out
    assert "Cancelled. Nothing was changed." in out
    assert organization_names(seed_db) == {"My own company"}


def test_no_answer_at_all_cancels(seed_db, monkeypatch, capsys):
    def no_input(_prompt):
        raise EOFError

    monkeypatch.setattr("builtins.input", no_input)
    seed.main([])
    assert "Cancelled" in capsys.readouterr().out
    assert organization_names(seed_db) == {"My own company"}


def test_yes_goes_ahead(seed_db, monkeypatch, capsys):
    monkeypatch.setattr("builtins.input", lambda _prompt: "yes")
    assert seed.main([]) == 0
    assert "Done." in capsys.readouterr().out
    names = organization_names(seed_db)
    assert "My own company" not in names
    assert "Larkspur Learning" in names


def test_dash_dash_yes_skips_the_question(seed_db, monkeypatch):
    def no_question(_prompt):
        raise AssertionError("asked a question")

    monkeypatch.setattr("builtins.input", no_question)
    assert seed.main(["--yes"]) == 0
    assert "Larkspur Learning" in organization_names(seed_db)


def test_the_seed_creates_a_database_that_doesnt_exist_yet(tmp_path, monkeypatch):
    path = tmp_path / "new" / "accountable.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    assert seed.main(["--yes"]) == 0
    engine = make_engine(path)
    assert "Larkspur Learning" in organization_names(engine)
    engine.dispose()


# ---------- Startup ----------


def test_a_new_database_is_seeded_on_start(tmp_path):
    engine = make_engine(tmp_path / "fresh.db")
    with TestClient(create_app(engine)) as client:
        assert len(ok(client.get("/api/organizations"))) >= 14
    engine.dispose()


def test_a_database_with_tables_but_no_records_isnt_seeded(engine):
    with TestClient(create_app(engine)) as client:
        assert ok(client.get("/api/organizations")) == []


def test_the_testing_reset_reloads_the_sample_data(engine, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    with make_client(engine) as client:
        assert ok(client.get("/api/organizations")) == []
        assert client.post("/api/testing/reset").status_code == 204
        assert len(ok(client.get("/api/deals"))) == 48
        with engine.connect() as conn:
            assert conn.scalar(select(func.count()).select_from(activities)) > 100

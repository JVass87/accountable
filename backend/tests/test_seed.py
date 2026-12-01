"""The sample data (spec 3.11), its made-up teammates (decision 11), and the reset command (spec 2)."""

from collections import Counter
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import pytest
from accountable import seed
from accountable.db import make_engine
from accountable.sample_data import TEAMMATES
from accountable.seed import load_sample_data
from accountable.services.timelines import organization_timeline
from accountable.stages import OPEN_STAGES
from accountable.tables import activities, contacts, deals, organizations, users
from sqlalchemy import func, select

from .conftest import NOW, PERSON, make_client, ok, quick_engine

# The 27th, the 1st, the 15th, the 31st, and the 1st after a short February.
LOAD_DAYS = [date(2026, 11, 27), date(2026, 12, 1), date(2026, 12, 15), date(2026, 12, 31), date(2027, 3, 1)]


@pytest.fixture(scope="module", params=LOAD_DAYS, ids=lambda d: d.isoformat())
def loaded(request, tmp_path_factory):
    """The sample data loaded on one day, once for the module: these tests only read it."""
    today = request.param
    now = datetime(today.year, today.month, today.day, 15, 0, tzinfo=UTC)
    engine = quick_engine(tmp_path_factory.mktemp("seed") / "sample.db")
    with engine.begin() as conn:
        load_sample_data(conn, today, now)
    with engine.connect() as conn:
        data = {
            "engine": engine,
            "today": today,
            "now": now,
            "users": [dict(r._mapping) for r in conn.execute(select(users))],
            "organizations": [dict(r._mapping) for r in conn.execute(select(organizations))],
            "contacts": [dict(r._mapping) for r in conn.execute(select(contacts))],
            "deals": [dict(r._mapping) for r in conn.execute(select(deals))],
            "activities": [
                dict(r._mapping)
                for r in conn.execute(select(activities).order_by(activities.c.occurred_at, activities.c.id))
            ],
        }
    yield data
    engine.dispose()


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


def test_every_organization_has_a_timeline(loaded):
    # Straight from the service: the API's part is tested elsewhere, and 17 requests a day are slow.
    with loaded["engine"].connect() as conn:
        for organization in loaded["organizations"]:
            assert organization_timeline(conn, organization["id"])


def test_loading_twice_gives_the_same_records(engine):
    today, now = date(2026, 11, 27), datetime(2026, 11, 27, 15, 0, tzinfo=UTC)

    def snapshot():
        with engine.connect() as conn:
            return [
                [tuple(r) for r in conn.execute(select(t).order_by(t.c.id))]
                for t in (organizations, contacts, deals, activities)
            ]

    for _ in range(2):
        with engine.begin() as conn:
            load_sample_data(conn, today, now)
        if _ == 0:
            first = snapshot()
    assert snapshot() == first


# ---------- Who added and changed each record (decision 11) ----------


def records(data):
    return [*data["organizations"], *data["contacts"], *data["deals"], *data["activities"]]


def test_the_three_made_up_teammates(loaded):
    assert {(u["email"], u["full_name"]) for u in loaded["users"]} == {
        ("maya.ito@example.com", "Maya Ito"),
        ("jordan.hayes@example.com", "Jordan Hayes"),
        ("leo.martins@example.com", "Leo Martins"),
    }


def test_every_record_was_added_and_last_changed_by_a_teammate(loaded):
    teammates = {t.id for t in TEAMMATES}
    for record in records(loaded):
        assert record["created_by"] in teammates and record["updated_by"] in teammates
        assert record["created_at"] <= record["updated_at"] <= loaded["now"]


def test_each_teammate_added_some_of_every_kind_of_record(loaded):
    for kind in ("organizations", "contacts", "deals", "activities"):
        assert {r["created_by"] for r in loaded[kind]} == {t.id for t in TEAMMATES}


def test_some_records_were_last_changed_by_someone_else(loaded):
    for kind in ("organizations", "contacts"):
        changed = [r for r in loaded[kind] if r["updated_by"] != r["created_by"]]
        assert changed and all(r["updated_at"] > r["created_at"] for r in changed)


def test_a_deals_stage_changes_are_all_by_whoever_added_it(loaded):
    added_by = {d["id"]: d["created_by"] for d in loaded["deals"]}
    for entry in loaded["activities"]:
        if entry["kind"] == "stage_change":
            assert entry["created_by"] == entry["updated_by"] == added_by[entry["deal_id"]]


def test_loading_leaves_people_alone(engine):
    with make_client(engine) as client:
        ok(client.get("/api/me"))
    with engine.begin() as conn:
        load_sample_data(conn, date(2026, 11, 27), NOW)
        assert PERSON["id"] in set(conn.scalars(select(users.c.id)))


# ---------- The reset command ----------


@pytest.fixture
def seed_db(tmp_path, monkeypatch):
    """A test-mode database at ACCOUNTABLE_DB with one record of the tests' own."""
    path = tmp_path / "e2e.db"
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    engine = quick_engine(path)
    with make_client(engine) as client:
        ok(client.post("/api/organizations", json={"name": "My own company"}), 201)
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
    assert f"This replaces the test data in {seed_db.url.database} with the sample data. Type yes to continue:" in out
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


def test_the_question_names_the_test_file_from_the_repo(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DB", raising=False)
    assert seed.question(seed.db_path()) == (
        "This replaces the test data in data/e2e.db with the sample data. Type yes to continue: "
    )


def test_outside_test_mode_it_refuses_and_changes_nothing(seed_db, monkeypatch, capsys):
    monkeypatch.delenv("ACCOUNTABLE_TESTING")
    monkeypatch.setattr("builtins.input", lambda _prompt: "yes")
    assert seed.main(["--yes"]) == 1
    assert capsys.readouterr().out.strip() == (
        "npm run seed resets only the test data, with ACCOUNTABLE_TESTING=1. "
        "It never replaces your team's data on Supabase."
    )
    assert organization_names(seed_db) == {"My own company"}


def test_the_seed_creates_a_database_that_doesnt_exist_yet(tmp_path, monkeypatch):
    path = tmp_path / "new" / "e2e.db"
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    assert seed.main(["--yes"]) == 0
    engine = make_engine(path)
    assert "Larkspur Learning" in organization_names(engine)
    engine.dispose()


# ---------- The test reset ----------


def test_the_testing_reset_reloads_the_sample_data(engine, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    with make_client(engine) as client:
        assert ok(client.get("/api/organizations")) == []
        assert client.post("/api/testing/reset").status_code == 204
        assert len(ok(client.get("/api/deals"))) == 48
        with engine.connect() as conn:
            assert conn.scalar(select(func.count()).select_from(activities)) > 100

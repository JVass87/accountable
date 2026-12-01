"""The board and moving cards on it (spec 3.9 and 4.3)."""

from accountable.tables import deals
from sqlalchemy import ClauseElement, event, select
from sqlalchemy.dialects import postgresql

from .conftest import days, ok


def board(client):
    return {col["stage"]: [d["id"] for d in col["deals"]] for col in ok(client.get("/api/pipeline"))["columns"]}


def move(client, deal, stage, before=None):
    return client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": stage, "before_deal_id": before["id"] if before else None}
    )


def positions(engine, stage):
    query = select(deals.c.id, deals.c.board_position).where(deals.c.stage == stage).order_by(deals.c.board_position)
    with engine.connect() as conn:
        return [tuple(row) for row in conn.execute(query)]


def column(make, stage, n):
    """n deals at `stage`, returned top to bottom (each new deal goes to the top).

    They share one contact, as nothing here depends on who a deal is with, which saves requests.
    """
    contact = make.contact()
    made = [make.deal(contact, stage=stage) for _ in range(n)]
    return list(reversed(made))


def test_columns_come_in_pipeline_order(client):
    stages = [col["stage"] for col in ok(client.get("/api/pipeline"))["columns"]]
    assert stages == ["new", "qualified", "proposal", "negotiation", "won", "lost"]


def test_won_and_lost_show_only_deals_closed_in_the_last_30_days(client, make):
    won_30 = make.deal(stage="won", close_date=days(-30))
    won_31 = make.deal(stage="won", close_date=days(-31))
    lost_30 = make.deal(stage="lost", close_date=days(-30))
    lost_31 = make.deal(stage="lost", close_date=days(-31))
    old_open = make.deal(stage="proposal", close_date=days(-200))
    shown = board(client)
    assert won_30["id"] in shown["won"] and won_31["id"] not in shown["won"]
    assert lost_30["id"] in shown["lost"] and lost_31["id"] not in shown["lost"]
    assert old_open["id"] in shown["proposal"]
    assert {d["id"] for d in ok(client.get("/api/deals"))} >= {won_31["id"], lost_31["id"]}


def test_moving_above_a_card(client, make):
    a, b, c = column(make, "qualified", 3)
    moving = make.deal(stage="new")
    ok(move(client, moving, "qualified", before=b))
    assert board(client)["qualified"] == [a["id"], moving["id"], b["id"], c["id"]]


def test_moving_to_the_bottom(client, make):
    a, b = column(make, "proposal", 2)
    moving = make.deal(stage="new")
    ok(move(client, moving, "proposal"))
    assert board(client)["proposal"] == [a["id"], b["id"], moving["id"]]


def test_moving_into_an_empty_column(client, make):
    moving = make.deal(stage="new")
    ok(move(client, moving, "negotiation"))
    assert board(client)["negotiation"] == [moving["id"]]
    assert board(client)["new"] == []


def test_moving_within_a_column(client, make):
    a, b, c, d = column(make, "new", 4)
    ok(move(client, d, "new", before=b))
    assert board(client)["new"] == [a["id"], d["id"], b["id"], c["id"]]
    ok(move(client, a, "new"))
    assert board(client)["new"] == [d["id"], b["id"], c["id"], a["id"]]
    ok(move(client, b, "new", before=b))  # dropped where it was
    assert board(client)["new"] == [d["id"], b["id"], c["id"], a["id"]]


def test_renumbering_keeps_the_hidden_won_and_lost_deals(client, engine, make):
    hidden = make.deal(stage="won", close_date=days(-45))
    recent = make.deal(stage="won", close_date=days(-2))
    moving = make.deal(stage="negotiation")
    ok(move(client, moving, "won", before=recent))
    rows = positions(engine, "won")
    assert [p for _, p in rows] == [0, 1, 2]
    assert [i for i, _ in rows] == [moving["id"], recent["id"], hidden["id"]]
    assert board(client)["won"] == [moving["id"], recent["id"]]


def test_a_move_applies_every_stage_change_rule(client, make):
    contact = make.contact(name="Dana Whitfield")
    deal = make.deal(contact, stage="negotiation", value_usd=96_000, close_date=days(20), probability=70)
    moved = ok(move(client, deal, "won"))
    assert moved["new_customer_name"] == "Dana Whitfield"
    assert (moved["stage"], moved["probability"], moved["close_date"]) == ("won", 100, days(0).isoformat())
    assert ok(client.get(f"/api/contacts/{contact['id']}"))["status"] == "customer"
    timeline = ok(client.get(f"/api/deals/{deal['id']}/timeline"))
    assert timeline[0]["description"] == "Moved from Negotiation to Won"

    reopened = ok(move(client, deal, "proposal"))
    assert (reopened["probability"], reopened["close_date"]) == (50, days(0).isoformat())
    assert reopened["new_customer_name"] is None


def test_a_move_within_a_column_adds_no_stage_change(client, make):
    a, b = column(make, "new", 2)
    ok(move(client, b, "new", before=a))
    assert ok(client.get(f"/api/deals/{b['id']}/timeline")) == []


def test_the_order_is_the_same_when_read_again(client, make):
    a, b, c = column(make, "proposal", 3)
    ok(move(client, c, "proposal", before=a))
    first = board(client)
    assert first == board(client)
    assert first["proposal"] == [c["id"], a["id"], b["id"]]


def test_a_move_above_a_card_in_another_column_is_refused_and_changes_nothing(client, make):
    other = make.deal(stage="proposal")
    moving = make.deal(stage="new")
    response = move(client, moving, "qualified", before=other)
    assert response.status_code == 409
    assert "Try the move again" in response.json()["detail"]
    after = ok(client.get(f"/api/deals/{moving['id']}"))
    assert (after["stage"], after["probability"]) == ("new", 5)
    assert ok(client.get(f"/api/deals/{moving['id']}/timeline")) == []


def test_moving_a_deal_that_doesnt_exist_gives_404(client):
    assert client.post("/api/deals/999/move", json={"stage": "won"}).status_code == 404


def test_a_move_locks_its_stage_before_changing_anything(client, make, engine):
    """Two people moving cards in the same column take turns (on PostgreSQL; SQLite has no row locks)."""
    deal = make.deal(stage="new")
    statements: list = []
    event.listen(engine, "before_execute", lambda _conn, clause, *_rest: statements.append(clause))
    ok(move(client, deal, "qualified"))

    sql = [str(s.compile(dialect=postgresql.dialect())) for s in statements if isinstance(s, ClauseElement)]
    locks = [i for i, text in enumerate(sql) if "FOR UPDATE" in text and "deals.stage = " in text]
    changes = [i for i, text in enumerate(sql) if text.startswith(("UPDATE deals", "INSERT INTO activities"))]
    assert locks and changes
    assert locks[0] < changes[0]

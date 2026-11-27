"""The stage-change rules of spec 3.3, however the stage changes."""

import pytest
from sqlalchemy import select

from accountable import stages
from accountable.tables import activities

from .conftest import days, ok


def stage_entries(engine, deal_id):
    query = (
        select(activities.c.description, activities.c.from_stage, activities.c.to_stage, activities.c.kind)
        .where(activities.c.deal_id == deal_id, activities.c.kind == "stage_change")
        .order_by(activities.c.id)
    )
    with engine.connect() as conn:
        return [dict(row._mapping) for row in conn.execute(query)]


def status_of(client, contact):
    return ok(client.get(f"/api/contacts/{contact['id']}"))["status"]


# ---------- Probability ----------


def test_a_new_stage_brings_its_usual_probability(make):
    deal = make.deal()
    for stage, probability in [("qualified", 20), ("proposal", 50), ("negotiation", 80), ("new", 5)]:
        assert make.patch_deal(deal, stage=stage)["probability"] == probability


def test_a_probability_set_by_hand_is_kept_until_the_stage_changes(make):
    deal = make.deal(stage="proposal")
    assert make.patch_deal(deal, probability=35)["probability"] == 35
    assert make.patch_deal(deal, value_usd=20_000, name="Renamed")["probability"] == 35
    assert make.patch_deal(deal, stage="negotiation")["probability"] == 80


def test_a_probability_sent_with_the_stage_change_wins(make):
    deal = make.deal()
    assert make.patch_deal(deal, stage="proposal", probability=42)["probability"] == 42


def test_a_probability_sent_when_adding_a_deal_wins(make):
    assert make.deal(stage="qualified", probability=30)["probability"] == 30


def test_won_and_lost_are_always_100_and_0(make):
    won = make.deal()
    assert make.patch_deal(won, stage="won", probability=50)["probability"] == 100
    assert make.patch_deal(won, probability=10)["probability"] == 100
    lost = make.deal()
    assert make.patch_deal(lost, stage="lost", probability=50)["probability"] == 0
    assert make.deal(stage="lost", probability=40)["probability"] == 0


# ---------- Close date ----------


def test_won_or_lost_sets_the_close_date_to_today(make):
    assert make.patch_deal(make.deal(), stage="won")["close_date"] == days(0).isoformat()
    assert make.patch_deal(make.deal(), stage="lost")["close_date"] == days(0).isoformat()


def test_a_close_date_sent_with_the_change_wins(make):
    deal = make.patch_deal(make.deal(), stage="won", close_date=days(-3))
    assert deal["close_date"] == days(-3).isoformat()


def test_moving_from_won_to_lost_sets_today_again(make):
    deal = make.deal(stage="won", close_date=days(-10))
    assert make.patch_deal(deal, stage="lost")["close_date"] == days(0).isoformat()
    deal = make.deal(stage="lost", close_date=days(-10))
    assert make.patch_deal(deal, stage="won")["close_date"] == days(0).isoformat()


def test_reopening_keeps_the_close_date(make):
    deal = make.deal(stage="won", close_date=days(-10))
    reopened = make.patch_deal(deal, stage="proposal")
    assert reopened["close_date"] == days(-10).isoformat()
    assert reopened["probability"] == 50
    assert reopened["is_late"] is True


# ---------- Contact status ----------


def test_winning_makes_the_main_contact_a_customer(client, make):
    contact = make.contact(name="Dana Whitfield")
    deal = make.patch_deal(make.deal(contact), stage="won")
    assert deal["new_customer_name"] == "Dana Whitfield"
    assert status_of(client, contact) == "customer"


def test_a_contact_whos_already_a_customer_is_left_alone(client, make):
    contact = make.contact(status="customer")
    deal = make.patch_deal(make.deal(contact), stage="won")
    assert deal["new_customer_name"] is None
    assert status_of(client, contact) == "customer"


def test_reopening_never_moves_the_status_back(client, make):
    contact = make.contact(status="qualified")
    deal = make.deal(contact)
    make.patch_deal(deal, stage="won")
    make.patch_deal(deal, stage="negotiation")
    make.patch_deal(deal, stage="lost")
    assert status_of(client, contact) == "customer"


def test_winning_with_a_new_main_contact_makes_the_new_one_a_customer(client, make):
    first = make.contact()
    second = make.contact(ok(client.get(f"/api/organizations/{first['organization_id']}")))
    deal = make.deal(first)
    saved = make.patch_deal(deal, contact_id=second["id"], stage="won")
    assert saved["new_customer_name"] == second["name"]
    assert status_of(client, first) == "lead"
    assert status_of(client, second) == "customer"


# ---------- Timeline entry ----------


def test_a_stage_change_entry_is_added(engine, make):
    deal = make.deal(stage="proposal")
    make.patch_deal(deal, stage="negotiation")
    assert stage_entries(engine, deal["id"]) == [
        {
            "description": "Moved from Proposal to Negotiation",
            "from_stage": "proposal",
            "to_stage": "negotiation",
            "kind": "stage_change",
        }
    ]


def test_saving_without_a_stage_change_adds_no_entry(engine, make):
    deal = make.deal(stage="proposal")
    make.patch_deal(deal, stage="proposal", name="Renamed", probability=60)
    assert stage_entries(engine, deal["id"]) == []


# ---------- Place on the board ----------


def test_a_deal_whose_stage_changes_in_the_form_goes_to_the_top_of_its_new_column(client, make):
    first = make.deal(stage="negotiation")
    second = make.deal(stage="negotiation")
    moving = make.deal(stage="proposal")
    make.patch_deal(moving, stage="negotiation")
    negotiation = sorted(
        (d for d in ok(client.get("/api/deals")) if d["stage"] == "negotiation"),
        key=lambda d: d["board_position"],
    )
    assert [d["id"] for d in negotiation] == [moving["id"], second["id"], first["id"]]
    assert [d["board_position"] for d in negotiation] == [0, 1, 2]


def test_a_new_deal_goes_to_the_top_of_its_column(client, make):
    first = make.deal(stage="qualified")
    second = make.deal(stage="qualified")
    positions = {d["id"]: d["board_position"] for d in ok(client.get("/api/deals"))}
    assert positions[second["id"]] == 0
    assert positions[first["id"]] == 1


# ---------- All or nothing ----------


def test_if_a_check_fails_nothing_is_saved(client, engine, make):
    contact = make.contact()
    deal = make.deal(contact, name="Original")
    response = client.patch(
        f"/api/deals/{deal['id']}",
        json={"name": "Changed", "stage": "won", "close_date": days(1).isoformat()},
    )
    assert response.status_code == 422
    after = ok(client.get(f"/api/deals/{deal['id']}"))
    assert (after["name"], after["stage"]) == ("Original", "new")
    assert status_of(client, contact) == "lead"
    assert stage_entries(engine, deal["id"]) == []


def test_if_the_last_step_fails_nothing_is_saved(client, engine, make, monkeypatch):
    contact = make.contact()
    deal = make.deal(contact, name="Original")

    def broken_renumber(*_args, **_kwargs):
        raise RuntimeError("the disk is full")

    monkeypatch.setattr(stages, "renumber", broken_renumber)
    with pytest.raises(RuntimeError):
        client.patch(f"/api/deals/{deal['id']}", json={"name": "Changed", "stage": "won"})
    monkeypatch.undo()

    after = ok(client.get(f"/api/deals/{deal['id']}"))
    assert (after["name"], after["stage"], after["probability"]) == ("Original", "new", 5)
    assert status_of(client, contact) == "lead"
    assert stage_entries(engine, deal["id"]) == []

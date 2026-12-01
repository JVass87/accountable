"""Who added each record and who changed it last, on every way a record changes (spec 3.14).

Robin Park adds each record, and Sam Lee changes it, so the two can be told apart.
"""

import pytest

from .conftest import NOW, TODAY, Make, days, ok

ROBIN = {"id": "user-robin", "name": "Robin Park"}
SAM = {"id": "user-sam", "email": "sam.lee@example.com", "full_name": "Sam Lee"}
SAM_REF = {"id": "user-sam", "name": "Sam Lee"}


@pytest.fixture
def sam(client_for):
    """Sam Lee, signed in on the same database."""
    return client_for(TODAY, NOW, SAM)


def who(record) -> tuple[dict, dict]:
    return record["created_by"], record["updated_by"]


def test_adding_each_kind_of_record_records_who_added_it(make):
    contact = make.contact()
    deal = make.deal(contact)
    activity = make.activity(deal)
    for record in (make.organization(), contact, deal, activity):
        assert who(record) == (ROBIN, ROBIN)
        assert record["created_at"] == record["updated_at"]


def test_editing_an_organization_records_who_changed_it(make, sam):
    organization = make.organization()
    changed = ok(sam.patch(f"/api/organizations/{organization['id']}", json={"industry": "Retail"}))
    assert who(changed) == (ROBIN, SAM_REF)


def test_editing_a_contact_records_who_changed_it(make, sam):
    contact = make.contact()
    changed = ok(sam.patch(f"/api/contacts/{contact['id']}", json={"job_title": "COO"}))
    assert who(changed) == (ROBIN, SAM_REF)


def test_editing_a_deal_records_who_changed_it(make, sam):
    deal = make.deal()
    changed = ok(sam.patch(f"/api/deals/{deal['id']}", json={"value_usd": 12_000}))
    assert who(changed) == (ROBIN, SAM_REF)


def test_editing_an_activity_records_who_changed_it(make, sam):
    activity = make.activity(make.contact())
    changed = ok(sam.patch(f"/api/activities/{activity['id']}", json={"description": "Called back"}))
    assert who(changed) == (ROBIN, SAM_REF)


def test_marking_a_follow_up_done_records_who_did(make, sam):
    activity = make.activity(make.contact(), follow_up_date=days(2))
    done = ok(sam.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": True}))
    assert who(done) == (ROBIN, SAM_REF)


def stage_changes(client, deal):
    return [a for a in ok(client.get(f"/api/deals/{deal['id']}/timeline")) if a["kind"] == "stage_change"]


def test_a_stage_change_through_the_form_records_who_moved_the_deal(make, sam):
    deal = make.deal(stage="new")
    moved = ok(sam.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"}))
    assert who(moved) == (ROBIN, SAM_REF)
    [entry] = stage_changes(sam, deal)
    assert who(entry) == (SAM_REF, SAM_REF)


def test_a_move_on_the_board_records_who_moved_the_deal(make, sam):
    deal = make.deal(stage="new")
    moved = ok(sam.post(f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "before_deal_id": None}))
    assert who(moved) == (ROBIN, SAM_REF)
    [entry] = stage_changes(sam, deal)
    assert who(entry) == (SAM_REF, SAM_REF)


def test_a_move_within_a_column_records_who_moved_it(make, sam):
    first, second = make.deal(stage="proposal"), make.deal(stage="proposal")
    moved = ok(sam.post(f"/api/deals/{first['id']}/move", json={"stage": "proposal", "before_deal_id": second["id"]}))
    assert who(moved) == (ROBIN, SAM_REF)
    assert stage_changes(sam, first) == []


def test_a_win_that_makes_a_contact_a_customer_records_who_changed_the_contact(make, sam):
    contact = make.contact(status="qualified")
    deal = make.deal(contact, stage="negotiation")
    ok(sam.patch(f"/api/deals/{deal['id']}", json={"stage": "won"}))
    customer = ok(sam.get(f"/api/contacts/{contact['id']}"))
    assert customer["status"] == "customer"
    assert who(customer) == (ROBIN, SAM_REF)


def test_adding_a_won_deal_records_who_made_its_contact_a_customer(client, sam):
    make = Make(client)
    contact = make.contact()
    Make(sam).deal(contact, stage="won", close_date=TODAY)
    assert who(ok(client.get(f"/api/contacts/{contact['id']}"))) == (ROBIN, SAM_REF)


def test_timelines_and_recent_activity_name_who_added_each_entry(make, sam):
    contact = make.contact()
    deal = make.deal(contact, stage="new")
    Make(sam).activity(deal, description="Sent the proposal")
    timelines = [f"/api/deals/{deal['id']}/timeline", f"/api/contacts/{contact['id']}/timeline"]
    timelines.append(f"/api/organizations/{contact['organization_id']}/timeline")
    for path in timelines:
        [entry] = ok(sam.get(path))
        assert entry["created_by"] == SAM_REF
    [recent] = ok(sam.get("/api/dashboard"))["recent_activity"]
    assert recent["created_by"] == SAM_REF


def test_lists_and_record_pages_name_who_added_each_record(make, client):
    organization = make.organization()
    contact = make.contact(organization)
    make.deal(contact)
    for path in ("/api/organizations", "/api/contacts", "/api/deals"):
        assert ok(client.get(path))[0]["created_by"] == ROBIN
    page = ok(client.get(f"/api/organizations/{organization['id']}"))
    assert page["contacts"][0]["created_by"] == page["deals"][0]["created_by"] == ROBIN
    assert ok(client.get("/api/pipeline"))["columns"][0]["deals"][0]["created_by"] == ROBIN

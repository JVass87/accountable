"""Activities and follow-ups (spec 3.1, 3.4, 3.5 and decision 5)."""

from sqlalchemy import select

from accountable.tables import activities

from .conftest import days, ok


def test_an_activity_is_on_exactly_one_contact_or_deal(client, make):
    contact = make.contact()
    deal = make.deal(contact)
    base = {"kind": "call", "description": "Intro call", "occurred_at": "2026-11-27T10:00:00Z"}
    for body in ({**base}, {**base, "contact_id": contact["id"], "deal_id": deal["id"]}):
        response = client.post("/api/activities", json=body)
        assert response.status_code == 422
        assert response.json()["detail"] == "Log the activity on one contact or one deal."


def test_an_activity_on_a_record_that_doesnt_exist_is_refused(client):
    body = {"kind": "call", "description": "x", "occurred_at": "2026-11-27T10:00:00Z", "contact_id": 999}
    response = client.post("/api/activities", json=body)
    assert response.status_code == 422
    assert response.json()["fields"]["contact_id"] == "This contact doesn't exist any more."


def test_an_activity_carries_what_its_on(make):
    contact = make.contact(name="Dana Whitfield")
    on_contact = make.activity(contact, kind="call")
    assert (on_contact["contact_name"], on_contact["deal_name"]) == ("Dana Whitfield", None)
    deal = make.deal(contact, name="Route planning licences")
    on_deal = make.activity(deal, kind="email")
    assert (on_deal["contact_name"], on_deal["deal_name"]) == (None, "Route planning licences")
    assert on_deal["organization_id"] == contact["organization_id"]


def test_times_are_kept_in_utc(make):
    activity = make.activity(make.contact(), occurred_at="2026-11-27T09:30:00-05:00")
    assert activity["occurred_at"].startswith("2026-11-27T14:30:00")


def test_edit_and_delete_work(client, make):
    activity = make.activity(make.contact(), kind="note", description="Old")
    edited = ok(
        client.patch(
            f"/api/activities/{activity['id']}",
            json={"kind": "email", "description": "New", "follow_up_date": days(3).isoformat()},
        )
    )
    assert (edited["kind"], edited["description"], edited["follow_up_date"]) == ("email", "New", days(3).isoformat())
    assert client.delete(f"/api/activities/{activity['id']}").status_code == 204
    assert client.patch(f"/api/activities/{activity['id']}", json={"description": "x"}).status_code == 404


def test_a_logged_activity_cant_be_made_a_stage_change(client, make):
    activity = make.activity(make.contact())
    response = client.patch(f"/api/activities/{activity['id']}", json={"kind": "stage_change"})
    assert response.status_code == 422


def test_stage_change_entries_refuse_edit_and_delete(client, engine, make):
    deal = make.patch_deal(make.deal(), stage="qualified")
    with engine.connect() as conn:
        entry_id = conn.scalar(select(activities.c.id).where(activities.c.deal_id == deal["id"]))
    response = client.patch(f"/api/activities/{entry_id}", json={"description": "Changed"})
    assert response.status_code == 409
    assert "can't be edited" in response.json()["detail"]
    response = client.delete(f"/api/activities/{entry_id}")
    assert response.status_code == 409
    assert "can't be deleted" in response.json()["detail"]


def test_marking_a_follow_up_done_and_undone(client, make):
    activity = make.activity(make.contact(), follow_up_date=days(2))
    assert activity["follow_up_done"] is False
    done = ok(client.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": True}))
    assert done["follow_up_done"] is True
    undone = ok(client.patch(f"/api/activities/{activity['id']}", json={"follow_up_done": False}))
    assert undone["follow_up_done"] is False


def test_done_needs_a_follow_up_date(client, make):
    activity = make.activity(make.contact(), follow_up_done=True)
    assert activity["follow_up_done"] is False
    with_date = make.activity(make.contact(), follow_up_date=days(1), follow_up_done=True)
    cleared = ok(client.patch(f"/api/activities/{with_date['id']}", json={"follow_up_date": None}))
    assert (cleared["follow_up_date"], cleared["follow_up_done"]) == (None, False)

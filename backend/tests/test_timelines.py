"""The three timelines of spec 3.4, and decision 4."""

from datetime import timedelta

from .conftest import NOW, ok


def timeline(client, kind, record):
    return ok(client.get(f"/api/{kind}/{record['id']}/timeline"))


def descriptions(entries):
    return [e["description"] for e in entries]


def at(hours_ago):
    return (NOW - timedelta(hours=hours_ago)).isoformat()


def test_a_deals_timeline_has_its_activities_and_stage_changes(client, make):
    deal = make.deal(stage="proposal")
    make.activity(deal, description="Sent the proposal", occurred_at=at(5))
    make.patch_deal(deal, stage="negotiation")
    make.activity(make.contact(), description="Elsewhere")
    entries = timeline(client, "deals", deal)
    assert descriptions(entries) == ["Moved from Proposal to Negotiation", "Sent the proposal"]
    assert entries[0]["kind"] == "stage_change"
    assert entries[0]["deal_name"] == deal["name"]


def test_a_contacts_timeline_includes_their_deals_entries(client, make):
    contact = make.contact()
    deal = make.deal(contact)
    make.activity(contact, description="Called them", occurred_at=at(3))
    make.activity(deal, description="Sent the quote", occurred_at=at(2))
    make.activity(make.deal(), description="Someone else's deal", occurred_at=at(1))
    assert descriptions(timeline(client, "contacts", contact)) == ["Sent the quote", "Called them"]


def test_changing_the_main_contact_moves_the_deals_entries_to_the_new_contact(client, make):
    old = make.contact()
    organization = ok(client.get(f"/api/organizations/{old['organization_id']}"))
    new = make.contact(organization)
    deal = make.deal(old)
    make.activity(old, description="Logged on the old contact", occurred_at=at(3))
    make.activity(deal, description="Logged on the deal", occurred_at=at(2))

    make.patch_deal(deal, contact_id=new["id"])
    assert descriptions(timeline(client, "contacts", old)) == ["Logged on the old contact"]
    assert descriptions(timeline(client, "contacts", new)) == ["Logged on the deal"]


def test_an_organizations_timeline_has_its_contacts_and_deals_entries_each_once(client, make):
    organization = make.organization()
    dana = make.contact(organization)
    raj = make.contact(organization)
    deal = make.deal(dana)
    make.activity(dana, description="On Dana", occurred_at=at(4))
    make.activity(raj, description="On Raj", occurred_at=at(3))
    make.activity(deal, description="On the deal", occurred_at=at(2))
    make.patch_deal(deal, stage="qualified")
    make.activity(make.contact(), description="Another organization")

    entries = timeline(client, "organizations", organization)
    assert descriptions(entries) == ["Moved from New to Qualified", "On the deal", "On Raj", "On Dana"]
    assert len({e["id"] for e in entries}) == len(entries)


def test_newest_first_with_ties_broken_by_id(client, make):
    contact = make.contact()
    same_time = at(1)
    first = make.activity(contact, description="First", occurred_at=same_time)
    second = make.activity(contact, description="Second", occurred_at=same_time)
    make.activity(contact, description="Older", occurred_at=at(48))
    make.activity(contact, description="Future", occurred_at=(NOW + timedelta(days=2)).isoformat())
    entries = timeline(client, "contacts", contact)
    assert descriptions(entries) == ["Future", "Second", "First", "Older"]
    assert entries[1]["id"] == second["id"] and entries[2]["id"] == first["id"]


def test_a_missing_records_timeline_gives_404(client):
    for kind in ("organizations", "contacts", "deals"):
        assert client.get(f"/api/{kind}/999/timeline").status_code == 404

"""Deleting, with its counts and blocks (spec 3.6 and 4.2)."""

from accountable.tables import activities, contacts, deals, organizations
from sqlalchemy import func, select

from .conftest import ok


def counts(engine):
    with engine.connect() as conn:
        return {
            t.name: conn.scalar(select(func.count()).select_from(t))
            for t in (organizations, contacts, deals, activities)
        }


def build_organization(make):
    """An organization with 2 contacts, 2 deals and 6 activities (one a stage-change entry)."""
    organization = make.organization(name="Larkspur Learning")
    tomas = make.contact(organization, name="Tomás Reyes")
    ana = make.contact(organization, name="Ana Kim")
    licence = make.deal(tomas, name="Campus licence, 2 years")
    support = make.deal(tomas, name="Premium support")
    make.activity(tomas)
    make.activity(tomas)
    make.activity(ana)
    make.activity(licence)
    make.activity(support)
    make.patch_deal(support, stage="qualified")  # adds a stage-change entry
    return organization, tomas, ana, licence, support


def test_the_delete_check_counts_for_an_organization(client, make):
    organization, *_ = build_organization(make)
    check = ok(client.get(f"/api/organizations/{organization['id']}/delete-check"))
    assert check == {"contacts": 2, "deals": 2, "activities": 6}


def test_the_delete_check_counts_for_a_contact(client, make):
    _, tomas, ana, licence, support = build_organization(make)
    assert ok(client.get(f"/api/contacts/{ana['id']}/delete-check")) == {"activities": 1, "blocking_deals": []}
    check = ok(client.get(f"/api/contacts/{tomas['id']}/delete-check"))
    assert check["activities"] == 2
    assert check["blocking_deals"] == [
        {"id": licence["id"], "name": "Campus licence, 2 years"},
        {"id": support["id"], "name": "Premium support"},
    ]


def test_the_delete_check_counts_for_a_deal(client, make):
    *_, licence, support = build_organization(make)
    assert ok(client.get(f"/api/deals/{licence['id']}/delete-check")) == {"activities": 1}
    assert ok(client.get(f"/api/deals/{support['id']}/delete-check")) == {"activities": 2}


def test_deleting_an_organization_removes_its_contacts_deals_and_activities_and_nothing_else(client, engine, make):
    other = make.organization(name="Cobalt Freight")
    marcus = make.contact(other)
    other_deal = make.deal(marcus)
    make.activity(marcus)
    make.activity(other_deal)
    before = counts(engine)
    organization, *_ = build_organization(make)

    assert client.delete(f"/api/organizations/{organization['id']}").status_code == 204
    assert counts(engine) == before
    assert client.get(f"/api/organizations/{organization['id']}").status_code == 404
    assert ok(client.get(f"/api/deals/{other_deal['id']}"))["name"] == other_deal["name"]


def test_deleting_a_contact_removes_their_activities(client, engine, make):
    _, _, ana, *_ = build_organization(make)
    before = counts(engine)
    assert client.delete(f"/api/contacts/{ana['id']}").status_code == 204
    after = counts(engine)
    assert after["contacts"] == before["contacts"] - 1
    assert after["activities"] == before["activities"] - 1
    assert client.get(f"/api/contacts/{ana['id']}").json()["detail"] == "This contact doesn't exist any more."


def test_a_main_contact_cant_be_deleted(client, engine, make):
    _, tomas, _, licence, support = build_organization(make)
    before = counts(engine)
    response = client.delete(f"/api/contacts/{tomas['id']}")
    assert response.status_code == 409
    body = response.json()
    assert body["detail"] == (
        "Tomás Reyes is the main contact on 2 deals, so can't be deleted yet. "
        "Give each deal another main contact first:"
    )
    assert [d["id"] for d in body["deals"]] == [licence["id"], support["id"]]
    assert counts(engine) == before


def test_deleting_a_deal_removes_its_activities_including_stage_changes(client, engine, make):
    *_, support = build_organization(make)
    before = counts(engine)
    assert client.delete(f"/api/deals/{support['id']}").status_code == 204
    after = counts(engine)
    assert after["deals"] == before["deals"] - 1
    assert after["activities"] == before["activities"] - 2


def test_deleting_twice_gives_404(client, make):
    deal = make.deal()
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 404

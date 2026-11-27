"""Required fields, links and limits (spec 3.1, decisions 3 and 7)."""

import pytest

from .conftest import days, ok


def fields_of(response):
    assert response.status_code == 422, response.text
    return response.json()["fields"]


# ---------- Required fields ----------


@pytest.mark.parametrize(
    ("path", "body", "field", "message"),
    [
        ("/api/organizations", {}, "name", "Enter a name."),
        ("/api/organizations", {"name": "   "}, "name", "Enter a name."),
        ("/api/contacts", {"organization_id": 1}, "name", "Enter a name."),
        ("/api/contacts", {"name": "Dana Whitfield"}, "organization_id", "Choose an organization."),
        ("/api/contacts", {"name": "Dana", "organization_id": 1, "status": "vip"}, "status", "Choose a status."),
        ("/api/deals", {"organization_id": 1, "contact_id": 1, "value_usd": 1}, "name", "Enter a name."),
        ("/api/deals", {"name": "Deal", "contact_id": 1, "value_usd": 1}, "organization_id", "Choose an organization."),
        ("/api/deals", {"name": "Deal", "organization_id": 1, "value_usd": 1}, "contact_id", "Choose a main contact."),
        (
            "/api/deals",
            {"name": "Deal", "organization_id": 1, "contact_id": 1},
            "value_usd",
            "Enter a value in US dollars.",
        ),
        (
            "/api/activities",
            {"contact_id": 1, "description": "x", "occurred_at": "2026-11-27T10:00:00Z"},
            "kind",
            "Choose a type.",
        ),
        (
            "/api/activities",
            {"kind": "call", "contact_id": 1, "occurred_at": "2026-11-27T10:00:00Z"},
            "description",
            "Enter a description.",
        ),
        (
            "/api/activities",
            {"kind": "call", "contact_id": 1, "description": "x"},
            "occurred_at",
            "Choose a date and time.",
        ),
    ],
)
def test_each_required_field_is_refused_when_missing(client, path, body, field, message):
    assert fields_of(client.post(path, json=body))[field] == message


def test_a_required_field_cant_be_cleared_on_edit(client, make):
    organization = make.organization()
    contact = make.contact(organization)
    deal = make.deal(contact)
    assert (
        fields_of(client.patch(f"/api/organizations/{organization['id']}", json={"name": None}))["name"]
        == "Enter a name."
    )
    assert (
        fields_of(client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": None}))["organization_id"]
        == "Choose an organization."
    )
    assert (
        fields_of(client.patch(f"/api/deals/{deal['id']}", json={"contact_id": None}))["contact_id"]
        == "Choose a main contact."
    )


def test_a_name_longer_than_200_characters_is_refused(client):
    message = fields_of(client.post("/api/organizations", json={"name": "x" * 201}))["name"]
    assert message == "Keep this to 200 characters or fewer."
    ok(client.post("/api/organizations", json={"name": "x" * 200}), 201)


# ---------- Organizations ----------


def test_organization_names_are_unique_ignoring_case(client, make):
    larkspur = make.organization(name="Larkspur Learning")
    other = make.organization(name="Cobalt Freight")
    message = fields_of(client.post("/api/organizations", json={"name": "LARKSPUR learning"}))["name"]
    assert message == "There's already an organization called Larkspur Learning."
    assert "name" in fields_of(client.patch(f"/api/organizations/{other['id']}", json={"name": "larkspur learning"}))
    # Changing the case of its own name is fine.
    renamed = ok(client.patch(f"/api/organizations/{larkspur['id']}", json={"name": "Larkspur LEARNING"}))
    assert renamed["name"] == "Larkspur LEARNING"


def test_a_website_gets_https_when_no_scheme_is_typed(client, make):
    assert make.organization(website="larkspur.example")["website"] == "https://larkspur.example"
    assert make.organization(website="http://cobalt.example")["website"] == "http://cobalt.example"
    assert make.organization(website="  ")["website"] is None


# ---------- Contacts ----------


def test_email_format_is_checked(client, make):
    organization = make.organization()
    body = {"name": "Dana Whitfield", "organization_id": organization["id"], "email": "dana at meridian"}
    assert (
        fields_of(client.post("/api/contacts", json=body))["email"] == "Enter an email address like name@example.com."
    )
    assert make.contact(organization, email="dana@meridian.example")["email"] == "dana@meridian.example"
    assert make.contact(organization, email="")["email"] is None


def test_a_contact_needs_an_organization_that_exists(client):
    body = {"name": "Dana Whitfield", "organization_id": 999}
    assert fields_of(client.post("/api/contacts", json=body))["organization_id"] == "Choose an organization."


def test_a_new_contact_starts_as_a_lead(make):
    assert make.contact()["status"] == "lead"


def test_a_main_contact_cant_move_to_another_organization(client, make):
    contact = make.contact()
    deal = make.deal(contact, name="Platform subscription, 3 years")
    elsewhere = make.organization()
    response = client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": elsewhere["id"]})
    assert response.status_code == 409
    body = response.json()
    assert body["deals"] == [{"id": deal["id"], "name": "Platform subscription, 3 years"}]
    assert body["detail"].startswith(f"{contact['name']} is the main contact on 1 deal")
    assert ok(client.get(f"/api/contacts/{contact['id']}"))["organization_id"] == contact["organization_id"]


def test_a_contact_who_isnt_a_main_contact_can_move(client, make):
    contact = make.contact()
    elsewhere = make.organization()
    moved = ok(client.patch(f"/api/contacts/{contact['id']}", json={"organization_id": elsewhere["id"]}))
    assert moved["organization_id"] == elsewhere["id"]
    assert moved["organization_name"] == elsewhere["name"]


# ---------- Deals ----------


def test_a_deal_needs_a_main_contact_from_its_organization(client, make):
    contact = make.contact()
    stranger = make.contact()
    body = {"name": "Deal", "organization_id": contact["organization_id"], "contact_id": stranger["id"], "value_usd": 1}
    assert (
        fields_of(client.post("/api/deals", json=body))["contact_id"] == "Choose one of this organization's contacts."
    )


def test_a_deal_at_an_organization_with_no_contacts_says_so(client, make):
    empty = make.organization()
    contact = make.contact()
    body = {"name": "Deal", "organization_id": empty["id"], "contact_id": contact["id"], "value_usd": 1}
    assert fields_of(client.post("/api/deals", json=body))["contact_id"] == "Add a contact to this organization first."


def test_changing_a_deals_organization_needs_a_contact_from_the_new_one(client, make):
    deal = make.deal()
    other_contact = make.contact()
    response = client.patch(f"/api/deals/{deal['id']}", json={"organization_id": other_contact["organization_id"]})
    assert fields_of(response)["contact_id"] == "Choose one of this organization's contacts."
    moved = make.patch_deal(deal, organization_id=other_contact["organization_id"], contact_id=other_contact["id"])
    assert moved["contact_name"] == other_contact["name"]


@pytest.mark.parametrize("value", [-1, 100_000_001, 12.5, "lots"])
def test_value_limits(client, make, value):
    contact = make.contact()
    body = {
        "name": "Deal",
        "organization_id": contact["organization_id"],
        "contact_id": contact["id"],
        "value_usd": value,
    }
    assert fields_of(client.post("/api/deals", json=body))["value_usd"] in (
        "Enter a value from $0 to $100,000,000.",
        "Enter a value in US dollars.",
    )


def test_value_limits_allow_the_ends(make):
    assert make.deal(value_usd=0)["value_usd"] == 0
    assert make.deal(value_usd=100_000_000)["value_usd"] == 100_000_000


@pytest.mark.parametrize("probability", [-1, 101])
def test_probability_limits(client, make, probability):
    deal = make.deal()
    response = client.patch(f"/api/deals/{deal['id']}", json={"probability": probability})
    assert fields_of(response)["probability"] == "Enter a probability from 0 to 100."


def test_a_new_deal_starts_at_new_with_its_probability_and_a_close_date_in_30_days(make):
    deal = make.deal()
    assert deal["stage"] == "new"
    assert deal["probability"] == 5
    assert deal["close_date"] == days(30).isoformat()
    assert deal["expected_revenue"] == 500


def test_a_deal_added_as_won_closes_today(make):
    deal = make.deal(stage="won")
    assert deal["probability"] == 100
    assert deal["close_date"] == days(0).isoformat()


def test_a_won_or_lost_deals_close_date_cant_be_in_the_future(client, make):
    contact = make.contact()
    body = {
        "name": "Deal",
        "organization_id": contact["organization_id"],
        "contact_id": contact["id"],
        "value_usd": 1,
        "stage": "won",
        "close_date": days(1).isoformat(),
    }
    message = "A won or lost deal can't close in the future."
    assert fields_of(client.post("/api/deals", json=body))["close_date"] == message
    lost = make.deal(contact, stage="lost")
    assert (
        fields_of(client.patch(f"/api/deals/{lost['id']}", json={"close_date": days(1).isoformat()}))["close_date"]
        == message
    )
    # An open deal's expected close date can be in the future, or past.
    open_deal = make.deal(contact)
    assert make.patch_deal(open_deal, close_date=days(-5))["close_date"] == days(-5).isoformat()


def test_a_late_deal_is_open_with_a_close_date_before_today(make):
    assert make.deal(close_date=days(-1))["is_late"] is True
    assert make.deal(close_date=days(0))["is_late"] is False
    assert make.deal(stage="won", close_date=days(-5))["is_late"] is False


def test_lists_and_records_carry_their_names_and_counts(client, make):
    organization = make.organization(name="Meridian Logistics")
    contact = make.contact(organization, name="Dana Whitfield")
    make.deal(contact, value_usd=128_000, stage="qualified")
    make.deal(contact, value_usd=5_000, stage="lost")
    listed = next(o for o in ok(client.get("/api/organizations")) if o["id"] == organization["id"])
    assert (listed["contact_count"], listed["open_deal_count"], listed["open_pipeline"]) == (1, 1, 128_000)
    detail = ok(client.get(f"/api/organizations/{organization['id']}"))
    assert [c["name"] for c in detail["contacts"]] == ["Dana Whitfield"]
    assert len(detail["deals"]) == 2
    assert detail["expected_revenue"] == 128_000 * 0.2
    deal = ok(client.get("/api/deals"))[0]
    assert (deal["organization_name"], deal["contact_name"]) == ("Meridian Logistics", "Dana Whitfield")
    assert len(ok(client.get(f"/api/contacts/{contact['id']}"))["deals"]) == 2

from accountable.db import make_engine
from accountable.main import create_app
from fastapi.testclient import TestClient

from .conftest import ok


def test_health_answers(client):
    body = ok(client.get("/api/health"))
    assert body["status"] == "ok"


def test_errors_have_detail_and_fields_with_plain_messages(client):
    response = client.post("/api/contacts", json={"name": "Dana Whitfield"})
    assert response.status_code == 422
    body = response.json()
    assert set(body) == {"detail", "fields"}
    assert body["fields"] == {"organization_id": "Choose an organization."}
    assert body["detail"] == "Choose an organization."


def test_several_field_errors_come_back_together(client):
    response = client.post("/api/deals", json={})
    assert response.status_code == 422
    fields = response.json()["fields"]
    assert fields["name"] == "Enter a name."
    assert fields["organization_id"] == "Choose an organization."
    assert fields["contact_id"] == "Choose a main contact."
    assert response.json()["detail"] == "Check the highlighted fields."


def test_a_missing_record_gives_404(client):
    for path in ("/api/organizations/999", "/api/contacts/999", "/api/deals/999"):
        response = client.get(path)
        assert response.status_code == 404
        assert "doesn't exist any more" in response.json()["detail"]
    assert client.get("/api/deals/999/delete-check").status_code == 404
    assert client.patch("/api/activities/999", json={}).status_code == 404


def test_an_unknown_api_address_gives_404_in_the_same_shape(client):
    response = client.get("/api/nothing-here")
    assert response.status_code == 404
    assert response.json() == {"detail": "Not found.", "fields": {}}


def test_a_bad_id_in_the_address_gives_404(client):
    assert client.get("/api/deals/abc").status_code == 404


def test_the_testing_reset_is_absent_without_the_setting(engine, monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TESTING", raising=False)
    with TestClient(create_app(engine)) as client:
        assert client.post("/api/testing/reset").status_code == 404


def test_a_change_is_still_there_after_a_restart(db_file):
    engine = make_engine(db_file)
    with TestClient(create_app(engine)) as client:
        ok(client.post("/api/organizations", json={"name": "Restart Test Company"}), 201)
    engine.dispose()

    engine = make_engine(db_file)
    with TestClient(create_app(engine)) as client:
        names = [o["name"] for o in ok(client.get("/api/organizations"))]
    engine.dispose()
    assert "Restart Test Company" in names

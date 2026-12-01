"""The app as a whole: errors, startup, the built app and serving it (spec 4.3, 4.10)."""

from typing import cast

import pytest
from accountable import main, serve
from accountable.db import is_up_to_date
from accountable.main import create_app
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect

from .conftest import SIGN_IN, make_client, ok, quick_engine, token_for


def test_health_answers(signed_out):
    body = ok(signed_out.get("/api/health"))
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


def test_the_testing_routes_are_absent_without_the_setting(engine, monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TESTING", raising=False)
    with make_client(engine) as client:
        assert client.post("/api/testing/reset").status_code == 404
        assert client.post("/api/testing/sign-in", json={"email": "", "password": ""}).status_code == 404


def test_the_database_out_of_reach_gives_503(client, tmp_path):
    cast(FastAPI, client.app).state.engine = create_engine(f"sqlite:///{tmp_path / 'missing' / 'gone.db'}")
    response = client.get("/api/organizations")
    assert response.status_code == 503
    assert response.json()["detail"] == "Accountable can't reach its database. Try again in a moment."


# ---------- Startup ----------


def test_a_change_is_still_there_after_a_restart(engine):
    with make_client(engine) as client:
        ok(client.post("/api/organizations", json={"name": "Restart Test Company"}), 201)
    with make_client(engine) as client:
        names = [o["name"] for o in ok(client.get("/api/organizations"))]
    assert "Restart Test Company" in names


def test_a_new_database_is_migrated_and_given_the_sample_data(tmp_path):
    engine = quick_engine(tmp_path / "fresh.db", schema=False)
    with make_client(engine) as client:
        assert len(ok(client.get("/api/organizations"))) == 17
    with engine.connect() as conn:
        assert is_up_to_date(conn)
    engine.dispose()


def test_a_first_start_that_fails_half_way_leaves_nothing_behind(tmp_path, monkeypatch):
    engine = quick_engine(tmp_path / "fresh.db", schema=False)

    def failing_load(*_args):
        raise RuntimeError("the sample data failed to load")

    monkeypatch.setattr("accountable.seed.load_sample_data", failing_load)
    with pytest.raises(RuntimeError, match="failed to load"):
        create_app(engine, sign_in=SIGN_IN)
    assert inspect(engine).get_table_names() == []
    engine.dispose()


def test_a_database_with_every_record_deleted_is_left_empty(engine):
    with make_client(engine) as client:
        assert ok(client.get("/api/organizations")) == []


def test_test_mode_refuses_to_start_with_port_set_as_on_render(engine, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    monkeypatch.setenv("PORT", "10000")
    with pytest.raises(RuntimeError, match="test mode"):
        create_app(engine, sign_in=SIGN_IN)


# ---------- The built app (spec 4.10) ----------


@pytest.fixture
def built(engine, tmp_path, monkeypatch):
    """The built app, serving a small frontend of its own."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<title>Accountable</title>", encoding="utf-8")
    (dist / "assets" / "index-abc123.js").write_text("console.log('app')", encoding="utf-8")
    (dist / "favicon.svg").write_text("<svg></svg>", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("not for the web", encoding="utf-8")
    monkeypatch.setattr(main, "DIST", dist)
    app = create_app(engine, sign_in=SIGN_IN, built=True)
    with TestClient(app, headers={"Authorization": f"Bearer {token_for()}"}) as client:
        yield client


@pytest.mark.parametrize("path", ["/", "/deals/12", "/contacts?status=lead", "/no/such/page"])
def test_any_address_outside_the_api_gets_the_apps_page(built, path):
    response = built.get(path)
    assert response.status_code == 200
    assert "<title>Accountable</title>" in response.text
    assert response.headers["cache-control"] == "no-cache"


def test_the_built_files_are_served_and_kept_by_the_browser(built):
    script = built.get("/assets/index-abc123.js")
    assert script.text == "console.log('app')"
    assert "immutable" in script.headers["cache-control"]
    assert built.get("/favicon.svg").text == "<svg></svg>"


def test_nothing_outside_the_built_folder_is_served(built):
    assert "<title>Accountable</title>" in built.get("/%2e%2e/secret.txt").text


def test_the_api_still_answers_and_an_unknown_api_address_gets_404(built):
    assert ok(built.get("/api/organizations")) == []
    for method in ("get", "post"):
        response = getattr(built, method)("/api/nothing-here")
        assert response.status_code == 404
        assert response.json() == {"detail": "Not found.", "fields": {}}


def test_the_api_docs_are_switched_off_in_the_built_app(built, client):
    assert built.get("/api/docs").status_code == 404
    assert built.get("/api/openapi.json").status_code == 404
    assert client.get("/api/docs").status_code == 200


def test_the_built_app_needs_the_frontend_built(engine, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DIST", tmp_path / "not-built")
    with pytest.raises(RuntimeError, match="npm run build"):
        create_app(engine, sign_in=SIGN_IN, built=True)


# ---------- accountable-serve ----------


@pytest.fixture
def served(monkeypatch):
    """What accountable-serve would run, without running it."""
    calls = {}
    monkeypatch.setattr(serve, "app_engine", lambda: "engine")
    monkeypatch.setattr(serve, "create_app", lambda engine, built: {"engine": engine, "built": built})
    monkeypatch.setattr(serve.uvicorn, "run", lambda app, host, port: calls.update(app=app, host=host, port=port))
    return calls


def test_on_this_computer_it_listens_only_on_this_computer(served, monkeypatch):
    monkeypatch.delenv("PORT", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_API_PORT", "8123")
    serve.main([])
    assert served == {"app": {"engine": "engine", "built": False}, "host": "127.0.0.1", "port": 8123}


def test_on_render_it_listens_everywhere_on_its_port_and_serves_the_built_app(served, monkeypatch):
    monkeypatch.setenv("PORT", "10000")
    serve.main(["--built"])
    assert served == {"app": {"engine": "engine", "built": True}, "host": "0.0.0.0", "port": 10000}

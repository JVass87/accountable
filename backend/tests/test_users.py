"""People kept up to date from their tokens (decision 15), and named by their full name or email (spec 3.14)."""

from datetime import UTC, datetime

from accountable.tables import users
from sqlalchemy import event, select

from .conftest import PERSON, make_client, ok


def person_row(engine, person_id: str):
    with engine.connect() as conn:
        return conn.execute(select(users).where(users.c.id == person_id)).mappings().first()


def test_a_first_request_adds_the_person(client, engine):
    assert person_row(engine, PERSON["id"]) is None
    ok(client.get("/api/organizations"))
    row = person_row(engine, PERSON["id"])
    assert (row["email"], row["full_name"]) == ("robin.park@example.com", "Robin Park")


def test_a_changed_name_or_email_brings_the_person_up_to_date(engine, client_for):
    ok(client_for(datetime(2026, 11, 27).date()).get("/api/me"))
    later = datetime(2026, 11, 28, 9, 0, tzinfo=UTC)
    renamed = {**PERSON, "email": "robin@example.com", "full_name": "Robin Park-Lee"}
    ok(client_for(later.date(), later, renamed).get("/api/me"))
    row = person_row(engine, PERSON["id"])
    assert (row["email"], row["full_name"]) == ("robin@example.com", "Robin Park-Lee")
    assert row["updated_at"] == later


def test_an_unchanged_person_writes_nothing(client, engine):
    ok(client.get("/api/me"))
    writes: list[str] = []
    event.listen(engine, "before_cursor_execute", lambda _c, _cur, sql, *_rest: writes.append(sql))
    ok(client.get("/api/me"))
    assert not [sql for sql in writes if "users" in sql and not sql.lstrip().upper().startswith("SELECT")]


def test_a_person_without_a_name_is_shown_by_their_email(engine):
    nameless = {"id": "user-sam", "email": "sam@example.com", "full_name": None}
    with make_client(engine, person=nameless) as client:
        assert ok(client.get("/api/me"))["full_name"] is None
        organization = ok(client.post("/api/organizations", json={"name": "Saltmarsh Media"}), 201)
    assert organization["created_by"] == {"id": "user-sam", "name": "sam@example.com"}


def test_a_blank_name_counts_as_none(engine):
    blank = {"id": "user-sam", "email": "sam@example.com", "full_name": "   "}
    with make_client(engine, person=blank) as client:
        assert ok(client.get("/api/me"))["full_name"] is None

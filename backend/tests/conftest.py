"""Each test gets a fresh database file and a TestClient whose today is Friday, November 27, 2026,
with a made-up person signed in behind every request.

`make` has small builders for organizations, contacts, deals and activities, which go
through the API, so every record is made the way the app makes it.
"""

import os
from collections.abc import Callable, Generator, Iterator
from datetime import UTC, date, datetime, timedelta
from itertools import count
from pathlib import Path
from typing import Any

import pytest
from accountable.auth import AUDIENCE, TEST_ISSUER, LocalKeys, SignIn
from accountable.db import create_schema, make_engine, run_outside_a_transaction
from accountable.dependencies import get_now, get_today
from accountable.main import create_app
from accountable.schemas import ActivityCreate, ContactCreate, DealCreate, DealUpdate, OrganizationCreate
from accountable.services import activities as activity_service
from accountable.services import contacts as contact_service
from accountable.services import deals as deal_service
from accountable.services import organizations as organization_service
from accountable.services.users import bring_up_to_date
from accountable.stamp import Stamp
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine, event

TODAY = date(2026, 11, 27)
NOW = datetime(2026, 11, 27, 15, 0, tzinfo=UTC)

# Every unit test takes under a second on this computer, setup included (spec 4.8). Off on CI.
TIME_LIMIT_SECONDS = 1.0

# Tokens signed with a key the tests make themselves, so nothing reaches Supabase.
KEYS = LocalKeys()
SIGN_IN = SignIn("test", KEYS, TEST_ISSUER)
PERSON = {"id": "user-robin", "email": "robin.park@example.com", "full_name": "Robin Park"}


def token_for(person: dict[str, Any] | None = None, **claims: Any) -> str:
    """A day-long token for `person` (the made-up one by default), with any claim changed."""
    person = person or PERSON
    return KEYS.sign(
        {
            "sub": person["id"],
            "email": person["email"],
            "user_metadata": {"full_name": person["full_name"]} if person.get("full_name") else {},
            "aud": AUDIENCE,
            "iss": TEST_ISSUER,
            "exp": datetime.now(UTC) + timedelta(days=1),
            **claims,
        }
    )


def days(n: int) -> date:
    """TODAY plus n days."""
    return TODAY + timedelta(days=n)


def make_client(
    engine: Engine, today: date = TODAY, now: datetime = NOW, person: dict[str, Any] | None = PERSON
) -> TestClient:
    """A client for an app on `engine`, signed in as `person`, or signed out when it's None."""
    app: FastAPI = create_app(engine, sign_in=SIGN_IN)
    app.dependency_overrides[get_today] = lambda: today
    app.dependency_overrides[get_now] = lambda: now
    headers = {"Authorization": f"Bearer {token_for(person)}"} if person else {}
    return TestClient(app, headers=headers)


@pytest.fixture
def db_file(tmp_path):
    return tmp_path / "test.db"


def quick_engine(path: Path, schema: bool = True) -> Engine:
    """An engine for the SQLite file at `path`, with its tables unless `schema` is False.

    A test's database doesn't need to survive a power cut, so SQLite neither waits for the disk
    nor writes a journal file for each transaction, which on Windows can be scanned each time.
    """
    engine = make_engine(path)
    event.listen(engine, "connect", _quick_pragmas)
    if schema:
        create_schema(engine)
    return engine


def _quick_pragmas(dbapi_connection: Any, _record: Any) -> None:
    run_outside_a_transaction(dbapi_connection, "PRAGMA synchronous=OFF", "PRAGMA journal_mode=MEMORY")


@pytest.fixture
def engine(db_file) -> Iterator[Engine]:
    """An empty database: it has its tables, so the app doesn't load the sample data into it."""
    engine = quick_engine(db_file)
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine: Engine) -> Iterator[TestClient]:
    with make_client(engine) as client:
        yield client


@pytest.fixture
def signed_out(engine: Engine) -> Iterator[TestClient]:
    """A client whose requests carry no token."""
    with make_client(engine, person=None) as client:
        yield client


def ok(response: Any, status: int = 200) -> Any:
    assert response.status_code == status, response.text
    return response.json() if response.content else None


class Make:
    def __init__(self, client: TestClient) -> None:
        self.client = client
        self._n = count(1)

    def organization(self, **fields: Any) -> dict[str, Any]:
        body = {"name": f"Organization {next(self._n)}", **fields}
        return ok(self.client.post("/api/organizations", json=body), 201)

    def contact(self, organization: dict[str, Any] | None = None, **fields: Any) -> dict[str, Any]:
        organization = organization or self.organization()
        body = {"name": f"Contact {next(self._n)}", "organization_id": organization["id"], **fields}
        return ok(self.client.post("/api/contacts", json=body), 201)

    def deal(self, contact: dict[str, Any] | None = None, **fields: Any) -> dict[str, Any]:
        contact = contact or self.contact()
        body: dict[str, Any] = {
            "name": f"Deal {next(self._n)}",
            "organization_id": contact["organization_id"],
            "contact_id": contact["id"],
            "value_usd": 10_000,
            **fields,
        }
        if isinstance(body.get("close_date"), date):
            body["close_date"] = body["close_date"].isoformat()
        return ok(self.client.post("/api/deals", json=body), 201)

    def activity(self, on: dict[str, Any], **fields: Any) -> dict[str, Any]:
        """An activity on a contact (a dict with "status") or a deal (one with "stage")."""
        key = "deal_id" if "stage" in on else "contact_id"
        body: dict[str, Any] = {
            "kind": "note",
            key: on["id"],
            "description": f"Activity {next(self._n)}",
            "occurred_at": (NOW - timedelta(hours=1)).isoformat(),
            **fields,
        }
        for name in ("occurred_at", "follow_up_date"):
            if isinstance(body.get(name), date):
                body[name] = body[name].isoformat()
        return ok(self.client.post("/api/activities", json=body), 201)

    def patch_deal(self, deal: dict[str, Any], **fields: Any) -> dict[str, Any]:
        if isinstance(fields.get("close_date"), date):
            fields["close_date"] = fields["close_date"].isoformat()
        return ok(self.client.patch(f"/api/deals/{deal['id']}", json=fields))


@pytest.fixture
def make(client: TestClient) -> Make:
    return Make(client)


class ServiceMake:
    """Make's builders, calling the services directly in one transaction instead of through the API.

    The records are made by the same code, without a request each, which is several times quicker
    for a test module that builds a lot of known data once.
    """

    def __init__(self, conn: Connection, today: date, stamp: Stamp) -> None:
        self.conn, self.today, self.stamp = conn, today, stamp
        self._n = count(1)
        bring_up_to_date(conn, PERSON["id"], PERSON["email"], PERSON["full_name"], stamp.now)

    def organization(self, **fields: Any) -> dict[str, Any]:
        body = OrganizationCreate.model_validate({"name": f"Organization {next(self._n)}", **fields})
        return organization_service.create_organization(self.conn, body, self.today, self.stamp)

    def contact(self, organization: dict[str, Any] | None = None, **fields: Any) -> dict[str, Any]:
        organization = organization or self.organization()
        values = {"name": f"Contact {next(self._n)}", "organization_id": organization["id"], **fields}
        body = ContactCreate.model_validate(values)
        return contact_service.create_contact(self.conn, body, self.today, self.stamp)

    def deal(self, contact: dict[str, Any] | None = None, **fields: Any) -> dict[str, Any]:
        contact = contact or self.contact()
        body = DealCreate.model_validate(
            {
                "name": f"Deal {next(self._n)}",
                "organization_id": contact["organization_id"],
                "contact_id": contact["id"],
                "value_usd": 10_000,
                **fields,
            }
        )
        return deal_service.create_deal(self.conn, body, self.today, self.stamp)

    def activity(self, on: dict[str, Any], **fields: Any) -> dict[str, Any]:
        key = "deal_id" if "stage" in on else "contact_id"
        values = {"kind": "note", key: on["id"], "description": f"Activity {next(self._n)}"}
        body = ActivityCreate.model_validate({**values, "occurred_at": NOW - timedelta(hours=1), **fields})
        return activity_service.create_activity(self.conn, body, self.stamp)

    def patch_deal(self, deal: dict[str, Any], **fields: Any) -> dict[str, Any]:
        body = DealUpdate.model_validate(fields)
        return deal_service.update_deal(self.conn, deal["id"], body, self.today, self.stamp)


@pytest.fixture
def client_for(engine: Engine) -> Iterator[Callable[..., TestClient]]:
    """A TestClient for another today, or another person, on the same database."""
    clients: list[TestClient] = []

    def build(today: date, now: datetime | None = None, person: dict[str, Any] | None = PERSON) -> TestClient:
        now = now or datetime(today.year, today.month, today.day, 15, 0, tzinfo=UTC)
        client = make_client(engine, today, now, person)
        client.__enter__()
        clients.append(client)
        return client

    yield build
    for client in clients:
        client.__exit__(None, None, None)


_setup_seconds = pytest.StashKey[float]()


@pytest.hookimpl(wrapper=True)
def pytest_runtest_makereport(item: pytest.Item) -> Generator[None, pytest.TestReport, pytest.TestReport]:
    """Fails a test that takes longer than the limit, setup included, because CI's machine is much slower."""
    report = yield
    if report.when == "setup":
        item.stash[_setup_seconds] = report.duration
    total = item.stash.get(_setup_seconds, 0.0) + report.duration
    if report.when == "call" and report.passed and total > TIME_LIMIT_SECONDS and not os.environ.get("CI"):
        report.outcome = "failed"
        report.longrepr = (
            f"This test took {total:.2f} seconds, setup included. Every unit test must take under "
            f"{TIME_LIMIT_SECONDS:.0f} second on this computer (spec 4.8): make it faster."
        )
    return report

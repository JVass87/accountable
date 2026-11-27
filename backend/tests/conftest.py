"""Each test gets a fresh database file and a TestClient whose today is Friday, November 27, 2026.

`make` has small builders for organizations, contacts, deals and activities, which go
through the API, so every record is made the way the app makes it.
"""

from collections.abc import Callable, Iterator
from datetime import UTC, date, datetime, timedelta
from itertools import count
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from accountable.api import get_now, get_today
from accountable.db import create_schema, make_engine
from accountable.main import create_app

TODAY = date(2026, 11, 27)
NOW = datetime(2026, 11, 27, 15, 0, tzinfo=UTC)


def days(n: int) -> date:
    """TODAY plus n days."""
    return TODAY + timedelta(days=n)


def make_client(engine: Engine, today: date = TODAY, now: datetime = NOW) -> TestClient:
    app: FastAPI = create_app(engine)
    app.dependency_overrides[get_today] = lambda: today
    app.dependency_overrides[get_now] = lambda: now
    return TestClient(app)


@pytest.fixture
def db_file(tmp_path):
    return tmp_path / "test.db"


@pytest.fixture
def engine(db_file) -> Iterator[Engine]:
    """An empty database: it has its tables, so the app doesn't load the sample data into it."""
    engine = make_engine(db_file)
    create_schema(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine: Engine) -> Iterator[TestClient]:
    with make_client(engine) as client:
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


@pytest.fixture
def client_for(engine: Engine) -> Iterator[Callable[..., TestClient]]:
    """A TestClient for another today, on the same database."""
    clients: list[TestClient] = []

    def build(today: date, now: datetime | None = None) -> TestClient:
        now = now or datetime(today.year, today.month, today.day, 15, 0, tzinfo=UTC)
        client = make_client(engine, today, now)
        client.__enter__()
        clients.append(client)
        return client

    yield build
    for client in clients:
        client.__exit__(None, None, None)

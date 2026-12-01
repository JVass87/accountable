"""What each request gets: its transaction, and today and now (spec 4.5)."""

from collections.abc import Iterator
from datetime import date, datetime
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection

from . import clock


def get_conn(request: Request) -> Iterator[Connection]:
    """One transaction per request: committed if the route succeeds, rolled back if it raises."""
    with request.app.state.engine.begin() as conn:
        yield conn


def get_today() -> date:
    return clock.today()


def get_now() -> datetime:
    return clock.now_utc()


# scope="function" commits before the response is sent, so the next request sees the change.
Conn = Annotated[Connection, Depends(get_conn, scope="function")]
Today = Annotated[date, Depends(get_today)]
Now = Annotated[datetime, Depends(get_now)]

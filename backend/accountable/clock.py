"""The one place the backend asks for the date and time.

"Today" is the team's (decision 14), not the server's: Render's clock runs on UTC.
Every rule takes `today` (and a `Stamp` where it records a change) as an argument,
so tests can pass a fixed date.
"""

from datetime import UTC, date, datetime

from .settings import time_zone


def now_utc() -> datetime:
    """The current time, in UTC."""
    return datetime.now(UTC)


def today(now: datetime | None = None) -> date:
    """The day it is in the team's time zone at `now`, which defaults to the current time."""
    return (now or now_utc()).astimezone(time_zone()).date()

"""The one place the backend asks for the date and time.

Every rule takes `today` (and `now` where it records a time) as an argument,
so tests can pass a fixed date.
"""

from datetime import UTC, date, datetime


def today() -> date:
    """Today's date on this computer."""
    return date.today()


def now_utc() -> datetime:
    """The current time, in UTC."""
    return datetime.now(UTC)

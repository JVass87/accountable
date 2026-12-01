"""Today is the team's, in its time zone, not the server's UTC clock (decision 14)."""

from datetime import UTC, date, datetime

from accountable import clock


def test_late_on_a_winter_evening_in_utc_it_is_already_tomorrow_in_paris(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TIME_ZONE", raising=False)
    # Paris is UTC+1 in winter.
    assert clock.today(datetime(2026, 11, 27, 23, 30, tzinfo=UTC)) == date(2026, 11, 28)
    assert clock.today(datetime(2026, 11, 27, 22, 59, tzinfo=UTC)) == date(2026, 11, 27)


def test_late_on_a_summer_evening_in_utc_it_is_already_tomorrow_in_paris(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TIME_ZONE", raising=False)
    # Paris is UTC+2 in summer.
    assert clock.today(datetime(2026, 7, 14, 22, 30, tzinfo=UTC)) == date(2026, 7, 15)
    assert clock.today(datetime(2026, 7, 14, 21, 59, tzinfo=UTC)) == date(2026, 7, 14)


def test_another_time_zone_can_be_set(monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TIME_ZONE", "America/Los_Angeles")
    assert clock.today(datetime(2026, 11, 28, 5, 0, tzinfo=UTC)) == date(2026, 11, 27)


def test_now_is_in_utc():
    assert clock.now_utc().tzinfo is UTC

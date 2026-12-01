"""Loading the sample data, and the accountable-seed command (`npm run seed`)."""

import argparse
import sys
import unicodedata
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise
from pathlib import Path

from sqlalchemy import Connection, delete, insert

from . import clock
from .db import insert_row, make_engine, migrate
from .sample_data import (
    CONTACT_NOTES,
    DEAL_NOTES,
    DEALS,
    FOLLOW_UPS,
    ORGANIZATIONS,
    PEOPLE,
    RECENT,
    TEAMMATES,
    ActivitySpec,
    DealSpec,
    Loaded,
    closed_on,
    teammate,
)
from .services.users import bring_up_to_date
from .settings import db_path, repo_root, testing, time_zone
from .stages import CLOSED_STAGES, OPEN_STAGES, STAGE_KEYS, USUAL_PROBABILITY, stage_change_description
from .stamp import Stamp
from .tables import activities, contacts, deals, organizations

TEST_MODE_ONLY = (
    "npm run seed resets only the test data, with ACCOUNTABLE_TESTING=1. "
    "It never replaces your team's data on Supabase."
)
CANCELLED = "Cancelled. Nothing was changed."
DONE = "Done. The sample data is loaded. Refresh the browser to see it."


def question(path: Path) -> str:
    """The question before a reset, naming the test's own file."""
    shown = path.relative_to(repo_root()).as_posix() if path.is_relative_to(repo_root()) else str(path)
    return f"This replaces the test data in {shown} with the sample data. Type yes to continue: "


AREA_CODES = ("312", "617", "206", "512", "303", "919", "414", "503")


class Clock:
    """Times relative to the load: days and hours in the team's time zone, or minutes before now."""

    def __init__(self, today: date, now: datetime) -> None:
        self.today = today
        self.now = now
        self.zone = time_zone()
        # Nothing generated is later than this, so every entry is in the past.
        self.latest = now - timedelta(minutes=20)

    def local(self, days_ago: int, hour: int, minute: int = 0) -> datetime:
        day = self.today - timedelta(days=days_ago)
        return min(datetime.combine(day, time(hour, minute), tzinfo=self.zone).astimezone(UTC), self.latest)

    def at(self, spec: tuple[str | int, ...]) -> datetime:
        if spec[0] == "min":
            return self.now - timedelta(minutes=int(spec[1]))
        days_ago, hour, minute = spec
        return self.local(int(days_ago), int(hour), int(minute))


def _email(name: str, domain: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    first, *rest = plain.replace("'", "").split()
    return f"{first}.{rest[-1]}@{domain}"


def _path(spec: DealSpec) -> tuple[str, ...]:
    if spec.path:
        return spec.path
    if spec.stage in OPEN_STAGES:
        return STAGE_KEYS[: STAGE_KEYS.index(spec.stage) + 1]
    if spec.stage == "won":
        return ("new", "qualified", "proposal", "negotiation", "won")
    return ("new", "lost")


def _added_and_changed(added: Stamp, changed: Stamp | None) -> dict[str, object]:
    """Who added a record and when, and who changed it last, if someone has since."""
    return {**added.added(), **(changed.changed() if changed else {})}


def _load_organizations(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    for i, org in enumerate(ORGANIZATIONS):
        days_ago = 300 - i * 9
        added = Stamp(clock_.local(days_ago, 10), teammate(i).id)
        # Every fourth one was changed later by the next teammate, so its page shows both.
        changed = Stamp(clock_.local(days_ago - 40, 15), teammate(i + 1).id) if i % 4 == 1 else None
        loaded.organizations[org.key] = insert_row(
            conn,
            organizations,
            name=org.name,
            website=f"https://{org.domain}",
            industry=org.industry,
            notes=org.notes,
            **_added_and_changed(added, changed),
        )


def _load_contacts(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    domains = {org.key: org.domain for org in ORGANIZATIONS}
    for i, person in enumerate(PEOPLE):
        days_ago = 290 - i * 5
        added = Stamp(clock_.local(days_ago, 11), teammate(i + 1).id)
        changed = Stamp(clock_.local(days_ago - 12, 16), teammate(i + 2).id) if i % 5 == 2 else None
        phone = f"({AREA_CODES[i % len(AREA_CODES)]}) 555-01{i:02d}" if person.has_phone else None
        loaded.contacts[person.key] = insert_row(
            conn,
            contacts,
            organization_id=loaded.organizations[person.org],
            name=person.name,
            email=_email(person.name, domains[person.org]),
            phone=phone,
            job_title=person.job_title,
            status=person.status,
            **_added_and_changed(added, changed),
        )


def _stage_change_times(spec: DealSpec, index: int, close_date: date, clock_: Clock, moves: int) -> list[datetime]:
    """When each of the deal's stage changes happened, oldest first."""
    if moves == 0:
        return []
    if spec.last_move is not None:
        last = clock_.at(spec.last_move)
    elif spec.stage in CLOSED_STAGES:
        last = clock_.local((clock_.today - close_date).days, 14 + index % 3, 15)
    else:
        last = clock_.local(6 + (index * 7) % 38, 9 + index % 8, (index * 13) % 60)
    times = [last]
    for step in range(moves - 1):
        times.append(times[-1] - timedelta(days=8 + (index * 3 + step * 5) % 9, hours=(index + step) % 5))
    return list(reversed(times))


def _load_deals(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    person_org = {p.key: p.org for p in PEOPLE}
    positions: dict[str, list[tuple[date, int]]] = {}
    stage_changes: list[dict[str, object]] = []
    for index, spec in enumerate(DEALS):
        if spec.stage in CLOSED_STAGES:
            assert spec.when is not None
            close_date = closed_on(clock_.today, spec.when)
        else:
            assert spec.close_in_days is not None
            close_date = clock_.today + timedelta(days=spec.close_in_days)
        path = _path(spec)
        assert path[0] == "new" and path[-1] == spec.stage
        moves = _stage_change_times(spec, index, close_date, clock_, len(path) - 1)
        created = (moves[0] if moves else clock_.local(4 + (index * 9) % 50, 10)) - timedelta(days=2)
        updated = moves[-1] if moves else created
        probability = USUAL_PROBABILITY[spec.stage]
        if spec.probability is not None and spec.stage in OPEN_STAGES:
            probability = spec.probability
        # Whoever added a deal also moved it each time, so its history reads as one person's work.
        by = teammate(index).id

        deal_id = insert_row(
            conn,
            deals,
            name=spec.name,
            organization_id=loaded.organizations[person_org[spec.contact]],
            contact_id=loaded.contacts[spec.contact],
            stage=spec.stage,
            value_usd=spec.value,
            probability=probability,
            close_date=close_date,
            board_position=0,
            **_added_and_changed(Stamp(created, by), Stamp(updated, by)),
        )
        loaded.deals[spec.key] = deal_id
        positions.setdefault(spec.stage, []).append((close_date, deal_id))

        for (from_stage, to_stage), when in zip(pairwise(path), moves, strict=True):
            stage_changes.append(
                {
                    "kind": "stage_change",
                    "deal_id": deal_id,
                    "contact_id": None,
                    "description": stage_change_description(from_stage, to_stage),
                    "occurred_at": when,
                    "follow_up_date": None,
                    "follow_up_done": False,
                    "from_stage": from_stage,
                    "to_stage": to_stage,
                    **Stamp(when, by).added(),
                }
            )
    # All at once: their ids aren't needed, and one statement is much quicker than a hundred.
    conn.execute(insert(activities), stage_changes)

    # Open columns keep the listed order; Won and Lost show the most recently closed first.
    for stage, items in positions.items():
        ordered = sorted(items, key=lambda item: item[0], reverse=True) if stage in CLOSED_STAGES else items
        for position, (_, deal_id) in enumerate(ordered):
            conn.execute(deals.update().where(deals.c.id == deal_id).values(board_position=position))


def _activity_row(clock_: Clock, loaded: Loaded, spec: ActivitySpec, by: str) -> dict[str, object]:
    when = clock_.at(spec.at)
    follow_up = clock_.today + timedelta(days=spec.follow_up_in_days) if spec.follow_up_in_days is not None else None
    return {
        "kind": spec.kind,
        "contact_id": loaded.contacts[spec.contact] if spec.contact else None,
        "deal_id": loaded.deals[spec.deal] if spec.deal else None,
        "description": spec.description,
        "occurred_at": when,
        "follow_up_date": follow_up,
        "follow_up_done": spec.done,
        "from_stage": None,
        "to_stage": None,
        **Stamp(when, by).added(),
    }


def _load_activities(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    logged = [*RECENT, *FOLLOW_UPS]
    for i, (key, (kind, text)) in enumerate(CONTACT_NOTES.items()):
        at = (6 + (i * 11) % 80, 9 + (i * 5) % 8, (i * 17) % 60)
        logged.append(ActivitySpec(kind, text, contact=key, at=at))
    for i, (key, (kind, text)) in enumerate(DEAL_NOTES.items()):
        at = (6 + (i * 13) % 60, 10 + (i * 3) % 7, (i * 23) % 60)
        logged.append(ActivitySpec(kind, text, deal=key, at=at))
    conn.execute(
        insert(activities), [_activity_row(clock_, loaded, spec, teammate(i).id) for i, spec in enumerate(logged)]
    )


def delete_everything(conn: Connection) -> None:
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))


def load_sample_data(conn: Connection, today: date, now: datetime) -> None:
    """Delete every record and load the sample data, in the caller's transaction.

    People are never deleted (decision 15); the teammates are added, or brought up to date.
    """
    clock_ = Clock(today, now)
    loaded = Loaded()
    delete_everything(conn)
    for person in TEAMMATES:
        bring_up_to_date(conn, person.id, person.email, person.full_name, now)
    _load_organizations(conn, clock_, loaded)
    _load_contacts(conn, clock_, loaded)
    _load_deals(conn, clock_, loaded)
    _load_activities(conn, clock_, loaded)


def _confirmed(path: Path) -> bool:
    try:
        answer = input(question(path))
    except EOFError:
        answer = ""
    return answer.rstrip("\r") == "yes"


def main(argv: list[str] | None = None) -> int:
    """The accountable-seed command, in test mode only. Goes ahead only on exactly `yes`, or with --yes."""
    parser = argparse.ArgumentParser(prog="npm run seed", description="Reset the test data to the sample data.")
    parser.add_argument("--yes", action="store_true", help="skip the question (for tests)")
    args = parser.parse_args(argv)

    if not testing():
        print(TEST_MODE_ONLY)
        return 1
    path = db_path()
    if not args.yes and not _confirmed(path):
        print(CANCELLED)
        return 0

    engine = make_engine(path)
    try:
        with engine.begin() as conn:
            migrate(conn)
            load_sample_data(conn, clock.today(), clock.now_utc())
    finally:
        engine.dispose()
    print(DONE)
    return 0


if __name__ == "__main__":
    sys.exit(main())

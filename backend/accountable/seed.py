"""Loading the sample data, and the accountable-seed command (`npm run seed`)."""

import argparse
import sys
import unicodedata
from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import Connection, Engine, delete, insert

from . import clock
from .db import create_schema, has_schema, make_engine
from .sample_data import (
    CONTACT_NOTES,
    DEAL_NOTES,
    DEALS,
    FOLLOW_UPS,
    ORGANIZATIONS,
    PEOPLE,
    RECENT,
    ActivitySpec,
    DealSpec,
    Loaded,
    closed_on,
)
from .settings import db_path
from .stages import CLOSED_STAGES, OPEN_STAGES, STAGE_KEYS, USUAL_PROBABILITY, stage_change_description
from .tables import activities, contacts, deals, organizations

WARNING = "This replaces every change you've made with the sample data. Type yes to continue: "
CANCELLED = "Cancelled. Nothing was changed."
DONE = "Done. The sample data is loaded. Refresh the browser to see it."

AREA_CODES = ("312", "617", "206", "512", "303", "919", "414", "503")


class Clock:
    """Times relative to the load: local days and hours, or minutes before now."""

    def __init__(self, today: date, now: datetime) -> None:
        self.today = today
        self.now = now
        # Nothing generated is later than this, so every entry is in the past.
        self.latest = now - timedelta(minutes=20)

    def local(self, days_ago: int, hour: int, minute: int = 0) -> datetime:
        naive = datetime.combine(self.today - timedelta(days=days_ago), time(hour, minute))
        return min(naive.astimezone().astimezone(UTC), self.latest)

    def at(self, spec: tuple) -> datetime:  # type: ignore[type-arg]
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


def _load_organizations(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    for i, org in enumerate(ORGANIZATIONS):
        created = clock_.local(300 - i * 9, 10)
        loaded.organizations[org.key] = conn.execute(
            insert(organizations).values(
                name=org.name,
                website=f"https://{org.domain}",
                industry=org.industry,
                notes=org.notes,
                created_at=created,
                updated_at=created,
            )
        ).inserted_primary_key[0]


def _load_contacts(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    domains = {org.key: org.domain for org in ORGANIZATIONS}
    for i, person in enumerate(PEOPLE):
        created = clock_.local(290 - i * 5, 11)
        phone = f"({AREA_CODES[i % len(AREA_CODES)]}) 555-01{i:02d}" if person.has_phone else None
        loaded.contacts[person.key] = conn.execute(
            insert(contacts).values(
                organization_id=loaded.organizations[person.org],
                name=person.name,
                email=_email(person.name, domains[person.org]),
                phone=phone,
                job_title=person.job_title,
                status=person.status,
                created_at=created,
                updated_at=created,
            )
        ).inserted_primary_key[0]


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

        deal_id = conn.execute(
            insert(deals).values(
                name=spec.name,
                organization_id=loaded.organizations[person_org[spec.contact]],
                contact_id=loaded.contacts[spec.contact],
                stage=spec.stage,
                value_usd=spec.value,
                probability=probability,
                close_date=close_date,
                board_position=0,
                created_at=created,
                updated_at=updated,
            )
        ).inserted_primary_key[0]
        loaded.deals[spec.key] = deal_id
        positions.setdefault(spec.stage, []).append((close_date, deal_id))

        for (from_stage, to_stage), when in zip(zip(path, path[1:]), moves, strict=True):
            conn.execute(
                insert(activities).values(
                    kind="stage_change",
                    deal_id=deal_id,
                    contact_id=None,
                    description=stage_change_description(from_stage, to_stage),
                    occurred_at=when,
                    follow_up_date=None,
                    follow_up_done=False,
                    from_stage=from_stage,
                    to_stage=to_stage,
                    created_at=when,
                    updated_at=when,
                )
            )

    # Open columns keep the listed order; Won and Lost show the most recently closed first.
    for stage, items in positions.items():
        ordered = sorted(items, key=lambda item: item[0], reverse=True) if stage in CLOSED_STAGES else items
        for position, (_, deal_id) in enumerate(ordered):
            conn.execute(deals.update().where(deals.c.id == deal_id).values(board_position=position))


def _insert_activity(conn: Connection, clock_: Clock, loaded: Loaded, spec: ActivitySpec) -> None:
    when = clock_.at(spec.at)
    follow_up = clock_.today + timedelta(days=spec.follow_up_in_days) if spec.follow_up_in_days is not None else None
    conn.execute(
        insert(activities).values(
            kind=spec.kind,
            contact_id=loaded.contacts[spec.contact] if spec.contact else None,
            deal_id=loaded.deals[spec.deal] if spec.deal else None,
            description=spec.description,
            occurred_at=when,
            follow_up_date=follow_up,
            follow_up_done=spec.done,
            from_stage=None,
            to_stage=None,
            created_at=when,
            updated_at=when,
        )
    )


def _load_activities(conn: Connection, clock_: Clock, loaded: Loaded) -> None:
    for spec in [*RECENT, *FOLLOW_UPS]:
        _insert_activity(conn, clock_, loaded, spec)
    for i, (key, (kind, text)) in enumerate(CONTACT_NOTES.items()):
        at = (6 + (i * 11) % 80, 9 + (i * 5) % 8, (i * 17) % 60)
        _insert_activity(conn, clock_, loaded, ActivitySpec(kind, text, contact=key, at=at))
    for i, (key, (kind, text)) in enumerate(DEAL_NOTES.items()):
        at = (6 + (i * 13) % 60, 10 + (i * 3) % 7, (i * 23) % 60)
        _insert_activity(conn, clock_, loaded, ActivitySpec(kind, text, deal=key, at=at))


def delete_everything(conn: Connection) -> None:
    for table in (activities, deals, contacts, organizations):
        conn.execute(delete(table))


def load_sample_data(engine: Engine, today: date, now: datetime) -> None:
    """Delete everything and load the sample data, in one transaction."""
    clock_ = Clock(today, now)
    loaded = Loaded()
    with engine.begin() as conn:
        delete_everything(conn)
        _load_organizations(conn, clock_, loaded)
        _load_contacts(conn, clock_, loaded)
        _load_deals(conn, clock_, loaded)
        _load_activities(conn, clock_, loaded)


def main(argv: list[str] | None = None) -> int:
    """The accountable-seed command. Goes ahead only on exactly `yes`, or with --yes."""
    parser = argparse.ArgumentParser(prog="npm run seed", description="Reset Accountable to the sample data.")
    parser.add_argument("--yes", action="store_true", help="skip the question (for tests)")
    args = parser.parse_args(argv)

    if not args.yes:
        try:
            answer = input(WARNING)
        except EOFError:
            answer = ""
        if answer.rstrip("\r") != "yes":
            print(CANCELLED)
            return 0

    engine = make_engine(db_path())
    try:
        if not has_schema(engine):
            create_schema(engine)
        load_sample_data(engine, clock.today(), clock.now_utc())
    finally:
        engine.dispose()
    print(DONE)
    return 0


if __name__ == "__main__":
    sys.exit(main())

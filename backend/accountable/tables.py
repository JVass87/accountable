"""The five tables, in SQLAlchemy Core (spec 4.2).

Types are ones that work in both SQLite and PostgreSQL. Times are stored in UTC.
A change to these tables needs a migration in `migrations/versions/` too, and
`test_migrations.py` checks that the two agree.
"""

from datetime import UTC, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    Table,
    Text,
    TypeDecorator,
    func,
)

from .stages import ACTIVITY_KINDS, CONTACT_STATUSES, STAGE_KEYS

metadata = MetaData()


class UTCDateTime(TypeDecorator[datetime]):
    """A timestamp stored as UTC without a zone, and read back as an aware UTC datetime."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Times must carry a time zone")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        return value.replace(tzinfo=UTC)


def _one_of(column: str, values: tuple[str, ...]) -> CheckConstraint:
    quoted = ", ".join(f"'{v}'" for v in values)
    return CheckConstraint(f"{column} IN ({quoted})", name=f"{column}_valid")


def _timestamps() -> list[Column]:
    return [
        Column("created_at", UTCDateTime, nullable=False),
        Column("updated_at", UTCDateTime, nullable=False),
    ]


def _recorded() -> list[Column]:
    """When the record was added and last changed, and by whom (spec 3.14)."""
    return [
        *_timestamps(),
        Column("created_by", Text, ForeignKey("users.id"), nullable=False),
        Column("updated_by", Text, ForeignKey("users.id"), nullable=False),
    ]


# Everyone who has signed in, and the sample data's made-up teammates (decision 15).
# `id` is the person's Supabase user id. Nobody is ever deleted from it.
users = Table(
    "users",
    metadata,
    Column("id", Text, primary_key=True),
    Column("email", Text, nullable=False),
    Column("full_name", Text),
    *_timestamps(),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("website", Text),
    Column("industry", Text),
    Column("notes", Text),
    *_recorded(),
)
Index("organizations_name_unique", func.lower(organizations.c.name), unique=True)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False, index=True),
    Column("name", Text, nullable=False),
    Column("email", Text),
    Column("phone", Text),
    Column("job_title", Text),
    Column("status", Text, nullable=False),
    *_recorded(),
    _one_of("status", CONTACT_STATUSES),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", Text, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False, index=True),
    Column("contact_id", Integer, ForeignKey("contacts.id"), nullable=False, index=True),
    Column("stage", Text, nullable=False, index=True),
    Column("value_usd", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, nullable=False, index=True),
    Column("board_position", Integer, nullable=False),
    *_recorded(),
    _one_of("stage", STAGE_KEYS),
    CheckConstraint("value_usd >= 0", name="value_usd_not_negative"),
    CheckConstraint("probability >= 0 AND probability <= 100", name="probability_range"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", Text, nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id"), index=True),
    Column("deal_id", Integer, ForeignKey("deals.id"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", UTCDateTime, nullable=False),
    Column("follow_up_date", Date, index=True),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    Column("from_stage", Text),
    Column("to_stage", Text),
    *_recorded(),
    _one_of("kind", ACTIVITY_KINDS),
    CheckConstraint(
        "(contact_id IS NULL) <> (deal_id IS NULL)",
        name="activity_on_one_record",
    ),
)

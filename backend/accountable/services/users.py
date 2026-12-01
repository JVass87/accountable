"""People, kept in Accountable's own database so every record can name who added it (decision 15)."""

from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, Connection, FromClause, Table, func, select, update
from sqlalchemy.dialects import postgresql, sqlite

from ..tables import users


def bring_up_to_date(conn: Connection, person_id: str, email: str, full_name: str | None, now: datetime) -> None:
    """Add the person, or change their email or name, writing only when one of them has changed."""
    row = conn.execute(select(users.c.email, users.c.full_name).where(users.c.id == person_id)).first()
    if row is None:
        _add(conn, {"id": person_id, "email": email, "full_name": full_name, "created_at": now, "updated_at": now})
    elif (row.email, row.full_name) != (email, full_name):
        conn.execute(
            update(users).where(users.c.id == person_id).values(email=email, full_name=full_name, updated_at=now)
        )


def _add(conn: Connection, values: dict[str, Any]) -> None:
    # A person's first requests can arrive together; the one that loses the race adds nothing.
    dialect = postgresql if conn.dialect.name == "postgresql" else sqlite
    conn.execute(dialect.insert(users).values(**values).on_conflict_do_nothing(index_elements=["id"]))


def display_name(person: FromClause) -> ColumnElement[str]:
    """How the app names a person: their full name, or their email address (spec 3.14)."""
    return func.coalesce(person.c.full_name, person.c.email)


def join_people(table: Table, from_: FromClause) -> tuple[FromClause, list[ColumnElement[str]]]:
    """`from_` joined to who added each row of `table` and who changed it last, with their names' columns.

    The response models nest the names with the ids, as `created_by` and `updated_by` ({id, name}).
    """
    added = users.alias(f"{table.name}_added_by")
    changed = users.alias(f"{table.name}_changed_by")
    joined = from_.join(added, added.c.id == table.c.created_by).join(changed, changed.c.id == table.c.updated_by)
    names = [display_name(added).label("created_by_name"), display_name(changed).label("updated_by_name")]
    return joined, names

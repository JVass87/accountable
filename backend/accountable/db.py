"""The SQLite engine, the schema, and inserting a row."""

from pathlib import Path
from typing import Any

from sqlalchemy import Connection, Engine, Table, create_engine, event, insert, inspect
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.pool import ConnectionPoolEntry

from .tables import metadata


def make_engine(path: Path | str) -> Engine:
    """An engine for the SQLite file at `path`, creating its folder if it's missing."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"timeout": 5, "check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection: DBAPIConnection, _record: ConnectionPoolEntry) -> None:
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    return engine


def has_schema(engine: Engine) -> bool:
    return inspect(engine).has_table("organizations")


def create_schema(engine: Engine) -> None:
    metadata.create_all(engine)


def insert_row(conn: Connection, table: Table, **values: Any) -> int:
    """Insert one row into `table` and return its id."""
    primary_key = conn.execute(insert(table).values(**values)).inserted_primary_key
    # SQLAlchemy always sets it for a one-row insert like this one.
    if primary_key is None:
        raise RuntimeError(f"Inserting into {table.name} didn't give the new row's id.")
    return primary_key[0]

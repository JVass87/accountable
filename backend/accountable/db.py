"""The database engine, the migrations, and inserting a row (spec 4.2 and 4.5)."""

import sqlite3
from functools import cache
from pathlib import Path
from typing import Any, cast

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, Engine, Table, create_engine, event, insert, inspect
from sqlalchemy.engine import make_url
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.pool import ConnectionPoolEntry

from . import clock
from .settings import database_url, db_path, testing
from .tables import metadata

MIGRATIONS = Path(__file__).parent / "migrations"


def make_engine(target: Path | str) -> Engine:
    """An engine for a PostgreSQL address (postgresql://...), or for the SQLite file at a path."""
    if isinstance(target, str) and target.startswith(("postgresql:", "postgres:")):
        return _postgres_engine(target)
    return _sqlite_engine(Path(target))


def app_engine() -> Engine:
    """The app's database: Supabase's PostgreSQL, or in test mode a SQLite file (decision 12)."""
    return make_engine(db_path() if testing() else database_url())


def _postgres_engine(url: str) -> Engine:
    # Supabase gives a postgresql:// address; psycopg 3 is the driver installed.
    psycopg_url = make_url(url).set(drivername="postgresql+psycopg")
    return create_engine(
        psycopg_url,
        # The session pooler allows few connections on the free plan (spec 4.10),
        # and closes idle ones, so each is checked before use.
        pool_size=3,
        max_overflow=2,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 10},
    )


def _sqlite_engine(path: Path) -> Engine:
    path.parent.mkdir(parents=True, exist_ok=True)
    # autocommit=False puts table changes in the transaction too, as PostgreSQL does, so a
    # first start that fails half-way leaves nothing behind (Python's default runs them outside it).
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"timeout": 5, "check_same_thread": False, "autocommit": False},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_connection: DBAPIConnection, _record: ConnectionPoolEntry) -> None:
        run_outside_a_transaction(dbapi_connection, "PRAGMA foreign_keys=ON", "PRAGMA busy_timeout=5000")

    return engine


def run_outside_a_transaction(dbapi_connection: DBAPIConnection, *pragmas: str) -> None:
    """SQLite ignores some pragmas inside a transaction, and with autocommit=False one is always open."""
    connection = cast(sqlite3.Connection, dbapi_connection)
    connection.autocommit = True
    for pragma in pragmas:
        connection.execute(pragma)
    connection.autocommit = False


# ---------- Migrations ----------


@cache
def _scripts() -> ScriptDirectory:
    return ScriptDirectory(str(MIGRATIONS))


def alembic_config(**attributes: Any) -> Config:
    """Alembic's settings, in code: the migrations folder, and what env.py reads."""
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS))
    config.attributes.update(attributes)
    return config


def is_up_to_date(conn: Connection) -> bool:
    return MigrationContext.configure(conn).get_current_revision() == _scripts().get_current_head()


def has_schema(conn: Connection) -> bool:
    return inspect(conn).has_table("organizations")


def migrate(conn: Connection) -> bool:
    """Run the migrations not yet run, in order, in the caller's transaction. True if that created the tables."""
    if is_up_to_date(conn):
        return False
    is_new = not has_schema(conn)
    command.upgrade(alembic_config(connection=conn), "head")
    return is_new


def prepare_database(engine: Engine) -> None:
    """Run the migrations not yet run, and load the sample data if that created the tables.

    Both happen in one transaction, so on PostgreSQL a first start that fails half-way
    leaves the database as it was, and the next start tries again. A database whose
    records have all been deleted is left empty.
    """
    from .seed import load_sample_data  # seed.py imports this module

    with engine.begin() as conn:
        if migrate(conn):
            load_sample_data(conn, clock.today(), clock.now_utc())


def create_schema(engine: Engine) -> None:
    """The tables straight from tables.py, marked as migrated. Quicker than migrating, for the unit tests."""
    with engine.begin() as conn:
        metadata.create_all(conn)
        MigrationContext.configure(conn).stamp(_scripts(), "head")


def insert_row(conn: Connection, table: Table, **values: Any) -> int:
    """Insert one row into `table` and return its id."""
    primary_key = conn.execute(insert(table).values(**values)).inserted_primary_key
    # SQLAlchemy always sets it for a one-row insert like this one.
    if primary_key is None:
        raise RuntimeError(f"Inserting into {table.name} didn't give the new row's id.")
    return primary_key[0]

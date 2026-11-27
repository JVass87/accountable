"""The SQLite engine and the schema."""

from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect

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
    def _on_connect(dbapi_connection, _record):  # type: ignore[no-untyped-def]
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

    return engine


def has_schema(engine: Engine) -> bool:
    return inspect(engine).has_table("organizations")


def create_schema(engine: Engine) -> None:
    metadata.create_all(engine)

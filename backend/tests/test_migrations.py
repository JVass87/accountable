"""The migrations build the tables of tables.py, run once each, and turn on row-level security (spec 4.2)."""

import io

from accountable.db import alembic_config, create_schema, has_schema, make_engine, prepare_database
from accountable.tables import metadata
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Engine, inspect, text

TABLES = ("users", "organizations", "contacts", "deals", "activities")


def migrated(path) -> Engine:
    engine = make_engine(path)
    with engine.begin() as conn:
        command.upgrade(alembic_config(connection=conn), "head")
    return engine


def schema(engine: Engine) -> list[tuple[str, str, str]]:
    """Every table and index, as SQLite stores their SQL."""
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name"))
        return [tuple(row) for row in rows]


def offline_sql(dialect_name: str) -> str:
    """The SQL the migrations would run on that kind of database, without a database."""
    config = alembic_config(dialect_name=dialect_name)
    config.output_buffer = io.StringIO()
    command.upgrade(config, "head", sql=True)
    return config.output_buffer.getvalue()


def test_the_migrations_build_the_same_tables_columns_and_indexes_as_tables_py(tmp_path):
    engine = migrated(tmp_path / "migrated.db")
    with engine.connect() as conn:
        differences = compare_metadata(MigrationContext.configure(conn, opts={"compare_type": True}), metadata)
    engine.dispose()
    assert differences == []


def test_the_same_checks_and_the_unique_name_index(tmp_path):
    """Alembic's comparison leaves out checks, and indexes on an expression, which SQLite can't reflect."""
    engines = [migrated(tmp_path / "migrated.db"), make_engine(tmp_path / "created.db")]
    create_schema(engines[1])

    def checks_and_name_index(engine: Engine):
        with engine.connect() as conn:
            checks = {table: inspect(conn).get_check_constraints(table) for table in TABLES}
            index = conn.scalar(text("SELECT sql FROM sqlite_master WHERE name = 'organizations_name_unique'"))
        return checks, " ".join(index.split()).replace('"', "")

    migrated_schema, created_schema = (checks_and_name_index(engine) for engine in engines)
    for engine in engines:
        engine.dispose()
    assert migrated_schema == created_schema
    assert migrated_schema[1] == "CREATE UNIQUE INDEX organizations_name_unique ON organizations (lower(name))"


def test_running_them_again_changes_nothing(tmp_path):
    engine = migrated(tmp_path / "twice.db")
    before = schema(engine)
    with engine.begin() as conn:
        command.upgrade(alembic_config(connection=conn), "head")
        assert MigrationContext.configure(conn).get_current_revision() == "0002"
    assert schema(engine) == before
    engine.dispose()


def test_the_unit_tests_quick_schema_counts_as_migrated(tmp_path):
    engine = make_engine(tmp_path / "quick.db")
    create_schema(engine)
    prepare_database(engine)
    with engine.connect() as conn:
        assert has_schema(conn)
        assert conn.scalar(text("SELECT count(*) FROM organizations")) == 0
    engine.dispose()


def test_row_level_security_is_turned_on_for_every_table_on_postgresql():
    sql = offline_sql("postgresql")
    for table in (*TABLES, "alembic_version"):
        assert f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY" in sql
    assert "CREATE UNIQUE INDEX organizations_name_unique ON organizations (lower(name))" in sql


def test_row_level_security_does_nothing_on_sqlite():
    sql = offline_sql("sqlite")
    assert "CREATE TABLE organizations" in sql
    assert "ROW LEVEL SECURITY" not in sql

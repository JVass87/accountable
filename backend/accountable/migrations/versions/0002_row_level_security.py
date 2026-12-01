"""Row-level security on every table, on PostgreSQL (spec 4.2).

With it on and no policies, Supabase's Data API serves nothing to anyone holding the
publishable key, which is public. The backend connects as the tables' owner, which it
doesn't restrict. SQLAlchemy has no way to say this, so it's the one place with raw SQL.
SQLite has no such thing, so there it does nothing.

Revision ID: 0002
"""

from alembic import op

revision = "0002"
down_revision = "0001"

# Alembic's own table is in the same schema, so the Data API would serve it too.
TABLES = ("users", "organizations", "contacts", "deals", "activities", "alembic_version")


def upgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")

"""Alembic's environment, configured in code by `db.py`, with no alembic.ini (spec 4.2).

The migrations run on the connection `db.py` hands over, inside its transaction, so on
PostgreSQL they and the first load of the sample data happen together or not at all.
"""

from alembic import context

config = context.config

if context.is_offline_mode():
    # Prints the SQL instead of running it. test_migrations.py reads what PostgreSQL would get.
    context.configure(dialect_name=config.attributes["dialect_name"], literal_binds=True)
else:
    context.configure(connection=config.attributes["connection"])

with context.begin_transaction():
    context.run_migrations()

"""The five tables of spec 4.2: users, organizations, contacts, deals and activities.

Revision ID: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None


def _recorded() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("created_by", sa.Text(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("updated_by", sa.Text(), sa.ForeignKey("users.id"), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Text(), primary_key=True),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text()),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )

    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("website", sa.Text()),
        sa.Column("industry", sa.Text()),
        sa.Column("notes", sa.Text()),
        *_recorded(),
    )
    op.create_index("organizations_name_unique", "organizations", [sa.text("lower(name)")], unique=True)

    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("email", sa.Text()),
        sa.Column("phone", sa.Text()),
        sa.Column("job_title", sa.Text()),
        sa.Column("status", sa.Text(), nullable=False),
        *_recorded(),
        sa.CheckConstraint("status IN ('lead', 'qualified', 'customer')", name="status_valid"),
    )
    op.create_index("ix_contacts_organization_id", "contacts", ["organization_id"])

    op.create_table(
        "deals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id"), nullable=False),
        sa.Column("stage", sa.Text(), nullable=False),
        sa.Column("value_usd", sa.Integer(), nullable=False),
        sa.Column("probability", sa.Integer(), nullable=False),
        sa.Column("close_date", sa.Date(), nullable=False),
        sa.Column("board_position", sa.Integer(), nullable=False),
        *_recorded(),
        sa.CheckConstraint(
            "stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')", name="stage_valid"
        ),
        sa.CheckConstraint("value_usd >= 0", name="value_usd_not_negative"),
        sa.CheckConstraint("probability >= 0 AND probability <= 100", name="probability_range"),
    )
    for column in ("organization_id", "contact_id", "stage", "close_date"):
        op.create_index(f"ix_deals_{column}", "deals", [column])

    op.create_table(
        "activities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id")),
        sa.Column("deal_id", sa.Integer(), sa.ForeignKey("deals.id")),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("follow_up_date", sa.Date()),
        sa.Column("follow_up_done", sa.Boolean(), nullable=False),
        sa.Column("from_stage", sa.Text()),
        sa.Column("to_stage", sa.Text()),
        *_recorded(),
        sa.CheckConstraint("kind IN ('note', 'call', 'email', 'stage_change')", name="kind_valid"),
        sa.CheckConstraint("(contact_id IS NULL) <> (deal_id IS NULL)", name="activity_on_one_record"),
    )
    for column in ("contact_id", "deal_id", "follow_up_date"):
        op.create_index(f"ix_activities_{column}", "activities", [column])


def downgrade() -> None:
    for table in ("activities", "deals", "contacts", "organizations", "users"):
        op.drop_table(table)

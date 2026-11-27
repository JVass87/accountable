"""The pipeline's stages, and what happens when a deal changes stage (spec 3.2 and 3.3)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sqlalchemy import Connection, RowMapping

STAGE_KEYS: tuple[str, ...] = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES: tuple[str, ...] = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES: tuple[str, ...] = ("won", "lost")

STAGE_NAMES: dict[str, str] = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}

USUAL_PROBABILITY: dict[str, int] = {
    "new": 5,
    "qualified": 20,
    "proposal": 50,
    "negotiation": 80,
    "won": 100,
    "lost": 0,
}

CONTACT_STATUSES: tuple[str, ...] = ("lead", "qualified", "customer")
ACTIVITY_KINDS: tuple[str, ...] = ("note", "call", "email", "stage_change")
LOGGED_KINDS: tuple[str, ...] = ("note", "call", "email")


@dataclass(frozen=True)
class Stage:
    key: str
    name: str
    probability: int
    is_open: bool


STAGES: tuple[Stage, ...] = tuple(
    Stage(key, STAGE_NAMES[key], USUAL_PROBABILITY[key], key in OPEN_STAGES) for key in STAGE_KEYS
)


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def stage_index(stage: str) -> int:
    return STAGE_KEYS.index(stage)


def stage_change_description(from_stage: str, to_stage: str) -> str:
    return f"Moved from {STAGE_NAMES[from_stage]} to {STAGE_NAMES[to_stage]}"


# ---------- Board order ----------


def ordered_ids(conn: Connection, stage: str) -> list[int]:
    """Every deal at `stage` in board order, hidden Won and Lost deals included."""
    from sqlalchemy import select

    from .tables import deals

    query = select(deals.c.id).where(deals.c.stage == stage).order_by(deals.c.board_position, deals.c.id)
    return list(conn.scalars(query))


def renumber(conn: Connection, stage: str, ids: list[int]) -> None:
    """Give the deals at `stage` the positions 0, 1, 2... in the order of `ids`."""
    from sqlalchemy import update

    from .tables import deals

    for position, deal_id in enumerate(ids):
        conn.execute(
            update(deals)
            .where(deals.c.id == deal_id, deals.c.stage == stage)
            .where(deals.c.board_position != position)
            .values(board_position=position)
        )


# ---------- Stage changes ----------


def apply_stage_change(
    conn: Connection,
    deal: RowMapping,
    new_stage: str,
    sent_probability: int | None,
    sent_close_date: date | None,
    today: date,
    now: datetime,
) -> str | None:
    """Move `deal` to `new_stage` with every rule of spec 3.3, in the caller's transaction.

    `sent_probability` and `sent_close_date` are the values sent in the same save, if any.
    The deal goes to the top of its new column; a drag then places it where it was dropped.
    Returns the name of the main contact if this made them a customer.
    """
    from sqlalchemy import insert, select, update

    from .errors import invalid
    from .tables import activities, contacts, deals

    old_stage = deal["stage"]
    if new_stage == old_stage:
        return None

    # 1. Probability: Won and Lost are fixed; otherwise a sent probability wins over the usual one.
    if new_stage in CLOSED_STAGES or sent_probability is None:
        probability = USUAL_PROBABILITY[new_stage]
    else:
        probability = sent_probability

    # 2. Close date: Won or Lost sets today (unless one is sent); reopening keeps it.
    if new_stage in CLOSED_STAGES:
        close_date = sent_close_date or today
        if close_date > today:
            raise invalid("close_date", "A won or lost deal can't close in the future.")
    else:
        close_date = sent_close_date or deal["close_date"]

    # 3. Customer: winning makes the main contact a customer. Nothing moves a status back.
    new_customer: str | None = None
    if new_stage == "won":
        contact = conn.execute(
            select(contacts.c.id, contacts.c.name, contacts.c.status).where(contacts.c.id == deal["contact_id"])
        ).one()
        if contact.status != "customer":
            conn.execute(
                update(contacts).where(contacts.c.id == contact.id).values(status="customer", updated_at=now)
            )
            new_customer = contact.name

    # 4. A stage-change entry on the deal's timeline, dated now.
    conn.execute(
        insert(activities).values(
            kind="stage_change",
            deal_id=deal["id"],
            contact_id=None,
            description=stage_change_description(old_stage, new_stage),
            occurred_at=now,
            follow_up_date=None,
            follow_up_done=False,
            from_stage=old_stage,
            to_stage=new_stage,
            created_at=now,
            updated_at=now,
        )
    )

    # 5. The top of its new column.
    conn.execute(
        update(deals)
        .where(deals.c.id == deal["id"])
        .values(stage=new_stage, probability=probability, close_date=close_date, updated_at=now)
    )
    renumber(conn, new_stage, [deal["id"], *[i for i in ordered_ids(conn, new_stage) if i != deal["id"]]])
    return new_customer

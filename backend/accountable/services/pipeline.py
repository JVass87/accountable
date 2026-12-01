"""The board (spec 3.9) and moving a card on it."""

from datetime import date, timedelta
from typing import Any

from sqlalchemy import Connection, and_, or_, update

from ..errors import AppError
from ..stages import CLOSED_STAGES, OPEN_STAGES, STAGE_KEYS, STAGE_NAMES, apply_stage_change, ordered_ids, renumber
from ..stamp import Stamp
from ..tables import deals
from .deals import find_deal, get_deal, list_deals

CLOSED_WINDOW_DAYS = 30


def board(conn: Connection, today: date) -> dict[str, Any]:
    """Six columns in pipeline order: every open deal, and Won and Lost closed in the last 30 days."""
    since = today - timedelta(days=CLOSED_WINDOW_DAYS)
    shown = list_deals(
        conn,
        today,
        or_(
            deals.c.stage.in_(OPEN_STAGES),
            and_(deals.c.stage.in_(CLOSED_STAGES), deals.c.close_date >= since),
        ),
    )
    return {"columns": [{"stage": stage, "deals": [d for d in shown if d["stage"] == stage]} for stage in STAGE_KEYS]}


def move(
    conn: Connection,
    deal_id: int,
    stage: str,
    before_deal_id: int | None,
    today: date,
    stamp: Stamp,
) -> dict[str, Any]:
    """Put the deal at `stage`, just above `before_deal_id`, or at the bottom when it's None.

    A change of stage follows every rule of spec 3.3. The whole stage is renumbered,
    hidden Won and Lost deals included, so the order stays whole numbers.
    """
    # Locks the stage's cards first, so two people moving cards in the same column take turns.
    ordered_ids(conn, stage)
    deal = find_deal(conn, deal_id)
    new_customer = None
    if stage != deal["stage"]:
        new_customer = apply_stage_change(conn, deal, stage, None, None, today, stamp)

    if before_deal_id != deal_id:
        others = [i for i in ordered_ids(conn, stage) if i != deal_id]
        if before_deal_id is None:
            others.append(deal_id)
        elif before_deal_id in others:
            others.insert(others.index(before_deal_id), deal_id)
        else:
            raise AppError(
                409,
                f"The board changed: that card isn't in {STAGE_NAMES[stage]} any more. Try the move again.",
            )
        renumber(conn, stage, others)
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**stamp.changed()))
    return {**get_deal(conn, deal_id, today), "new_customer_name": new_customer}

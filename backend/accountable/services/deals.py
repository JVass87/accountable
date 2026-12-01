"""Deals: list, get, create, update, delete-check and delete (spec 3.1, 3.3 and 3.6)."""

from datetime import date, timedelta
from typing import Any

from sqlalchemy import ColumnElement, Connection, delete, func, select, update

from ..db import insert_row
from ..errors import AppError, invalid, not_found
from ..schemas import DealCreate, DealUpdate
from ..stages import CLOSED_STAGES, OPEN_STAGES, USUAL_PROBABILITY, apply_stage_change, ordered_ids, renumber
from ..stamp import Stamp
from ..tables import activities, contacts, deals, organizations
from .users import join_people

REQUIRED_ON_UPDATE = {
    "name": "Enter a name.",
    "organization_id": "Choose an organization.",
    "contact_id": "Choose a main contact.",
    "stage": "Choose a stage.",
    "value_usd": "Enter a value in US dollars.",
    "probability": "Enter a probability from 0 to 100.",
    "close_date": "Choose a close date.",
}


def deal_query() -> Any:
    """Deals with their organization's and main contact's names."""
    from_, people = join_people(
        deals,
        deals.join(organizations, organizations.c.id == deals.c.organization_id).join(
            contacts, contacts.c.id == deals.c.contact_id
        ),
    )
    return select(
        deals,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
        *people,
    ).select_from(from_)


def is_late(stage: str, close_date: date, today: date) -> bool:
    """An open deal whose close date is before today. On its close date it isn't late yet."""
    return stage in OPEN_STAGES and close_date < today


def to_deal(row: Any, today: date) -> dict[str, Any]:
    deal = dict(row._mapping)
    deal["expected_revenue"] = deal["value_usd"] * deal["probability"] / 100
    deal["is_late"] = is_late(deal["stage"], deal["close_date"], today)
    return deal


def list_deals(conn: Connection, today: date, *where: ColumnElement[bool]) -> list[dict[str, Any]]:
    query = deal_query().where(*where).order_by(deals.c.board_position, deals.c.id)
    return [to_deal(row, today) for row in conn.execute(query)]


def find_deal(conn: Connection, deal_id: int) -> Any:
    row = conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
    if row is None:
        raise not_found("deal")
    return row


def get_deal(conn: Connection, deal_id: int, today: date) -> dict[str, Any]:
    row = conn.execute(deal_query().where(deals.c.id == deal_id)).first()
    if row is None:
        raise not_found("deal")
    return to_deal(row, today)


def _check_links(conn: Connection, organization_id: int, contact_id: int) -> None:
    """The organization exists, and the main contact is one of its contacts."""
    exists = conn.scalar(select(organizations.c.id).where(organizations.c.id == organization_id))
    if exists is None:
        raise invalid("organization_id", "Choose an organization.")
    contact_org = conn.scalar(select(contacts.c.organization_id).where(contacts.c.id == contact_id))
    if contact_org == organization_id:
        return
    has_contacts = conn.scalar(select(func.count()).where(contacts.c.organization_id == organization_id))
    if not has_contacts:
        raise invalid("contact_id", "Add a contact to this organization first.")
    raise invalid("contact_id", "Choose one of this organization's contacts.")


def make_customer(conn: Connection, contact_id: int, stamp: Stamp) -> str | None:
    """Winning makes the main contact a customer, a change to the contact. Returns their name if it did."""
    contact = conn.execute(select(contacts.c.name, contacts.c.status).where(contacts.c.id == contact_id)).one()
    if contact.status == "customer":
        return None
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="customer", **stamp.changed()))
    return contact.name


def create_deal(conn: Connection, body: DealCreate, today: date, stamp: Stamp) -> dict[str, Any]:
    _check_links(conn, body.organization_id, body.contact_id)
    closed = body.stage in CLOSED_STAGES
    probability = USUAL_PROBABILITY[body.stage] if closed or body.probability is None else body.probability
    close_date = body.close_date or (today if closed else today + timedelta(days=30))
    if closed and close_date > today:
        raise invalid("close_date", "A won or lost deal can't close in the future.")

    new_customer = make_customer(conn, body.contact_id, stamp) if body.stage == "won" else None
    deal_id = insert_row(
        conn,
        deals,
        name=body.name,
        organization_id=body.organization_id,
        contact_id=body.contact_id,
        stage=body.stage,
        value_usd=body.value_usd,
        probability=probability,
        close_date=close_date,
        board_position=-1,
        **stamp.added(),
    )
    # A new deal goes to the top of its column.
    renumber(conn, body.stage, [deal_id, *[i for i in ordered_ids(conn, body.stage) if i != deal_id]])
    return {**get_deal(conn, deal_id, today), "new_customer_name": new_customer}


def update_deal(conn: Connection, deal_id: int, body: DealUpdate, today: date, stamp: Stamp) -> dict[str, Any]:
    deal = find_deal(conn, deal_id)
    data = body.model_dump(exclude_unset=True)
    for field, message in REQUIRED_ON_UPDATE.items():
        if field in data and data[field] is None:
            raise invalid(field, message)

    organization_id = data.get("organization_id", deal["organization_id"])
    contact_id = data.get("contact_id", deal["contact_id"])
    if organization_id != deal["organization_id"] or contact_id != deal["contact_id"]:
        _check_links(conn, organization_id, contact_id)

    # Name, value and links first, so a win makes the new main contact a customer.
    basics = {k: data[k] for k in ("name", "value_usd", "organization_id", "contact_id") if k in data}
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**basics, **stamp.changed()))
    deal = find_deal(conn, deal_id)

    new_customer = None
    new_stage = data.get("stage", deal["stage"])
    if new_stage != deal["stage"]:
        new_customer = apply_stage_change(
            conn, deal, new_stage, data.get("probability"), data.get("close_date"), today, stamp
        )
    else:
        changes: dict[str, Any] = {}
        if "probability" in data and deal["stage"] in OPEN_STAGES:
            changes["probability"] = data["probability"]
        if "close_date" in data:
            if deal["stage"] in CLOSED_STAGES and data["close_date"] > today:
                raise invalid("close_date", "A won or lost deal can't close in the future.")
            changes["close_date"] = data["close_date"]
        if changes:
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**changes, **stamp.changed()))
    return {**get_deal(conn, deal_id, today), "new_customer_name": new_customer}


def delete_check(conn: Connection, deal_id: int) -> dict[str, int]:
    find_deal(conn, deal_id)
    count = conn.scalar(select(func.count()).where(activities.c.deal_id == deal_id))
    return {"activities": count or 0}


def delete_deal(conn: Connection, deal_id: int) -> None:
    """The deal and its activities, stage-change entries included, together."""
    find_deal(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))


def require_deal(conn: Connection, deal_id: int) -> None:
    if conn.scalar(select(deals.c.id).where(deals.c.id == deal_id)) is None:
        raise AppError(422, "This deal doesn't exist any more.", {"deal_id": "This deal doesn't exist any more."})

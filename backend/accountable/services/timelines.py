"""The three timelines of spec 3.4, one query each, newest first by When, then by id."""

from typing import Any

from sqlalchemy import Connection, or_, select

from ..errors import not_found
from ..tables import activities, contacts, deals, organizations
from .activities import list_activities


def _require(conn: Connection, table: Any, record_id: int, kind: str) -> None:
    if conn.scalar(select(table.c.id).where(table.c.id == record_id)) is None:
        raise not_found(kind)


def deal_timeline(conn: Connection, deal_id: int) -> list[dict[str, Any]]:
    """Its activities and its stage-change entries."""
    _require(conn, deals, deal_id, "deal")
    return list_activities(conn, activities.c.deal_id == deal_id)


def contact_timeline(conn: Connection, contact_id: int) -> list[dict[str, Any]]:
    """The activities logged on them, and everything on the deals where they're the main contact now."""
    _require(conn, contacts, contact_id, "contact")
    their_deals = select(deals.c.id).where(deals.c.contact_id == contact_id)
    return list_activities(
        conn,
        or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals)),
    )


def organization_timeline(conn: Connection, organization_id: int) -> list[dict[str, Any]]:
    """Everything on its contacts and its deals, each entry once."""
    _require(conn, organizations, organization_id, "organization")
    its_contacts = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    its_deals = select(deals.c.id).where(deals.c.organization_id == organization_id)
    return list_activities(
        conn,
        or_(activities.c.contact_id.in_(its_contacts), activities.c.deal_id.in_(its_deals)),
    )

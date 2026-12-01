"""Contacts: list, get, create, update, delete-check and delete (spec 3.1, 3.6 and decision 3)."""

from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, Connection, delete, func, select, update

from ..db import insert_row
from ..errors import AppError, invalid, not_found
from ..schemas import ContactCreate, ContactUpdate
from ..stamp import Stamp
from ..tables import activities, contacts, deals, organizations
from . import deals as deal_service
from .users import join_people

REQUIRED_ON_UPDATE = {
    "name": "Enter a name.",
    "organization_id": "Choose an organization.",
    "status": "Choose a status.",
}


def _contact_query() -> Any:
    from_, people = join_people(
        contacts, contacts.join(organizations, organizations.c.id == contacts.c.organization_id)
    )
    return select(contacts, organizations.c.name.label("organization_name"), *people).select_from(from_)


def list_contacts(conn: Connection, *where: ColumnElement[bool]) -> list[dict[str, Any]]:
    query = _contact_query().where(*where).order_by(func.lower(contacts.c.name), contacts.c.id)
    return [dict(row._mapping) for row in conn.execute(query)]


def _find(conn: Connection, contact_id: int) -> Any:
    row = conn.execute(_contact_query().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise not_found("contact")
    return row


def get_contact(conn: Connection, contact_id: int, today: date) -> dict[str, Any]:
    contact = dict(_find(conn, contact_id)._mapping)
    contact["deals"] = deal_service.list_deals(conn, today, deals.c.contact_id == contact_id)
    return contact


def _require_organization(conn: Connection, organization_id: int) -> None:
    if conn.scalar(select(organizations.c.id).where(organizations.c.id == organization_id)) is None:
        raise invalid("organization_id", "Choose an organization.")


def main_contact_deals(conn: Connection, contact_id: int) -> list[dict[str, Any]]:
    """The deals where this contact is the main contact, as {id, name}."""
    query = select(deals.c.id, deals.c.name).where(deals.c.contact_id == contact_id).order_by(deals.c.name)
    return [dict(row._mapping) for row in conn.execute(query)]


def _deal_count(n: int) -> str:
    return "1 deal" if n == 1 else f"{n} deals"


def create_contact(conn: Connection, body: ContactCreate, today: date, stamp: Stamp) -> dict[str, Any]:
    _require_organization(conn, body.organization_id)
    contact_id = insert_row(conn, contacts, **body.model_dump(), **stamp.added())
    return get_contact(conn, contact_id, today)


def update_contact(conn: Connection, contact_id: int, body: ContactUpdate, today: date, stamp: Stamp) -> dict[str, Any]:
    contact = _find(conn, contact_id)
    data = body.model_dump(exclude_unset=True)
    for field, message in REQUIRED_ON_UPDATE.items():
        if field in data and data[field] is None:
            raise invalid(field, message)

    if "organization_id" in data and data["organization_id"] != contact.organization_id:
        _require_organization(conn, data["organization_id"])
        blocking = main_contact_deals(conn, contact_id)
        if blocking:
            message = (
                f"{contact.name} is the main contact on {_deal_count(len(blocking))}, "
                "so can't move to another organization yet. Give each deal another main contact first:"
            )
            raise AppError(409, message, {"organization_id": message}, deals=blocking)

    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**data, **stamp.changed()))
    return get_contact(conn, contact_id, today)


def delete_check(conn: Connection, contact_id: int) -> dict[str, Any]:
    _find(conn, contact_id)
    count = conn.scalar(select(func.count()).where(activities.c.contact_id == contact_id))
    return {"activities": count or 0, "blocking_deals": main_contact_deals(conn, contact_id)}


def delete_contact(conn: Connection, contact_id: int) -> None:
    """The contact and the activities logged on them, unless they're a main contact."""
    contact = _find(conn, contact_id)
    blocking = main_contact_deals(conn, contact_id)
    if blocking:
        raise AppError(
            409,
            f"{contact.name} is the main contact on {_deal_count(len(blocking))}, so can't be deleted yet. "
            "Give each deal another main contact first:",
            deals=blocking,
        )
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def require_contact(conn: Connection, contact_id: int) -> None:
    if conn.scalar(select(contacts.c.id).where(contacts.c.id == contact_id)) is None:
        message = "This contact doesn't exist any more."
        raise AppError(422, message, {"contact_id": message})

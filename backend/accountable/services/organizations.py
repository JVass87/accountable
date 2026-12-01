"""Organizations: list, get, create, update, delete-check and delete (spec 3.1 and 3.6)."""

from datetime import date
from typing import Any

from sqlalchemy import Connection, delete, func, or_, select, update

from ..db import insert_row
from ..errors import invalid, not_found
from ..schemas import OrganizationCreate, OrganizationUpdate
from ..stages import OPEN_STAGES
from ..stamp import Stamp
from ..tables import activities, contacts, deals, organizations
from . import contacts as contact_service
from . import deals as deal_service
from .users import join_people


def _organization_query() -> Any:
    """Organizations with their numbers of contacts and open deals, and their open pipeline."""
    contact_count = select(func.count()).where(contacts.c.organization_id == organizations.c.id).scalar_subquery()
    open_deals = (deals.c.organization_id == organizations.c.id, deals.c.stage.in_(OPEN_STAGES))
    open_deal_count = select(func.count()).where(*open_deals).scalar_subquery()
    open_pipeline = select(func.coalesce(func.sum(deals.c.value_usd), 0)).where(*open_deals).scalar_subquery()
    from_, people = join_people(organizations, organizations)
    return select(
        organizations,
        contact_count.label("contact_count"),
        open_deal_count.label("open_deal_count"),
        open_pipeline.label("open_pipeline"),
        *people,
    ).select_from(from_)


def list_organizations(conn: Connection) -> list[dict[str, Any]]:
    query = _organization_query().order_by(func.lower(organizations.c.name))
    return [dict(row._mapping) for row in conn.execute(query)]


def _find(conn: Connection, organization_id: int) -> Any:
    row = conn.execute(_organization_query().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise not_found("organization")
    return row


def get_organization(conn: Connection, organization_id: int, today: date) -> dict[str, Any]:
    organization = dict(_find(conn, organization_id)._mapping)
    org_deals = deal_service.list_deals(conn, today, deals.c.organization_id == organization_id)
    organization["deals"] = org_deals
    organization["contacts"] = contact_service.list_contacts(conn, contacts.c.organization_id == organization_id)
    organization["expected_revenue"] = sum(d["expected_revenue"] for d in org_deals if d["stage"] in OPEN_STAGES)
    organization["revenue_won"] = sum(d["value_usd"] for d in org_deals if d["stage"] == "won")
    return organization


def _check_unique_name(conn: Connection, name: str, except_id: int | None = None) -> None:
    query = select(organizations.c.name).where(func.lower(organizations.c.name) == name.lower())
    if except_id is not None:
        query = query.where(organizations.c.id != except_id)
    existing = conn.scalar(query)
    if existing is not None:
        raise invalid("name", f"There's already an organization called {existing}.")


def create_organization(conn: Connection, body: OrganizationCreate, today: date, stamp: Stamp) -> dict[str, Any]:
    _check_unique_name(conn, body.name)
    organization_id = insert_row(conn, organizations, **body.model_dump(), **stamp.added())
    return get_organization(conn, organization_id, today)


def update_organization(
    conn: Connection, organization_id: int, body: OrganizationUpdate, today: date, stamp: Stamp
) -> dict[str, Any]:
    _find(conn, organization_id)
    data = body.model_dump(exclude_unset=True)
    if "name" in data:
        if data["name"] is None:
            raise invalid("name", "Enter a name.")
        _check_unique_name(conn, data["name"], except_id=organization_id)
    conn.execute(update(organizations).where(organizations.c.id == organization_id).values(**data, **stamp.changed()))
    return get_organization(conn, organization_id, today)


def _linked(organization_id: int) -> tuple[Any, Any, Any]:
    """The organization's contacts, its deals, and the activities on either."""
    contact_ids = select(contacts.c.id).where(contacts.c.organization_id == organization_id)
    deal_ids = select(deals.c.id).where(deals.c.organization_id == organization_id)
    activity_filter = or_(activities.c.contact_id.in_(contact_ids), activities.c.deal_id.in_(deal_ids))
    return contact_ids, deal_ids, activity_filter


def delete_check(conn: Connection, organization_id: int) -> dict[str, int]:
    _find(conn, organization_id)
    _, _, activity_filter = _linked(organization_id)
    return {
        "contacts": conn.scalar(select(func.count()).where(contacts.c.organization_id == organization_id)) or 0,
        "deals": conn.scalar(select(func.count()).where(deals.c.organization_id == organization_id)) or 0,
        "activities": conn.scalar(select(func.count()).select_from(activities).where(activity_filter)) or 0,
    }


def delete_organization(conn: Connection, organization_id: int) -> None:
    """In the set order of spec 4.2: activities, deals, contacts, then the organization."""
    _find(conn, organization_id)
    _, _, activity_filter = _linked(organization_id)
    conn.execute(delete(activities).where(activity_filter))
    conn.execute(delete(deals).where(deals.c.organization_id == organization_id))
    conn.execute(delete(contacts).where(contacts.c.organization_id == organization_id))
    conn.execute(delete(organizations).where(organizations.c.id == organization_id))

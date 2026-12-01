"""Activities: create, update and delete. Stage-change entries refuse both (spec 3.4, decision 5)."""

from datetime import date
from typing import Any

from sqlalchemy import ColumnElement, Connection, delete, func, select, update

from ..db import insert_row
from ..errors import AppError, invalid
from ..schemas import ActivityCreate, ActivityUpdate
from ..stamp import Stamp
from ..tables import activities, contacts, deals, organizations
from .contacts import require_contact
from .deals import require_deal
from .users import join_people

_contact = contacts.alias("activity_contact")
_deal = deals.alias("activity_deal")
_organization = organizations.alias("activity_organization")

REQUIRED_ON_UPDATE = {
    "kind": "Choose a type.",
    "description": "Enter a description.",
    "occurred_at": "Choose a date and time.",
    "follow_up_done": "Choose whether it's done.",
}


def activity_query() -> Any:
    """Activities with what they're on: the contact or deal, and its organization."""
    organization_id = func.coalesce(_contact.c.organization_id, _deal.c.organization_id)
    from_, people = join_people(
        activities,
        activities.outerjoin(_contact, _contact.c.id == activities.c.contact_id)
        .outerjoin(_deal, _deal.c.id == activities.c.deal_id)
        .join(_organization, _organization.c.id == organization_id),
    )
    return select(
        activities,
        _contact.c.name.label("contact_name"),
        _deal.c.name.label("deal_name"),
        _organization.c.id.label("organization_id"),
        _organization.c.name.label("organization_name"),
        *people,
    ).select_from(from_)


def newest_first() -> tuple[Any, Any]:
    return activities.c.occurred_at.desc(), activities.c.id.desc()


def list_activities(
    conn: Connection, *where: ColumnElement[bool], order: Any = None, limit: int | None = None
) -> list[dict[str, Any]]:
    query = activity_query().where(*where).order_by(*(order or newest_first()))
    if limit is not None:
        query = query.limit(limit)
    return [dict(row._mapping) for row in conn.execute(query)]


def get_activity(conn: Connection, activity_id: int) -> dict[str, Any]:
    rows = list_activities(conn, activities.c.id == activity_id)
    if not rows:
        raise AppError(404, "This activity doesn't exist any more.")
    return rows[0]


def create_activity(conn: Connection, body: ActivityCreate, stamp: Stamp) -> dict[str, Any]:
    if body.contact_id is not None and body.deal_id is None:
        require_contact(conn, body.contact_id)
    elif body.deal_id is not None and body.contact_id is None:
        require_deal(conn, body.deal_id)
    else:
        raise AppError(422, "Log the activity on one contact or one deal.")
    values = body.model_dump()
    if values["follow_up_date"] is None:
        values["follow_up_done"] = False
    activity_id = insert_row(conn, activities, **values, **stamp.added())
    return get_activity(conn, activity_id)


def _editable(conn: Connection, activity_id: int, action: str) -> dict[str, Any]:
    activity = get_activity(conn, activity_id)
    if activity["kind"] == "stage_change":
        raise AppError(409, f"Stage changes are the record of what happened, so they can't be {action}.")
    return activity


def update_activity(conn: Connection, activity_id: int, body: ActivityUpdate, stamp: Stamp) -> dict[str, Any]:
    activity = _editable(conn, activity_id, "edited")
    data = body.model_dump(exclude_unset=True)
    for field, message in REQUIRED_ON_UPDATE.items():
        if field in data and data[field] is None:
            raise invalid(field, message)
    follow_up_date: date | None = data.get("follow_up_date", activity["follow_up_date"])
    if follow_up_date is None:
        data["follow_up_done"] = False
    conn.execute(update(activities).where(activities.c.id == activity_id).values(**data, **stamp.changed()))
    return get_activity(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    _editable(conn, activity_id, "deleted")
    conn.execute(delete(activities).where(activities.c.id == activity_id))

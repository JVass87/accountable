"""The JSON API of spec 4.3. Each route is a thin layer over a service.

Every route here needs a signed-in person (spec 4.9). The two that don't are in auth.py (decision 16).
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response

from .auth import CurrentUser, current_user
from .dependencies import Conn, Now, Today
from .schemas import (
    ActivityCreate,
    ActivityOut,
    ActivityUpdate,
    ContactCreate,
    ContactDeleteCheck,
    ContactDetail,
    ContactOut,
    ContactUpdate,
    Dashboard,
    DealCreate,
    DealDeleteCheck,
    DealMove,
    DealOut,
    DealSaved,
    DealUpdate,
    Me,
    OrganizationCreate,
    OrganizationDeleteCheck,
    OrganizationDetail,
    OrganizationOut,
    OrganizationUpdate,
    Pipeline,
)
from .services import activities as activity_service
from .services import contacts as contact_service
from .services import dashboard as dashboard_service
from .services import deals as deal_service
from .services import organizations as organization_service
from .services import pipeline as pipeline_service
from .services import timelines as timeline_service
from .stamp import Stamp


def get_stamp(person: CurrentUser, now: Now) -> Stamp:
    """Now, and the signed-in person: who and when for every change."""
    return Stamp(now, person.id)


StampNow = Annotated[Stamp, Depends(get_stamp)]

router = APIRouter(prefix="/api", dependencies=[Depends(current_user)])


@router.get("/me", response_model=Me)
def me(person: CurrentUser) -> Any:
    """The signed-in person."""
    return {"id": person.id, "email": person.email, "full_name": person.full_name}


# ---------- Organizations ----------


@router.get("/organizations", response_model=list[OrganizationOut])
def list_organizations(conn: Conn) -> Any:
    return organization_service.list_organizations(conn)


@router.post("/organizations", response_model=OrganizationDetail, status_code=201)
def create_organization(body: OrganizationCreate, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return organization_service.create_organization(conn, body, today, stamp)


@router.get("/organizations/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, conn: Conn, today: Today) -> Any:
    return organization_service.get_organization(conn, organization_id, today)


@router.patch("/organizations/{organization_id}", response_model=OrganizationDetail)
def update_organization(
    organization_id: int, body: OrganizationUpdate, conn: Conn, today: Today, stamp: StampNow
) -> Any:
    return organization_service.update_organization(conn, organization_id, body, today, stamp)


@router.delete("/organizations/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn) -> Response:
    organization_service.delete_organization(conn, organization_id)
    return Response(status_code=204)


@router.get("/organizations/{organization_id}/delete-check", response_model=OrganizationDeleteCheck)
def organization_delete_check(organization_id: int, conn: Conn) -> Any:
    return organization_service.delete_check(conn, organization_id)


@router.get("/organizations/{organization_id}/timeline", response_model=list[ActivityOut])
def organization_timeline(organization_id: int, conn: Conn) -> Any:
    return timeline_service.organization_timeline(conn, organization_id)


# ---------- Contacts ----------


@router.get("/contacts", response_model=list[ContactOut])
def list_contacts(conn: Conn) -> Any:
    return contact_service.list_contacts(conn)


@router.post("/contacts", response_model=ContactDetail, status_code=201)
def create_contact(body: ContactCreate, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return contact_service.create_contact(conn, body, today, stamp)


@router.get("/contacts/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, conn: Conn, today: Today) -> Any:
    return contact_service.get_contact(conn, contact_id, today)


@router.patch("/contacts/{contact_id}", response_model=ContactDetail)
def update_contact(contact_id: int, body: ContactUpdate, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return contact_service.update_contact(conn, contact_id, body, today, stamp)


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn) -> Response:
    contact_service.delete_contact(conn, contact_id)
    return Response(status_code=204)


@router.get("/contacts/{contact_id}/delete-check", response_model=ContactDeleteCheck)
def contact_delete_check(contact_id: int, conn: Conn) -> Any:
    return contact_service.delete_check(conn, contact_id)


@router.get("/contacts/{contact_id}/timeline", response_model=list[ActivityOut])
def contact_timeline(contact_id: int, conn: Conn) -> Any:
    return timeline_service.contact_timeline(conn, contact_id)


# ---------- Deals ----------


@router.get("/deals", response_model=list[DealOut])
def list_deals(conn: Conn, today: Today) -> Any:
    return deal_service.list_deals(conn, today)


@router.post("/deals", response_model=DealSaved, status_code=201)
def create_deal(body: DealCreate, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return deal_service.create_deal(conn, body, today, stamp)


@router.get("/deals/{deal_id}", response_model=DealOut)
def get_deal(deal_id: int, conn: Conn, today: Today) -> Any:
    return deal_service.get_deal(conn, deal_id, today)


@router.patch("/deals/{deal_id}", response_model=DealSaved)
def update_deal(deal_id: int, body: DealUpdate, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return deal_service.update_deal(conn, deal_id, body, today, stamp)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn) -> Response:
    deal_service.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.get("/deals/{deal_id}/delete-check", response_model=DealDeleteCheck)
def deal_delete_check(deal_id: int, conn: Conn) -> Any:
    return deal_service.delete_check(conn, deal_id)


@router.get("/deals/{deal_id}/timeline", response_model=list[ActivityOut])
def deal_timeline(deal_id: int, conn: Conn) -> Any:
    return timeline_service.deal_timeline(conn, deal_id)


@router.post("/deals/{deal_id}/move", response_model=DealSaved)
def move_deal(deal_id: int, body: DealMove, conn: Conn, today: Today, stamp: StampNow) -> Any:
    return pipeline_service.move(conn, deal_id, body.stage, body.before_deal_id, today, stamp)


# ---------- Pipeline and dashboard ----------


@router.get("/pipeline", response_model=Pipeline)
def pipeline(conn: Conn, today: Today) -> Any:
    return pipeline_service.board(conn, today)


@router.get("/dashboard", response_model=Dashboard)
def dashboard(conn: Conn, today: Today, now: Now) -> Any:
    return dashboard_service.dashboard(conn, today, now)


# ---------- Activities ----------


@router.post("/activities", response_model=ActivityOut, status_code=201)
def create_activity(body: ActivityCreate, conn: Conn, stamp: StampNow) -> Any:
    return activity_service.create_activity(conn, body, stamp)


@router.patch("/activities/{activity_id}", response_model=ActivityOut)
def update_activity(activity_id: int, body: ActivityUpdate, conn: Conn, stamp: StampNow) -> Any:
    return activity_service.update_activity(conn, activity_id, body, stamp)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn) -> Response:
    activity_service.delete_activity(conn, activity_id)
    return Response(status_code=204)

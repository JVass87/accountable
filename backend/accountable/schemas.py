"""Pydantic models for every request and response, with the field limits of spec 3.1."""

import re
from datetime import UTC, date, datetime
from typing import Annotated, Any, Literal

from email_validator import EmailNotValidError, validate_email
from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, model_validator

StageKey = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
StatusKey = Literal["lead", "qualified", "customer"]
LoggedKind = Literal["note", "call", "email"]
ActivityKind = Literal["note", "call", "email", "stage_change"]

MAX_VALUE_USD = 100_000_000


def _blank_to_none(value: object) -> object:
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _add_scheme(value: str | None) -> str | None:
    if value and not re.match(r"^[a-z][a-z0-9+.-]*://", value, re.IGNORECASE):
        return f"https://{value}"
    return value


def _check_email(value: str | None) -> str | None:
    if value is None:
        return None
    try:
        return validate_email(value, check_deliverability=False).normalized
    except EmailNotValidError:
        raise ValueError("Enter an email address like name@example.com.") from None


def _as_utc(value: datetime) -> datetime:
    """Times without a zone are taken as UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=10_000)]


ShortText = Annotated[
    Annotated[str, StringConstraints(max_length=200)] | None,
    BeforeValidator(_blank_to_none),
]
LongText = Annotated[
    Annotated[str, StringConstraints(max_length=10_000)] | None,
    BeforeValidator(_blank_to_none),
]
Website = Annotated[
    Annotated[str, StringConstraints(max_length=500)] | None,
    BeforeValidator(_blank_to_none),
    AfterValidator(_add_scheme),
]
Email = Annotated[
    Annotated[str, StringConstraints(max_length=320)] | None,
    BeforeValidator(_blank_to_none),
    AfterValidator(_check_email),
]
ValueUsd = Annotated[int, Field(ge=0, le=MAX_VALUE_USD, strict=False)]
Probability = Annotated[int, Field(ge=0, le=100)]
UtcTime = Annotated[datetime, AfterValidator(_as_utc)]


class Request(BaseModel):
    model_config = ConfigDict(extra="ignore")


# ---------- Requests ----------


class OrganizationCreate(Request):
    name: Name
    website: Website = None
    industry: ShortText = None
    notes: LongText = None


class OrganizationUpdate(Request):
    name: Name | None = None
    website: Website = None
    industry: ShortText = None
    notes: LongText = None


class ContactCreate(Request):
    name: Name
    organization_id: int
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    status: StatusKey = "lead"


class ContactUpdate(Request):
    name: Name | None = None
    organization_id: int | None = None
    email: Email = None
    phone: ShortText = None
    job_title: ShortText = None
    status: StatusKey | None = None


class DealCreate(Request):
    name: Name
    organization_id: int
    contact_id: int
    stage: StageKey = "new"
    value_usd: ValueUsd
    probability: Probability | None = None
    close_date: date | None = None


class DealUpdate(Request):
    name: Name | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: StageKey | None = None
    value_usd: ValueUsd | None = None
    probability: Probability | None = None
    close_date: date | None = None


class DealMove(Request):
    stage: StageKey
    before_deal_id: int | None = None


class ActivityCreate(Request):
    kind: LoggedKind
    contact_id: int | None = None
    deal_id: int | None = None
    description: Description
    occurred_at: UtcTime
    follow_up_date: date | None = None
    follow_up_done: bool = False


class ActivityUpdate(Request):
    kind: LoggedKind | None = None
    description: Description | None = None
    occurred_at: UtcTime | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None


class SignInRequest(Request):
    email: str
    password: str


# ---------- Responses ----------


class Ref(BaseModel):
    id: int
    name: str


class PersonRef(BaseModel):
    """A person, named by their full name or their email address (spec 3.14)."""

    id: str
    name: str


class Recorded(BaseModel):
    """When a record was added and last changed, and by whom (spec 3.14)."""

    created_at: datetime
    updated_at: datetime
    created_by: PersonRef
    updated_by: PersonRef

    @model_validator(mode="before")
    @classmethod
    def _nest_people(cls, data: Any) -> Any:
        """The services give each person's id and name side by side; the API sends them together."""
        if isinstance(data, dict) and "created_by_name" in data:
            return {
                **data,
                "created_by": {"id": data["created_by"], "name": data["created_by_name"]},
                "updated_by": {"id": data["updated_by"], "name": data["updated_by_name"]},
            }
        return data


class Me(BaseModel):
    id: str
    email: str
    full_name: str | None


class Config(BaseModel):
    """What the sign-in screen needs before anyone has signed in (decision 16)."""

    sign_in: Literal["supabase", "test"]
    supabase_url: str | None
    supabase_publishable_key: str | None
    time_zone: str


class SignedIn(BaseModel):
    access_token: str
    expires_in: int


class ContactOut(Recorded):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    status: StatusKey
    organization_id: int
    organization_name: str


class DealOut(Recorded):
    id: int
    name: str
    organization_id: int
    organization_name: str
    contact_id: int
    contact_name: str
    stage: StageKey
    value_usd: int
    probability: int
    expected_revenue: float
    close_date: date
    is_late: bool
    board_position: int


class DealSaved(DealOut):
    """A deal after a save, with the name of a contact the save made a customer, if any."""

    new_customer_name: str | None = None


class OrganizationOut(Recorded):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    open_deal_count: int
    open_pipeline: int


class OrganizationDetail(OrganizationOut):
    expected_revenue: float
    revenue_won: int
    contacts: list[ContactOut]
    deals: list[DealOut]


class ContactDetail(ContactOut):
    deals: list[DealOut]


class ActivityOut(Recorded):
    id: int
    kind: ActivityKind
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    organization_id: int
    organization_name: str
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    follow_up_done: bool
    from_stage: StageKey | None
    to_stage: StageKey | None


class OrganizationDeleteCheck(BaseModel):
    contacts: int
    deals: int
    activities: int


class ContactDeleteCheck(BaseModel):
    activities: int
    blocking_deals: list[Ref]


class DealDeleteCheck(BaseModel):
    activities: int


class PipelineColumn(BaseModel):
    stage: StageKey
    deals: list[DealOut]


class Pipeline(BaseModel):
    columns: list[PipelineColumn]


class Headline(BaseModel):
    revenue_won_this_month: int
    revenue_won_last_month: int
    deals_won_this_month: int
    open_pipeline: int
    open_deal_count: int
    late_deal_count: int
    expected_revenue: float
    expected_share: float | None
    win_rate: float | None
    win_rate_won: int
    win_rate_closed: int


class MonthRevenue(BaseModel):
    month: str
    value: int


class MonthDeals(BaseModel):
    month: str
    won: int
    lost: int


class FunnelStep(BaseModel):
    stage: StageKey
    value: int
    deals: int
    share: float | None


class FollowUps(BaseModel):
    overdue: list[ActivityOut]
    today: list[ActivityOut]
    upcoming: list[ActivityOut]


class Dashboard(BaseModel):
    today: date
    headline: Headline
    revenue_by_month: list[MonthRevenue]
    deals_by_month: list[MonthDeals]
    funnel: list[FunnelStep]
    follow_ups: FollowUps
    recent_activity: list[ActivityOut]
    overdue_count: int

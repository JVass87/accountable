"""Errors, all sent as {"detail": "...", "fields": {"name": "..."}} with plain messages.

The messages are written to be shown to the user as they are.
"""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError
from starlette.exceptions import HTTPException as StarletteHTTPException


class AppError(Exception):
    """An error with an HTTP status, a message and, optionally, one message per field."""

    def __init__(
        self,
        status: int,
        detail: str,
        fields: dict[str, str] | None = None,
        **extra: Any,
    ) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail
        self.fields = fields or {}
        self.extra = extra

    def body(self) -> dict[str, Any]:
        return {"detail": self.detail, "fields": self.fields, **self.extra}


def invalid(field: str, message: str) -> AppError:
    """A 422 for one field."""
    return AppError(422, message, {field: message})


def not_found(kind: str) -> AppError:
    """A 404 for a record that doesn't exist (any more)."""
    return AppError(404, f"This {kind} doesn't exist any more.")


def sign_in_first() -> AppError:
    """A 401 for a request without a valid token (spec 4.9)."""
    return AppError(401, "Sign in to continue.")


DATABASE_UNREACHABLE = "Accountable can't reach its database. Try again in a moment."
SIGN_IN_SERVICE_UNREACHABLE = "Accountable can't reach its sign-in service. Try again in a moment."


# What to say when a field is missing or empty.
REQUIRED: dict[str, str] = {
    "name": "Enter a name.",
    "organization_id": "Choose an organization.",
    "contact_id": "Choose a main contact.",
    "deal_id": "Choose a deal.",
    "stage": "Choose a stage.",
    "status": "Choose a status.",
    "value_usd": "Enter a value in US dollars.",
    "probability": "Enter a probability from 0 to 100.",
    "close_date": "Choose a close date.",
    "kind": "Choose a type.",
    "description": "Enter a description.",
    "occurred_at": "Choose a date and time.",
    "follow_up_date": "Choose a follow-up date.",
    "follow_up_done": "Choose whether it's done.",
    "email": "Enter an email address like name@example.com.",
}

# What to say when a number is out of range.
RANGE: dict[str, str] = {
    "value_usd": "Enter a value from $0 to $100,000,000.",
    "probability": "Enter a probability from 0 to 100.",
}

_REQUIRED_TYPES = {"missing", "string_too_short", "none_required"}
_RANGE_TYPES = {
    "greater_than_equal",
    "less_than_equal",
    "greater_than",
    "less_than",
    "int_parsing",
    "int_from_float",
    "int_type",
    "float_parsing",
}


def _message(field: str, error: dict[str, Any]) -> str:
    kind = error.get("type", "")
    ctx = error.get("ctx") or {}
    if kind == "value_error" and ctx.get("error"):
        return str(ctx["error"])
    if kind in _REQUIRED_TYPES or (error.get("input") is None and kind.endswith("_type")):
        return REQUIRED.get(field, "Fill in this field.")
    if kind == "string_too_long":
        return f"Keep this to {ctx.get('max_length')} characters or fewer."
    if kind in _RANGE_TYPES:
        return RANGE.get(field, "Enter a whole number.")
    if kind.startswith("date") and field != "occurred_at":
        return "Enter a date like 2026-11-27."
    if kind.startswith("datetime") or field == "occurred_at":
        return "Choose a date and time."
    return REQUIRED.get(field, "Check this field.")


def _validation_response(errors: list[dict[str, Any]]) -> JSONResponse:
    fields: dict[str, str] = {}
    for error in errors:
        loc = tuple(error.get("loc", ()))
        if len(loc) >= 2 and loc[0] == "path":
            return JSONResponse({"detail": "Not found.", "fields": {}}, status_code=404)
        if len(loc) >= 2 and loc[0] in ("body", "query"):
            field = str(loc[1])
            fields.setdefault(field, _message(field, error))
        else:
            return JSONResponse({"detail": "The request wasn't understood.", "fields": {}}, status_code=422)
    detail = next(iter(fields.values())) if len(fields) == 1 else "Check the highlighted fields."
    return JSONResponse({"detail": detail, "fields": fields}, status_code=422)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(exc.body(), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return _validation_response(list(exc.errors()))

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = "Not found." if exc.status_code == 404 else str(exc.detail)
        return JSONResponse({"detail": detail, "fields": {}}, status_code=exc.status_code)

    @app.exception_handler(OperationalError)
    async def _database_unreachable(_request: Request, _exc: OperationalError) -> JSONResponse:
        return JSONResponse({"detail": DATABASE_UNREACHABLE, "fields": {}}, status_code=503)

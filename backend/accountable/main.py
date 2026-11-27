"""The FastAPI app."""

from typing import Any

from fastapi import APIRouter, FastAPI, Response
from sqlalchemy import Engine

from . import clock
from .api import Now, Today, router
from .db import create_schema, has_schema, make_engine
from .errors import register_error_handlers
from .seed import load_sample_data
from .settings import db_path, testing


def prepare_database(engine: Engine) -> None:
    """If the database has no tables, create them and load the sample data.

    A database whose records have all been deleted is left as it is.
    """
    if has_schema(engine):
        return
    create_schema(engine)
    load_sample_data(engine, clock.today(), clock.now_utc())


def testing_router(engine: Engine) -> APIRouter:
    """Only when ACCOUNTABLE_TESTING=1: lets the end-to-end tests reload the sample data quickly."""
    testing_routes = APIRouter(prefix="/api/testing")

    @testing_routes.post("/reset", status_code=204)
    def reset(today: Today, now: Now) -> Response:
        load_sample_data(engine, today, now)
        return Response(status_code=204)

    return testing_routes


def create_app(engine: Engine) -> FastAPI:
    prepare_database(engine)
    app = FastAPI(title="Accountable", docs_url="/api/docs", openapi_url="/api/openapi.json")
    app.state.engine = engine
    register_error_handlers(app)
    app.include_router(router)

    if testing():
        app.include_router(testing_router(engine))

    return app


_app: FastAPI | None = None


def __getattr__(name: str) -> Any:
    """`app` is made on first use, so importing this module has no side effects."""
    global _app
    if name == "app":
        if _app is None:
            _app = create_app(make_engine(db_path()))
        return _app
    raise AttributeError(name)

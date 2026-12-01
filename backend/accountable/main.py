"""The FastAPI app: the API, sign-in, and in the built app the frontend too (spec 4.10)."""

from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, Request, Response
from fastapi.responses import FileResponse
from sqlalchemy import Engine
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import auth
from .api import router
from .auth import SignIn, current_user, sign_in_for_test_mode, supabase_sign_in
from .db import prepare_database
from .dependencies import Conn, Now, Today
from .errors import register_error_handlers
from .seed import load_sample_data
from .settings import render_port, repo_root, testing

DIST = repo_root() / "frontend" / "dist"

# Only in test mode: lets the end-to-end tests reload the sample data quickly.
reset_router = APIRouter(prefix="/api/testing", dependencies=[Depends(current_user)])


@reset_router.post("/reset", status_code=204)
def reset(conn: Conn, today: Today, now: Now) -> Response:
    load_sample_data(conn, today, now)
    return Response(status_code=204)


def create_app(engine: Engine, sign_in: SignIn | None = None, built: bool = False) -> FastAPI:
    """The app on `engine`. `built` also serves the built frontend, as on Render and with `npm start`."""
    if testing() and render_port() is not None:
        # Test mode's sign-in takes a password written in the repo, so it must never answer on the web.
        raise RuntimeError("Accountable won't start in test mode with PORT set, as it is on Render.")
    if built and not (DIST / "index.html").is_file():
        raise RuntimeError("The frontend isn't built yet: npm run build puts it in frontend/dist.")

    prepare_database(engine)
    # The API's own pages are off in the built app: a browser opening them can't send a token.
    docs_url, openapi_url = (None, None) if built else ("/api/docs", "/api/openapi.json")
    app = FastAPI(title="Accountable", docs_url=docs_url, openapi_url=openapi_url)
    app.state.engine = engine
    app.state.sign_in = sign_in or (sign_in_for_test_mode() if testing() else supabase_sign_in())
    register_error_handlers(app)
    app.include_router(auth.open_router)
    app.include_router(router)
    if testing():
        app.include_router(auth.testing_router)
        app.include_router(reset_router)
    if built:
        serve_built_frontend(app, DIST)
    return app


def serve_built_frontend(app: FastAPI, dist: Path) -> None:
    """Any address outside /api gets the file it names in `dist`, or the app's page (spec 4.10)."""
    root = dist.resolve()

    @app.api_route("/{path:path}", methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
    def frontend(path: str, request: Request) -> FileResponse:
        if path == "api" or path.startswith("api/") or request.method not in ("GET", "HEAD"):
            raise StarletteHTTPException(404)
        file = (root / path).resolve()
        if path and file.is_file() and file.is_relative_to(root):
            # Vite names each built file after its contents, so a new build never reuses a name.
            forever = path.startswith("assets/")
            return FileResponse(
                file, headers={"Cache-Control": "public, max-age=31536000, immutable"} if forever else {}
            )
        # So a link to /deals/12 opens the deal; asked for again each time, so a new build shows at once.
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})

"""Settings, read from environment variables (spec 4.1).

Locally, `npm run dev`, `npm start` and `npm run seed` load the Supabase settings from .env;
on Render they come from its own settings. Test mode never reads them (decision 12).
"""

import os
from pathlib import Path
from zoneinfo import ZoneInfo

DEFAULT_TIME_ZONE = "Europe/Paris"


class MissingSetting(RuntimeError):
    """A setting Accountable can't run without."""


def repo_root() -> Path:
    """The folder that holds pyproject.toml (backend/accountable/settings.py is two levels down)."""
    return Path(__file__).resolve().parents[2]


def testing() -> bool:
    """ACCOUNTABLE_TESTING=1: a local SQLite file and the backend's own sign-in, never Supabase."""
    return os.environ.get("ACCOUNTABLE_TESTING") == "1"


def _supabase_setting(name: str) -> str:
    if testing():
        # A guard, so test mode can never reach the team's data even with .env loaded.
        raise RuntimeError(f"Test mode never reads {name}.")
    value = os.environ.get(name, "").strip()
    if not value:
        raise MissingSetting(f'Accountable needs {name}. "How to run" in docs/STATUS.md says where to find it.')
    return value


def database_url() -> str:
    """DATABASE_URL: Supabase's PostgreSQL, through its session pooler."""
    return _supabase_setting("DATABASE_URL")


def supabase_url() -> str:
    """SUPABASE_URL, without a trailing slash."""
    return _supabase_setting("SUPABASE_URL").rstrip("/")


def supabase_publishable_key() -> str:
    return _supabase_setting("SUPABASE_PUBLISHABLE_KEY")


def time_zone() -> ZoneInfo:
    """The team's time zone (decision 14): ACCOUNTABLE_TIME_ZONE, or Europe/Paris."""
    return ZoneInfo(os.environ.get("ACCOUNTABLE_TIME_ZONE") or DEFAULT_TIME_ZONE)


def db_path() -> Path:
    """In test mode, ACCOUNTABLE_DB, or data/e2e.db. A relative path is taken from the repo root."""
    path = Path(os.environ.get("ACCOUNTABLE_DB") or "data/e2e.db")
    if not path.is_absolute():
        path = repo_root() / path
    return path


def api_port() -> int:
    return int(os.environ.get("ACCOUNTABLE_API_PORT") or "8000")


def render_port() -> int | None:
    """PORT, which Render sets. None on this computer."""
    raw = os.environ.get("PORT")
    return int(raw) if raw else None

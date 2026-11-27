"""Settings, read from environment variables. All are optional."""

import os
from pathlib import Path


def repo_root() -> Path:
    """The folder that holds pyproject.toml (backend/accountable/settings.py is two levels down)."""
    return Path(__file__).resolve().parents[2]


def db_path() -> Path:
    """ACCOUNTABLE_DB, or data/accountable.db. A relative path is taken from the repo root."""
    raw = os.environ.get("ACCOUNTABLE_DB") or "data/accountable.db"
    path = Path(raw)
    if not path.is_absolute():
        path = repo_root() / path
    return path


def api_port() -> int:
    return int(os.environ.get("ACCOUNTABLE_API_PORT") or "8000")


def testing() -> bool:
    """When ACCOUNTABLE_TESTING=1, the backend adds POST /api/testing/reset."""
    return os.environ.get("ACCOUNTABLE_TESTING") == "1"

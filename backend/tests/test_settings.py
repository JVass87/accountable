"""The settings of spec 4.1, and test mode never reading the Supabase ones (decision 12)."""

import re
from zoneinfo import ZoneInfo

import pytest
from accountable import settings

SUPABASE_SETTINGS = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
READERS = (settings.database_url, settings.supabase_url, settings.supabase_publishable_key)


@pytest.fixture
def plain_environment(monkeypatch):
    for name in (*SUPABASE_SETTINGS, "ACCOUNTABLE_TESTING", "ACCOUNTABLE_TIME_ZONE", "ACCOUNTABLE_DB", "PORT"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.delenv("ACCOUNTABLE_API_PORT", raising=False)
    return monkeypatch


def test_the_defaults(plain_environment):
    assert settings.time_zone() == ZoneInfo("Europe/Paris")
    assert settings.testing() is False
    assert settings.db_path() == settings.repo_root() / "data" / "e2e.db"
    assert settings.api_port() == 8000
    assert settings.render_port() is None


def test_the_settings_from_the_environment(plain_environment):
    plain_environment.setenv("DATABASE_URL", "postgresql://user:pw@pooler.example:5432/postgres")
    plain_environment.setenv("SUPABASE_URL", "https://project.supabase.example/")
    plain_environment.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example")
    plain_environment.setenv("PORT", "10000")
    assert settings.database_url() == "postgresql://user:pw@pooler.example:5432/postgres"
    assert settings.supabase_url() == "https://project.supabase.example"
    assert settings.supabase_publishable_key() == "sb_publishable_example"
    assert settings.render_port() == 10000


@pytest.mark.parametrize("read", READERS, ids=SUPABASE_SETTINGS)
def test_a_missing_supabase_setting_says_which(plain_environment, read):
    with pytest.raises(settings.MissingSetting, match="Accountable needs"):
        read()


@pytest.mark.parametrize("read", READERS, ids=SUPABASE_SETTINGS)
def test_test_mode_never_reads_the_supabase_settings_even_when_they_are_set(plain_environment, read):
    for name in SUPABASE_SETTINGS:
        plain_environment.setenv(name, "set in .env")
    plain_environment.setenv("ACCOUNTABLE_TESTING", "1")
    with pytest.raises(RuntimeError, match="Test mode never reads"):
        read()


def test_render_yaml_never_sets_test_mode_and_sets_the_team_time_zone():
    render_yaml = (settings.repo_root() / "render.yaml").read_text(encoding="utf-8")
    assert "ACCOUNTABLE_TESTING" not in render_yaml
    assert re.search(r"key: ACCOUNTABLE_TIME_ZONE\s+value: Europe/Paris\b", render_yaml)
    for name in SUPABASE_SETTINGS:
        assert re.search(rf"key: {name}\s+sync: false\b", render_yaml)

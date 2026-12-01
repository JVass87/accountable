"""Sign-in (spec 4.9): every route but two refuses a request without a valid token (decision 16),
the signing keys, the person taken from the token, /api/config, and test mode's own sign-in (decision 12).
"""

import os
import re
from datetime import UTC, datetime, timedelta
from functools import cache
from unittest.mock import patch

import jwt
import pytest
from accountable import settings
from accountable.auth import TEST_PASSWORD, LocalKeys, SignIn, SupabaseKeys
from accountable.db import create_schema
from accountable.main import create_app
from accountable.sample_data import TEAMMATES
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jwt import PyJWKClient, PyJWKClientConnectionError
from jwt.algorithms import ECAlgorithm
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from .conftest import SIGN_IN, ok, token_for

OPEN_ROUTES = {"/api/health", "/api/config", "/api/testing/sign-in"}
SUPABASE = "https://project.supabase.example"


def other_key_token() -> str:
    """A token like a good one, but signed with another key under the same name."""
    claims = jwt.decode(token_for(), options={"verify_signature": False})
    return LocalKeys().sign(claims)


BAD_TOKENS = {
    "no token": None,
    "not a token": lambda: "not-a-token",
    "run out": lambda: token_for(exp=datetime.now(UTC) - timedelta(minutes=1)),
    "another key": other_key_token,
    "wrong audience": lambda: token_for(aud="anon"),
    "wrong issuer": lambda: token_for(iss=f"{SUPABASE}/auth/v1"),
    "anonymous sign-in": lambda: token_for(is_anonymous=True),
}


def every_route(app: FastAPI) -> list[tuple[str, str]]:
    """Each method and address of the app, from its own description, so a new route can't be missed."""
    return [
        (method.upper(), re.sub(r"\{[^}]+\}", "1", path))
        for path, methods in app.openapi()["paths"].items()
        for method in methods
    ]


@cache
def guarded_app() -> FastAPI:
    """The app in test mode, so its testing routes are there too. A refused request never reaches the
    database, so it's one in memory.
    """
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    create_schema(engine)
    with patch.dict(os.environ, {"ACCOUNTABLE_TESTING": "1"}):
        return create_app(engine, sign_in=SIGN_IN)


# Listed once, as the tests are collected: describing the app takes most of a second.
GUARDED_ROUTES = [(method, path) for method, path in every_route(guarded_app()) if path not in OPEN_ROUTES]


def test_every_route_is_listed():
    assert len(GUARDED_ROUTES) > 25
    assert ("POST", "/api/testing/reset") in GUARDED_ROUTES


@pytest.mark.parametrize("kind", BAD_TOKENS)
@pytest.mark.parametrize(("method", "path"), GUARDED_ROUTES)
def test_every_route_but_the_open_ones_refuses_a_bad_token(method, path, kind):
    make_token = BAD_TOKENS[kind]
    headers = {"Authorization": f"Bearer {make_token()}"} if make_token else {}
    response = TestClient(guarded_app(), headers=headers).request(method, path, json={})
    assert response.status_code == 401
    assert response.json() == {"detail": "Sign in to continue.", "fields": {}}


def test_a_good_token_is_accepted(client):
    assert ok(client.get("/api/me")) == {
        "id": "user-robin",
        "email": "robin.park@example.com",
        "full_name": "Robin Park",
    }


def test_the_person_comes_from_the_token_even_when_the_body_names_another(client):
    body = {"name": "Larkspur Learning", "created_by": "someone-else", "updated_by": "someone-else"}
    organization = ok(client.post("/api/organizations", json=body), 201)
    assert organization["created_by"] == organization["updated_by"] == {"id": "user-robin", "name": "Robin Park"}


# ---------- Supabase's signing keys ----------


class KeysFromSupabase(PyJWKClient):
    """Supabase's keys address, answered by the test instead of the network."""

    def __init__(self, *key_sets: list[dict]) -> None:
        super().__init__(f"{SUPABASE}/auth/v1/.well-known/jwks.json")
        self.key_sets = key_sets
        self.fetches = 0

    def fetch_data(self) -> dict:
        if not self.key_sets:
            raise PyJWKClientConnectionError("No network in the tests.")
        data = {"keys": self.key_sets[min(self.fetches, len(self.key_sets) - 1)]}
        self.fetches += 1
        if self.jwk_set_cache is not None:
            self.jwk_set_cache.put(data)
        return data


def signing_key(kid: str) -> tuple[ec.EllipticCurvePrivateKey, dict]:
    private_key = ec.generate_private_key(ec.SECP256R1())
    public = ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    return private_key, {**public, "kid": kid, "alg": "ES256", "use": "sig"}


def supabase_token(private_key: ec.EllipticCurvePrivateKey, kid: str) -> str:
    claims = {
        "sub": "user-dana",
        "email": "dana@example.com",
        "user_metadata": {"full_name": "Dana Whitfield"},
        "aud": "authenticated",
        "iss": f"{SUPABASE}/auth/v1",
        "exp": datetime.now(UTC) + timedelta(hours=1),
    }
    return jwt.encode(claims, private_key, algorithm="ES256", headers={"kid": kid})


def supabase_client(engine, keys: KeysFromSupabase) -> TestClient:
    sign_in = SignIn("supabase", SupabaseKeys(keys), f"{SUPABASE}/auth/v1", SUPABASE, "sb_publishable_example")
    return TestClient(create_app(engine, sign_in=sign_in))


def test_a_token_naming_an_unknown_key_makes_the_backend_fetch_the_keys_again_once(engine):
    old_key, old_jwk = signing_key("old")
    new_key, new_jwk = signing_key("new")
    keys = KeysFromSupabase([old_jwk], [old_jwk, new_jwk])
    with supabase_client(engine, keys) as client:
        me = client.get("/api/me", headers={"Authorization": f"Bearer {supabase_token(old_key, 'old')}"})
        assert ok(me)["full_name"] == "Dana Whitfield"
        assert keys.fetches == 1

        for _ in range(2):
            ok(client.get("/api/me", headers={"Authorization": f"Bearer {supabase_token(new_key, 'new')}"}))
        assert keys.fetches == 2

        # Right after a fetch, PyJWT waits a while before fetching again, so forged key names can't flood Supabase.
        unknown = client.get("/api/me", headers={"Authorization": f"Bearer {supabase_token(new_key, 'unknown')}"})
        assert unknown.status_code == 401
        assert keys.fetches == 2


def test_when_the_keys_cant_be_fetched_the_request_gets_503(engine):
    private_key, _ = signing_key("any")
    with supabase_client(engine, KeysFromSupabase()) as client:
        response = client.get("/api/me", headers={"Authorization": f"Bearer {supabase_token(private_key, 'any')}"})
    assert response.status_code == 503
    assert response.json()["detail"] == "Accountable can't reach its sign-in service. Try again in a moment."


def test_test_mode_tokens_are_refused_outside_test_mode(engine):
    _, jwk = signing_key("new")
    with supabase_client(engine, KeysFromSupabase([jwk])) as client:
        response = client.get("/api/me", headers={"Authorization": f"Bearer {token_for()}"})
    assert response.status_code == 401


# ---------- /api/config ----------


def test_config_in_test_mode(engine, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    with TestClient(create_app(engine)) as client:
        assert ok(client.get("/api/config")) == {
            "sign_in": "test",
            "supabase_url": None,
            "supabase_publishable_key": None,
            "time_zone": "Europe/Paris",
        }


def test_config_with_supabase_needs_no_sign_in(engine, monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_TESTING", raising=False)
    monkeypatch.setenv("SUPABASE_URL", f"{SUPABASE}/")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_example")
    monkeypatch.setenv("ACCOUNTABLE_TIME_ZONE", "America/New_York")
    with TestClient(create_app(engine)) as client:
        assert ok(client.get("/api/config")) == {
            "sign_in": "supabase",
            "supabase_url": SUPABASE,
            "supabase_publishable_key": "sb_publishable_example",
            "time_zone": "America/New_York",
        }


# ---------- Test mode's sign-in ----------


@pytest.fixture
def in_test_mode(engine, monkeypatch):
    """The app in test mode, with the Supabase settings set as in .env, and failing if anything reads them."""
    monkeypatch.setenv("ACCOUNTABLE_TESTING", "1")
    for name in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        monkeypatch.setenv(name, "set in .env")

    def never(*_args):
        raise AssertionError("test mode read a Supabase setting")

    for reader in ("database_url", "supabase_url", "supabase_publishable_key"):
        monkeypatch.setattr(settings, reader, never)
    with TestClient(create_app(engine)) as client:
        yield client


def sign_in(client: TestClient, email: str, password: str = TEST_PASSWORD):
    return client.post("/api/testing/sign-in", json={"email": email, "password": password})


@pytest.mark.parametrize("teammate", TEAMMATES, ids=lambda t: t.full_name)
def test_test_mode_signs_in_each_teammate_with_the_test_password(in_test_mode, teammate):
    signed_in = ok(sign_in(in_test_mode, f" {teammate.email.upper()} "))
    assert signed_in["expires_in"] == 24 * 60 * 60
    me = ok(in_test_mode.get("/api/me", headers={"Authorization": f"Bearer {signed_in['access_token']}"}))
    assert me == {"id": teammate.id, "email": teammate.email, "full_name": teammate.full_name}


@pytest.mark.parametrize(
    ("email", "password"), [("maya.ito@example.com", "wrong"), ("robin.park@example.com", TEST_PASSWORD)]
)
def test_test_mode_refuses_a_wrong_password_and_an_unknown_email_alike(in_test_mode, email, password):
    response = sign_in(in_test_mode, email, password)
    assert response.status_code == 400
    assert response.json() == {"detail": "That email and password don't match.", "fields": {}}


def test_test_mode_accepts_only_its_own_tokens(in_test_mode):
    private_key, _ = signing_key("new")
    for token in (token_for(), supabase_token(private_key, "new")):
        assert in_test_mode.get("/api/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401

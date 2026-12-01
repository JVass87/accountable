"""Who is asking: the token check of spec 4.9, the routes that answer without sign-in (decision 16),
and test mode's own sign-in (decision 12).
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated, Any, Literal, Protocol

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, PyJWKClientConnectionError

from . import clock, settings
from .dependencies import Conn, Now, Today
from .errors import SIGN_IN_SERVICE_UNREACHABLE, AppError, sign_in_first
from .sample_data import TEAMMATES
from .schemas import Config, SignedIn, SignInRequest
from .services.users import bring_up_to_date

AUDIENCE = "authenticated"
ALGORITHMS = ["ES256"]

# Test mode only. A plain word, written here, in e2e/helpers.ts and in ui-check.md.
TEST_PASSWORD = "teammate"
TEST_ISSUER = "accountable-test-mode"
TEST_TOKEN_SECONDS = 24 * 60 * 60  # a day, so the tests never need to renew one
WRONG_EMAIL_OR_PASSWORD = "That email and password don't match."


@dataclass(frozen=True)
class Person:
    """The signed-in person, as their token describes them."""

    id: str
    email: str
    full_name: str | None


class KeySource(Protocol):
    def signing_key(self, kid: str) -> Any:
        """The public key for `kid`, or a jwt.PyJWTError if there's none."""
        ...


class SupabaseKeys:
    """The project's signing keys, fetched from Supabase and kept in memory.

    PyJWKClient fetches them again when a token names a key it doesn't know, such as after a rotation.
    """

    def __init__(self, client: PyJWKClient) -> None:
        self.client = client

    def signing_key(self, kid: str) -> Any:
        return self.client.get_signing_key(kid).key


class LocalKeys:
    """Test mode's key, made when the backend starts, so its tokens die with it."""

    kid = "accountable-test-mode"

    def __init__(self) -> None:
        self._private_key = ec.generate_private_key(ec.SECP256R1())

    def signing_key(self, kid: str) -> Any:
        if kid != self.kid:
            raise jwt.InvalidTokenError("Not test mode's key.")
        return self._private_key.public_key()

    def sign(self, claims: dict[str, Any]) -> str:
        return jwt.encode(claims, self._private_key, algorithm="ES256", headers={"kid": self.kid})


@dataclass(frozen=True)
class SignIn:
    """Where people sign in, and how their tokens are checked."""

    kind: Literal["supabase", "test"]
    keys: KeySource
    issuer: str
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None


def supabase_sign_in() -> SignIn:
    url = settings.supabase_url()
    client = PyJWKClient(f"{url}/auth/v1/.well-known/jwks.json", timeout=10)
    return SignIn("supabase", SupabaseKeys(client), f"{url}/auth/v1", url, settings.supabase_publishable_key())


def sign_in_for_test_mode() -> SignIn:
    return SignIn("test", LocalKeys(), TEST_ISSUER)


def person_from_token(sign_in: SignIn, token: str) -> Person:
    """The person a token names, if it's signed with one of the keys, for this app, and hasn't run out."""
    try:
        kid = jwt.get_unverified_header(token).get("kid")
        if not isinstance(kid, str):
            raise jwt.InvalidTokenError("The token names no key.")
        claims = jwt.decode(
            token,
            sign_in.keys.signing_key(kid),
            algorithms=ALGORITHMS,
            audience=AUDIENCE,
            issuer=sign_in.issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except PyJWKClientConnectionError as error:
        raise AppError(503, SIGN_IN_SERVICE_UNREACHABLE) from error
    except jwt.PyJWTError as error:
        raise sign_in_first() from error
    if claims.get("is_anonymous"):
        raise sign_in_first()
    full_name = str((claims.get("user_metadata") or {}).get("full_name") or "").strip()
    return Person(id=str(claims["sub"]), email=str(claims.get("email") or ""), full_name=full_name or None)


_bearer = HTTPBearer(auto_error=False)


def signed_in_person(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Person:
    """Checks the token before anything touches the database."""
    if credentials is None:
        raise sign_in_first()
    return person_from_token(request.app.state.sign_in, credentials.credentials)


def current_user(person: Annotated[Person, Depends(signed_in_person)], conn: Conn, now: Now) -> Person:
    """The signed-in person, with their row in `users` brought up to date from their token (decision 15)."""
    bring_up_to_date(conn, person.id, person.email, person.full_name, now)
    return person


CurrentUser = Annotated[Person, Depends(current_user)]


# ---------- Routes that answer without sign-in (decision 16) ----------

open_router = APIRouter(prefix="/api")


@open_router.get("/health")
def health(today: Today) -> dict[str, str]:
    """Says the backend is up."""
    return {"status": "ok", "today": today.isoformat()}


@open_router.get("/config", response_model=Config)
def config(request: Request) -> Any:
    """What the sign-in screen needs: where to sign in, and the team's time zone."""
    sign_in: SignIn = request.app.state.sign_in
    return {
        "sign_in": sign_in.kind,
        "supabase_url": sign_in.supabase_url,
        "supabase_publishable_key": sign_in.supabase_publishable_key,
        "time_zone": settings.time_zone().key,
    }


# ---------- Test mode's sign-in (decision 12) ----------

testing_router = APIRouter(prefix="/api/testing")


@testing_router.post("/sign-in", response_model=SignedIn)
def sign_in_as_teammate(body: SignInRequest, request: Request) -> Any:
    """A day-long token for one of the made-up teammates, with the test password."""
    keys = request.app.state.sign_in.keys
    teammate = next((t for t in TEAMMATES if t.email == body.email.strip().lower()), None)
    if not isinstance(keys, LocalKeys) or teammate is None or body.password != TEST_PASSWORD:
        raise AppError(400, WRONG_EMAIL_OR_PASSWORD)
    # The real clock, not the request's `now`: tokens are checked against it.
    now = clock.now_utc()
    token = keys.sign(
        {
            "sub": teammate.id,
            "email": teammate.email,
            "user_metadata": {"full_name": teammate.full_name},
            "aud": AUDIENCE,
            "iss": TEST_ISSUER,
            "iat": now,
            "exp": now + timedelta(seconds=TEST_TOKEN_SECONDS),
        }
    )
    return {"access_token": token, "expires_in": TEST_TOKEN_SECONDS}

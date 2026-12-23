"""Registration, login, sessions, password reset, verification, OIDC and rate limits."""

import time
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import select, update

from app.core.config import get_settings
from app.core.errors import Unauthorized
from app.core.security import ALGORITHM, AUDIENCE, ISSUER, hash_password, verify_password
from app.database.session import SessionFactory
from app.models import User, UserSession
from app.services import auth
from app.services.oidc import OidcIdentity, OidcVerifier
from tests.conftest import PASSWORD


def test_password_hashing():
    hashed = hash_password(PASSWORD)
    assert PASSWORD not in hashed
    assert verify_password(PASSWORD, hashed)
    assert not verify_password("wrong", hashed)
    assert not verify_password(PASSWORD, None)


async def test_register_creates_owner_and_stores_no_plaintext(owner):
    me = await owner.get("/auth/me")
    assert me["memberships"][0]["role"] == "owner"
    assert me["user"]["email_verified_at"] is None
    async with SessionFactory() as db:
        user = await db.scalar(select(User).where(User.email == owner.email))
        assert user.password_hash.startswith("$argon2id$")
        session = await db.scalar(select(UserSession).where(UserSession.user_id == user.id))
        assert session.refresh_token_hash != owner.refresh_token


async def test_register_rejects_duplicate_email_in_any_case(http, owner):
    body = {"full_name": "X", "email": owner.email.upper(), "password": PASSWORD}
    response = await http.post("/auth/register", json=body)
    assert response.status_code == 409
    assert response.json()["error"]["fields"]["email"]


async def test_validation_errors_never_echo_the_password(http):
    body = {"full_name": "X", "email": "not-an-email", "password": "shorty"}
    response = await http.post("/auth/register", json=body)
    assert response.status_code == 422
    assert set(response.json()["error"]["fields"]) == {"email", "password"}
    assert "shorty" not in response.text


async def test_login(http, owner):
    good = await http.post("/auth/login", json={"email": owner.email, "password": PASSWORD})
    assert good.status_code == 200
    wrong = await http.post("/auth/login", json={"email": owner.email, "password": "nope"})
    unknown = await http.post("/auth/login", json={"email": "no@example.com", "password": "nope"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json()["error"]["message"] == unknown.json()["error"]["message"]


async def test_requests_need_a_valid_token(http, owner):
    assert (await http.get("/auth/me")).status_code == 401
    secret = get_settings().secret_key.get_secret_value()
    claims = {
        "sub": owner.id,
        "sid": str(uuid.uuid4()),
        "iss": ISSUER,
        "aud": AUDIENCE,
        "exp": datetime.now(UTC) + timedelta(minutes=5),
    }
    bad_tokens = [
        "garbage",
        jwt.encode(claims, "another-secret-that-is-long-enough-000", ALGORITHM),
        jwt.encode({**claims, "exp": datetime.now(UTC) - timedelta(minutes=1)}, secret, ALGORITHM),
        jwt.encode({**claims, "aud": "someone-else"}, secret, ALGORITHM),
        jwt.encode(claims, None, "none"),
        # Correctly signed, but the session does not exist.
        jwt.encode(claims, secret, ALGORITHM),
    ]
    for token in bad_tokens:
        response = await http.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401


async def test_refresh_then_logout_ends_the_session_at_once(http, owner):
    refreshed = await http.post("/auth/refresh", json={"refresh_token": owner.refresh_token})
    assert refreshed.status_code == 200
    owner.token = refreshed.json()["access_token"]
    await owner.post("/auth/logout", status=204)
    assert (await owner.call("GET", "/auth/me")).status_code == 401
    again = await http.post("/auth/refresh", json={"refresh_token": owner.refresh_token})
    assert again.status_code == 401


async def test_expired_session_is_rejected(http, owner):
    async with SessionFactory() as db:
        await db.execute(
            update(UserSession)
            .where(UserSession.user_id == uuid.UUID(owner.id))
            .values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        await db.commit()
    assert (await owner.call("GET", "/auth/me")).status_code == 401
    response = await http.post("/auth/refresh", json={"refresh_token": owner.refresh_token})
    assert response.status_code == 401


async def test_email_verification_link_works_once(http, owner, outbox):
    token = outbox.token(owner.email)
    assert (await http.post("/auth/verify-email", json={"token": token})).status_code == 200
    assert (await owner.get("/auth/me"))["user"]["email_verified_at"]
    assert (await http.post("/auth/verify-email", json={"token": token})).status_code == 400


async def test_password_reset(http, owner, outbox):
    known = await http.post("/auth/forgot-password", json={"email": owner.email})
    unknown = await http.post("/auth/forgot-password", json={"email": "nobody@example.com"})
    assert known.json() == unknown.json()
    first = outbox.token(owner.email)
    await http.post("/auth/forgot-password", json={"email": owner.email})
    second = outbox.token(owner.email)

    body = {"token": first, "password": "a-brand-new-password"}
    assert (await http.post("/auth/reset-password", json=body)).status_code == 400
    body["token"] = second
    assert (await http.post("/auth/reset-password", json=body)).status_code == 200
    assert (await http.post("/auth/reset-password", json=body)).status_code == 400

    # Existing sessions end, the old password stops working and the new one works.
    assert (await owner.call("GET", "/auth/me")).status_code == 401
    login = {"email": owner.email, "password": PASSWORD}
    assert (await http.post("/auth/login", json=login)).status_code == 401
    login["password"] = "a-brand-new-password"
    assert (await http.post("/auth/login", json=login)).status_code == 200


async def test_verification_token_cannot_reset_a_password(http, owner, outbox):
    body = {"token": outbox.token(owner.email), "password": "a-brand-new-password"}
    assert (await http.post("/auth/reset-password", json=body)).status_code == 400


async def test_change_password_signs_out_other_devices(http, owner):
    other = await http.post("/auth/login", json={"email": owner.email, "password": PASSWORD})
    body = {"current_password": "wrong", "new_password": "a-brand-new-password"}
    await owner.post("/auth/change-password", body, status=400)
    body["current_password"] = PASSWORD
    await owner.post("/auth/change-password", body, status=200)
    assert len(await owner.get("/auth/sessions")) == 1
    refresh = {"refresh_token": other.json()["refresh_token"]}
    assert (await http.post("/auth/refresh", json=refresh)).status_code == 401


async def test_sessions_of_other_people_cannot_be_revoked(owner, sign_up):
    stranger = await sign_up()
    session = (await owner.get("/auth/sessions"))[0]
    assert session["is_current"]
    await stranger.call("DELETE", f"/auth/sessions/{session['id']}")
    assert (await owner.call("GET", "/auth/me")).status_code == 200


async def test_profile_update(owner):
    response = await owner.call("PUT", "/auth/me", json={"full_name": "New", "job_title": " "})
    assert response.json()["full_name"] == "New"
    assert response.json()["job_title"] is None


@pytest.mark.rate_limited
async def test_login_attempts_are_limited(http):
    body = {"email": f"{uuid.uuid4().hex}@example.com", "password": "nope"}
    codes = [(await http.post("/auth/login", json=body)).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


# OpenID Connect


@pytest.fixture(scope="module")
def signing_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def _id_token(key, **overrides):
    claims = {
        "iss": "https://idp.example",
        "aud": "nexora",
        "sub": "abc",
        "email": "Person@Example.com",
        "email_verified": True,
        "name": "Person",
        "iat": int(time.time()),
        "exp": int(time.time()) + 60,
    }
    return jwt.encode({**claims, **overrides}, key, "RS256")


def test_oidc_token_validation(signing_key):
    keys = SimpleNamespace(
        get_signing_key_from_jwt=lambda _: SimpleNamespace(key=signing_key.public_key())
    )
    verifier = OidcVerifier("https://idp.example", "nexora", keys)
    identity = verifier.verify(_id_token(signing_key))
    assert identity.email == "person@example.com"
    assert identity.email_verified

    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    for bad in (
        _id_token(signing_key, aud="another-app"),
        _id_token(signing_key, iss="https://evil.example"),
        _id_token(signing_key, exp=int(time.time()) - 10),
        _id_token(signing_key, email=""),
        _id_token(other_key),
    ):
        with pytest.raises(Unauthorized):
            verifier.verify(bad)


async def test_oidc_takes_over_an_unverified_account_safely(http, owner):
    """Someone who registered another person's address must not keep access to it."""
    identity = OidcIdentity(f"idp|{owner.id}", owner.email, True, "Real Owner")
    async with SessionFactory() as db:
        result = await auth.login_with_oidc(db, identity, None)
    assert str(result.user.id) == owner.id
    assert (await owner.call("GET", "/auth/me")).status_code == 401
    login = {"email": owner.email, "password": PASSWORD}
    assert (await http.post("/auth/login", json=login)).status_code == 401


async def test_oidc_refuses_unverified_email(owner):
    async with SessionFactory() as db:
        with pytest.raises(Unauthorized):
            await auth.login_with_oidc(db, OidcIdentity("idp|x", owner.email, False, "X"), None)


async def test_oidc_endpoint_is_absent_when_not_configured(http):
    assert (await http.post("/auth/oidc", json={"id_token": "x"})).status_code == 404

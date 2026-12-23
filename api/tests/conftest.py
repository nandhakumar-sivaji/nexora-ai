"""Tests run against a real PostgreSQL test database, using the same restricted role as the API."""

import os
import re
import subprocess
import sys
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pytest
from dotenv import dotenv_values

ROOT = Path(__file__).resolve().parents[2]
_env = {**dotenv_values(ROOT / ".env"), **os.environ}
TEST_URL = _env.get("TEST_DATABASE_URL")
OWNER_URL = _env.get("TEST_MIGRATION_DATABASE_URL")
if not TEST_URL or not OWNER_URL or not TEST_URL.rpartition("/")[2].endswith("_test"):
    pytest.exit("Set TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL to a *_test database.", 1)

# Settings are read at import time, so these must be set before the app is imported.
os.environ.update(
    APP_ENV="test",
    DATABASE_URL=TEST_URL,
    MIGRATION_DATABASE_URL=OWNER_URL,
    SECRET_KEY="test-secret-key-that-is-long-enough-000",
    MAX_UPLOAD_MB="1",
    LOG_LEVEL="WARNING",
    EMAIL_PROVIDER="file",
    OIDC_ISSUER_URL="",
    OIDC_CLIENT_ID="",
)

from httpx import ASGITransport, AsyncClient, Response  # noqa: E402

from app.core import rate_limit  # noqa: E402
from app.main import app  # noqa: E402
from app.services import email, storage  # noqa: E402

PASSWORD = "correct-horse-battery"


@pytest.fixture(scope="session", autouse=True)
def _migrate() -> None:
    api = ROOT / "api"
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"], cwd=api, check=True
    )


@dataclass
class Outbox:
    messages: list[tuple[str, str, str]] = field(default_factory=list)

    async def send(self, to: str, subject: str, body: str) -> None:
        self.messages.append((to, subject, body))

    def token(self, to: str) -> str:
        """The token in the newest message to this address."""
        body = next(body for address, _, body in reversed(self.messages) if address == to)
        match = re.search(r"#token=(\S+)", body)
        assert match
        return match.group(1)


@pytest.fixture(autouse=True)
def outbox(monkeypatch: pytest.MonkeyPatch) -> Outbox:
    box = Outbox()
    monkeypatch.setattr(email, "get_email_sender", lambda: box)
    return box


@pytest.fixture(autouse=True)
def upload_dir(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    from app.api.v1 import workspace
    from app.services import documents

    local = storage.LocalStorage(tmp_path)
    for module in (workspace, documents):
        monkeypatch.setattr(module, "get_storage", lambda: local)
    return tmp_path


@pytest.fixture(autouse=True)
def _no_rate_limits(monkeypatch: pytest.MonkeyPatch, request: pytest.FixtureRequest) -> None:
    if "rate_limited" not in request.keywords:

        async def allow(*_: Any, **__: Any) -> None: ...

        monkeypatch.setattr(rate_limit, "enforce", allow)


@pytest.fixture
async def http() -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://api/api/v1") as client:
        yield client


@dataclass
class Actor:
    """A logged-in person acting in one organization."""

    http: AsyncClient
    id: str
    email: str
    name: str
    token: str
    refresh_token: str
    org_id: str | None = None

    async def call(self, method: str, path: str, **kwargs: Any) -> Response:
        headers = {"Authorization": f"Bearer {self.token}"}
        if self.org_id:
            headers["X-Organization-Id"] = self.org_id
        return await self.http.request(method, path, headers=headers, **kwargs)

    async def get(self, path: str, **params: Any) -> Any:
        response = await self.call("GET", path, params=params)
        assert response.status_code == 200, response.text
        return response.json()

    async def post(self, path: str, json: Any = None, *, status: int = 201) -> Any:
        response = await self.call("POST", path, json=json)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    async def patch(self, path: str, json: Any, *, status: int = 200) -> Any:
        response = await self.call("PATCH", path, json=json)
        assert response.status_code == status, response.text
        return response.json()

    async def upload(self, name: str, content: bytes, **data: str) -> Response:
        return await self.call("POST", "/documents", files={"file": (name, content)}, data=data)


SignUp = Callable[..., Awaitable[Actor]]


@pytest.fixture
async def sign_up(http: AsyncClient) -> SignUp:
    async def _sign_up(name: str = "Asha Rao", *, organization: str | None = "Acme") -> Actor:
        address = f"{uuid.uuid4().hex[:12]}@example.com"
        body = {"full_name": name, "email": address, "password": PASSWORD}
        if organization:
            body["organization_name"] = organization
        response = await http.post("/auth/register", json=body)
        assert response.status_code == 201, response.text
        data = response.json()
        actor = Actor(
            http, data["user"]["id"], address, name, data["access_token"], data["refresh_token"]
        )
        if organization:
            me = await actor.get("/auth/me")
            actor.org_id = me["memberships"][0]["organization"]["id"]
        return actor

    return _sign_up


@pytest.fixture
async def owner(sign_up: SignUp) -> Actor:
    return await sign_up("Olivia Owner")


AddMember = Callable[..., Awaitable[Actor]]


@pytest.fixture
async def add_member(sign_up: SignUp, outbox: Outbox) -> AddMember:
    async def _add(inviter: Actor, role: str, name: str | None = None) -> Actor:
        person = await sign_up(name or f"{role.title()} Person", organization=None)
        await inviter.post("/invitations", {"email": person.email, "role": role})
        accepted = await person.post(
            "/invitations/accept", {"token": outbox.token(person.email)}, status=200
        )
        person.org_id = accepted["organization_id"]
        return person

    return _add

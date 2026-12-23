"""Request dependencies: database, identity, organization, and paging."""

import uuid
from typing import Annotated

from fastapi import Depends, Header, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, Unauthorized
from app.core.security import AccessClaims, decode_access_token
from app.database.session import get_db, set_tenant
from app.models import User
from app.services import auth
from app.services.context import OrgContext
from app.services.organizations import load_context

Db = Annotated[AsyncSession, Depends(get_db)]
_bearer = HTTPBearer(auto_error=False)


def get_claims(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> AccessClaims:
    if credentials is None:
        raise Unauthorized("Please log in.")
    return decode_access_token(credentials.credentials)


Claims = Annotated[AccessClaims, Depends(get_claims)]


async def get_current_user(db: Db, claims: Claims) -> User:
    user = await auth.authenticate(db, claims)
    await set_tenant(db, user_id=user.id)
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_context(
    db: Db,
    user: CurrentUser,
    organization_id: Annotated[uuid.UUID | None, Header(alias="X-Organization-Id")] = None,
) -> OrgContext:
    if organization_id is None:
        raise AppError("Choose an organization.", code="organization_required")
    return await load_context(db, user, organization_id)


Ctx = Annotated[OrgContext, Depends(get_context)]

PageNumber = Annotated[int, Query(ge=1, le=100_000)]
PageSize = Annotated[int, Query(ge=1, le=100)]
SearchTerm = Annotated[str | None, Query(max_length=100)]


def client_ip(request: Request) -> str:
    # Uvicorn replaces this with X-Forwarded-For only when the caller is a trusted proxy.
    return request.client.host if request.client else "unknown"


ClientIp = Annotated[str, Depends(client_ip)]
UserAgent = Annotated[str | None, Header(alias="User-Agent")]

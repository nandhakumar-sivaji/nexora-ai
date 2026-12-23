"""Database engine, sessions, and the tenant context used by row-level security."""

import uuid
from collections.abc import AsyncIterator
from typing import Any

from sqlalchemy import Connection, event, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings

engine = create_async_engine(
    get_settings().database_url.get_secret_value(), pool_pre_ping=True, pool_size=10
)


class TenantSession(Session):
    """Session that repeats its tenant settings at the start of every transaction."""


@event.listens_for(TenantSession, "after_begin")
def _apply_tenant(session: Session, _: Any, connection: Connection) -> None:
    _set_config(connection, session.info)


def _set_config(connection: Connection, info: dict[Any, Any]) -> None:
    # set_config(..., true) lasts for one transaction, so a pooled connection
    # can never carry one organization's context into another request.
    connection.execute(
        text("SELECT set_config('app.org_id', :org, true), set_config('app.user_id', :user, true)"),
        {"org": str(info.get("org_id") or ""), "user": str(info.get("user_id") or "")},
    )


SessionFactory = async_sessionmaker(
    engine, sync_session_class=TenantSession, expire_on_commit=False, autoflush=False
)


async def set_tenant(
    db: AsyncSession, *, org_id: uuid.UUID | None = None, user_id: uuid.UUID | None = None
) -> None:
    """Bind the session to a user and organization for this and later transactions."""
    if org_id is not None:
        db.info["org_id"] = org_id
    if user_id is not None:
        db.info["user_id"] = user_id
    if db.in_transaction():
        connection = await db.connection()
        await connection.run_sync(_set_config, db.info)


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionFactory() as session:
        yield session

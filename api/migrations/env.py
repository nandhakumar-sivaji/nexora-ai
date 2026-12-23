"""Alembic environment. Connects with the table owner, not the runtime role."""

import asyncio
import os

from alembic import context
from dotenv import dotenv_values
from sqlalchemy import Connection, pool
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import ROOT_DIR
from app.database.base import Base
from app.models import User  # noqa: F401  (importing the package registers every table)


def _url() -> str:
    name = "MIGRATION_DATABASE_URL"
    url = os.environ.get(name) or dotenv_values(ROOT_DIR / ".env").get(name)
    if not url:
        raise RuntimeError(f"{name} is not set")
    return url


def _run(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def _online() -> None:
    engine = create_async_engine(_url(), poolclass=pool.NullPool)
    async with engine.connect() as connection:
        await connection.run_sync(_run)
    await engine.dispose()


if context.is_offline_mode():
    context.configure(url=_url(), target_metadata=Base.metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    asyncio.run(_online())

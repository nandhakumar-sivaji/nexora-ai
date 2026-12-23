"""Liveness and readiness checks."""

from typing import Literal

import structlog
from fastapi import APIRouter, Response
from pydantic import BaseModel
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import Db
from app.core.rate_limit import get_redis

log = structlog.get_logger(__name__)
router = APIRouter(prefix="/health", tags=["Health"])


class Health(BaseModel):
    status: Literal["ok"] = "ok"


class Readiness(BaseModel):
    status: Literal["ok", "degraded", "unavailable"]
    database: bool
    redis: bool


@router.get("")
async def live() -> Health:
    return Health()


@router.get("/ready")
async def ready(db: Db, response: Response) -> Readiness:
    try:
        await db.execute(text("SELECT 1"))
        database = True
    except (SQLAlchemyError, OSError) as exc:
        log.error("readiness_database_failed", error=type(exc).__name__)
        database = False
    try:
        redis = bool(await get_redis().ping())
    except (RedisError, OSError):
        redis = False
    if not database:
        response.status_code = 503
        return Readiness(status="unavailable", database=False, redis=redis)
    # The API keeps working without Redis: rate limits fall back to memory.
    return Readiness(status="ok" if redis else "degraded", database=True, redis=redis)

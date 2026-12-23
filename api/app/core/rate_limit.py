"""Fixed-window rate limits in Redis, with an in-process fallback."""

import time

import structlog
from redis.asyncio import Redis
from redis.exceptions import RedisError

from app.core.config import get_settings
from app.core.errors import TooManyRequests
from app.core.security import hash_token

log = structlog.get_logger(__name__)

_redis: Redis | None = None
_local: dict[str, tuple[int, float]] = {}


def get_redis() -> Redis:
    global _redis
    if _redis is None:
        # protocol=2 keeps older Redis servers (before 6.0) working.
        _redis = Redis.from_url(
            get_settings().redis_url,
            protocol=2,
            decode_responses=True,
            socket_connect_timeout=1,
            socket_timeout=1,
        )
    return _redis


async def close_redis() -> None:
    global _redis
    if _redis is not None:
        await _redis.aclose()
        _redis = None


def _count_locally(key: str, window: int) -> int:
    now = time.monotonic()
    if len(_local) > 10_000:
        for stale in [k for k, (_, expires) in _local.items() if expires <= now]:
            del _local[stale]
    count, expires = _local.get(key, (0, 0.0))
    if expires <= now:
        count, expires = 0, now + window
    _local[key] = (count + 1, expires)
    return count + 1


async def enforce(scope: str, identity: str, *, limit: int, window: int) -> None:
    """Raise when `identity` has used `scope` more than `limit` times in `window` seconds."""
    key = f"nexora:rl:{scope}:{hash_token(identity)[:32]}:{int(time.time()) // window}"
    try:
        async with get_redis().pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, window)
            count = int((await pipe.execute())[0])
    except (RedisError, OSError) as exc:
        log.warning("rate_limit_redis_unavailable", error=type(exc).__name__)
        count = _count_locally(key, window)
    if count > limit:
        raise TooManyRequests("Too many attempts. Please wait a few minutes and try again.")

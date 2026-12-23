"""Structured logging: readable in development, JSON elsewhere."""

import logging
from collections.abc import MutableMapping
from typing import Any

import structlog

_SENSITIVE = ("password", "token", "secret", "authorization", "cookie", "api_key")


def _redact(_: Any, __: str, event: MutableMapping[str, Any]) -> MutableMapping[str, Any]:
    for key in event:
        if any(word in key.lower() for word in _SENSITIVE):
            event[key] = "[redacted]"
    return event


def configure_logging(level: str, *, json_logs: bool) -> None:
    logging.basicConfig(level=level, format="%(levelname)s %(name)s %(message)s")
    # Request logging is handled by our middleware, with request ids.
    logging.getLogger("uvicorn.access").disabled = True

    renderer: Any = (
        structlog.processors.JSONRenderer() if json_logs else structlog.dev.ConsoleRenderer()
    )
    processors: list[Any] = [
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.TimeStamper(fmt="iso", utc=True),
        _redact,
    ]
    if json_logs:
        processors.append(structlog.processors.format_exc_info)
    structlog.configure(
        processors=[*processors, renderer],
        wrapper_class=structlog.make_filtering_bound_logger(logging.getLevelNamesMapping()[level]),
        cache_logger_on_first_use=True,
    )

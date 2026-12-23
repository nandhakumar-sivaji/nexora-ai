"""Application entry point: uvicorn app.main:app"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

import structlog
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import auth, business, health, organizations, workspace
from app.core.config import get_settings
from app.core.errors import install_error_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import close_redis
from app.database.session import engine
from app.middleware.http import RequestMiddleware
from app.services.notifications import scan_deadlines

log = structlog.get_logger(__name__)
API_PREFIX = "/api/v1"


async def _scan_deadlines_forever(interval_seconds: int) -> None:
    while True:
        try:
            created = await scan_deadlines()
            if created:
                log.info("deadline_notifications_created", count=created)
        except Exception:
            # One failed scan must not stop later ones.
            log.exception("deadline_scan_failed")
        await asyncio.sleep(interval_seconds)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    scanner = asyncio.create_task(_scan_deadlines_forever(settings.deadline_scan_minutes * 60))
    log.info("api_started", environment=settings.app_env)
    yield
    scanner.cancel()
    with suppress(asyncio.CancelledError):
        await scanner
    await close_redis()
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level, json_logs=settings.app_env == "production")
    show_docs = settings.app_env != "production"
    app = FastAPI(
        title=f"{settings.app_name} API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/docs" if show_docs else None,
        redoc_url=None,
        openapi_url="/openapi.json" if show_docs else None,
    )
    install_error_handlers(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.web_url],
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-Organization-Id", "X-Request-Id"],
    )
    app.add_middleware(
        RequestMiddleware,
        upload_path=f"{API_PREFIX}/documents",
        max_upload_bytes=settings.max_upload_bytes,
    )
    api = APIRouter(prefix=API_PREFIX)
    for module in (health, auth, organizations, business, workspace):
        api.include_router(module.router)
    app.include_router(api)
    return app


app = create_app()

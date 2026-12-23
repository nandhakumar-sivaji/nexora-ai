"""Documents, activity, notifications, dashboard and search."""

import uuid
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, File, Form, Query, Response, UploadFile
from fastapi.responses import StreamingResponse

from app.api.deps import Ctx, PageNumber, PageSize, SearchTerm
from app.core import rate_limit
from app.core.errors import NotFound
from app.models import DocumentType
from app.schemas.business import (
    DashboardOut,
    DocumentOut,
    DocumentPatch,
    NotificationOut,
    SearchHit,
    UnreadCount,
)
from app.schemas.common import ActivityOut, Page
from app.services import activity, dashboard, documents, notifications
from app.services.storage import get_storage

router = APIRouter()


@router.get("/dashboard", tags=["Dashboard"])
async def get_dashboard(ctx: Ctx) -> DashboardOut:
    return await dashboard.get_dashboard(ctx)


@router.get("/search", tags=["Dashboard"])
async def search(
    ctx: Ctx, q: Annotated[str, Query(min_length=2, max_length=100)]
) -> list[SearchHit]:
    return await dashboard.search(ctx, q.strip())


@router.get("/activity", tags=["Activity"])
async def list_activity(
    ctx: Ctx,
    page: PageNumber = 1,
    page_size: PageSize = 20,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
    entity_id: uuid.UUID | None = None,
) -> Page[ActivityOut]:
    rows, total = await activity.list_activity(
        ctx,
        page=page,
        page_size=page_size,
        customer_id=customer_id,
        project_id=project_id,
        entity_id=entity_id,
    )
    items = [ActivityOut.model_validate(row) for row in rows]
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.get("/documents", tags=["Documents"])
async def list_documents(
    ctx: Ctx,
    page: PageNumber = 1,
    page_size: PageSize = 20,
    search: SearchTerm = None,
    file_type: DocumentType | None = None,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
) -> Page[DocumentOut]:
    items, total = await documents.list_documents(
        ctx,
        page=page,
        page_size=page_size,
        search=search,
        file_type=file_type,
        customer_id=customer_id,
        project_id=project_id,
    )
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.post("/documents", status_code=201, tags=["Documents"])
async def upload_document(
    ctx: Ctx,
    file: Annotated[UploadFile, File()],
    title: Annotated[str | None, Form(max_length=255)] = None,
    customer_id: Annotated[uuid.UUID | None, Form()] = None,
    project_id: Annotated[uuid.UUID | None, Form()] = None,
) -> DocumentOut:
    await rate_limit.enforce("upload", str(ctx.user.id), limit=100, window=3600)
    return await documents.upload_document(
        ctx,
        file.file,
        file.filename or "",
        title=title,
        customer_id=customer_id,
        project_id=project_id,
    )


@router.get("/documents/{document_id}", tags=["Documents"])
async def get_document(document_id: uuid.UUID, ctx: Ctx) -> DocumentOut:
    return documents.to_output(ctx, await documents.get_document(ctx, document_id))


@router.get("/documents/{document_id}/download", tags=["Documents"])
async def download_document(document_id: uuid.UUID, ctx: Ctx) -> StreamingResponse:
    document = await documents.get_document(ctx, document_id)
    storage = get_storage()
    if not await storage.exists(document.storage_key):
        raise NotFound("The stored file is missing. Please upload it again.")
    return StreamingResponse(
        storage.read(document.storage_key),
        media_type=documents.MEDIA_TYPES[document.file_type],
        headers={
            # Always a download, never rendered on our own origin.
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(document.filename)}",
            "Content-Length": str(document.size_bytes),
            "Cache-Control": "private, no-store",
        },
    )


@router.patch("/documents/{document_id}", tags=["Documents"])
async def update_document(document_id: uuid.UUID, data: DocumentPatch, ctx: Ctx) -> DocumentOut:
    return await documents.update_document(ctx, document_id, data)


@router.delete("/documents/{document_id}", status_code=204, tags=["Documents"])
async def delete_document(document_id: uuid.UUID, ctx: Ctx) -> Response:
    await documents.delete_document(ctx, document_id)
    return Response(status_code=204)


@router.get("/notifications", tags=["Notifications"])
async def list_notifications(
    ctx: Ctx, page: PageNumber = 1, page_size: PageSize = 20, unread: bool = False
) -> Page[NotificationOut]:
    rows, total = await notifications.list_notifications(
        ctx, page=page, page_size=page_size, unread=unread
    )
    items = [NotificationOut.model_validate(row) for row in rows]
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.get("/notifications/unread-count", tags=["Notifications"])
async def unread_count(ctx: Ctx) -> UnreadCount:
    return UnreadCount(unread=await notifications.unread_count(ctx))


@router.post("/notifications/read-all", status_code=204, tags=["Notifications"])
async def mark_all_read(ctx: Ctx) -> Response:
    await notifications.mark_read(ctx)
    return Response(status_code=204)


@router.post("/notifications/{notification_id}/read", status_code=204, tags=["Notifications"])
async def mark_read(notification_id: uuid.UUID, ctx: Ctx) -> Response:
    await notifications.mark_read(ctx, notification_id)
    return Response(status_code=204)


@router.post("/notifications/{notification_id}/unread", status_code=204, tags=["Notifications"])
async def mark_unread(notification_id: uuid.UUID, ctx: Ctx) -> Response:
    await notifications.mark_read(ctx, notification_id, read=False)
    return Response(status_code=204)

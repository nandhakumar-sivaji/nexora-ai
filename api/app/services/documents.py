"""Business documents: validation, storage and metadata."""

import asyncio
import hashlib
import unicodedata
import uuid
import zipfile
from datetime import UTC, datetime
from pathlib import PurePosixPath
from typing import IO

import structlog

from app.core.config import get_settings
from app.core.errors import Forbidden, NotFound, PayloadTooLarge, Unprocessable
from app.core.permissions import Permission
from app.models import Document, DocumentType
from app.repositories import scope
from app.schemas.business import DocumentOut, DocumentPatch
from app.schemas.common import NamedRef, UserRef
from app.services import activity
from app.services.context import OrgContext
from app.services.links import resolve_links
from app.services.storage import get_storage

log = structlog.get_logger(__name__)

MEDIA_TYPES = {
    DocumentType.PDF: "application/pdf",
    DocumentType.DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    DocumentType.TXT: "text/plain; charset=utf-8",
    DocumentType.MD: "text/markdown; charset=utf-8",
}


def clean_filename(name: str) -> str:
    """Keep the name for display only: no folders, control characters or extreme length."""
    name = PurePosixPath(name.replace("\\", "/")).name
    name = "".join(c for c in name if unicodedata.category(c)[0] != "C").strip()
    stem, dot, extension = name.rpartition(".")
    return f"{stem[:200]}{dot}{extension[:10]}" if dot else name[:200]


def _matches_type(source: IO[bytes], file_type: DocumentType) -> bool:
    """Check the content itself. The browser's MIME type is never trusted."""
    source.seek(0)
    if file_type is DocumentType.PDF:
        return b"%PDF-" in source.read(1024)
    if file_type is DocumentType.DOCX:
        try:
            with zipfile.ZipFile(source) as archive:
                return {"[Content_Types].xml", "word/document.xml"} <= set(archive.namelist())
        except (zipfile.BadZipFile, ValueError, OSError):
            return False
    try:
        return "\x00" not in source.read().decode("utf-8")
    except UnicodeDecodeError:
        return False


def inspect_upload(source: IO[bytes], filename: str) -> tuple[DocumentType, int, str]:
    """Validate an upload and return its type, size and SHA-256."""
    settings = get_settings()
    try:
        file_type = DocumentType(filename.rpartition(".")[2].lower())
    except ValueError as exc:
        raise Unprocessable("Upload a PDF, DOCX, TXT or MD file.", field="file") from exc
    source.seek(0)
    digest, size = hashlib.sha256(), 0
    while chunk := source.read(1024 * 1024):
        size += len(chunk)
        if size > settings.max_upload_bytes:
            raise PayloadTooLarge(f"Files can be up to {settings.max_upload_mb} MB.", field="file")
        digest.update(chunk)
    if size == 0:
        raise Unprocessable("This file is empty.", field="file")
    if not _matches_type(source, file_type):
        raise Unprocessable(
            f"This file is not a valid {file_type.value.upper()} document.", field="file"
        )
    source.seek(0)
    return file_type, size, digest.hexdigest()


def _can_edit(ctx: OrgContext, document: Document) -> bool:
    return ctx.can(Permission.DOCUMENTS_MANAGE) or (
        ctx.can(Permission.DOCUMENTS_UPLOAD) and document.uploaded_by == ctx.user.id
    )


def to_output(ctx: OrgContext, row: Document) -> DocumentOut:
    return DocumentOut(
        id=row.id,
        title=row.title,
        filename=row.filename,
        file_type=row.file_type,
        size_bytes=row.size_bytes,
        customer=NamedRef.model_validate(row.customer) if row.customer else None,
        project=NamedRef.model_validate(row.project) if row.project else None,
        uploader=UserRef.model_validate(row.uploader) if row.uploader else None,
        can_edit=_can_edit(ctx, row),
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


async def list_documents(
    ctx: OrgContext,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    file_type: DocumentType | None = None,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
) -> tuple[list[DocumentOut], int]:
    query = scope.documents(ctx)
    if search:
        query = query.where(scope.matches(search, Document.title, Document.filename))
    if file_type:
        query = query.where(Document.file_type == file_type)
    if customer_id:
        query = query.where(Document.customer_id == customer_id)
    if project_id:
        query = query.where(Document.project_id == project_id)
    query = query.order_by(Document.created_at.desc(), Document.id)
    rows, total = await scope.paginate(ctx.db, query, page=page, page_size=page_size)
    return [to_output(ctx, row) for row in rows], total


async def get_document(ctx: OrgContext, document_id: uuid.UUID) -> Document:
    document = await ctx.db.scalar(
        scope.documents(ctx)
        .where(Document.id == document_id)
        .execution_options(populate_existing=True)
    )
    if document is None:
        raise NotFound("Document not found.")
    return document


async def upload_document(
    ctx: OrgContext,
    source: IO[bytes],
    filename: str,
    *,
    title: str | None,
    customer_id: uuid.UUID | None,
    project_id: uuid.UUID | None,
) -> DocumentOut:
    ctx.require(Permission.DOCUMENTS_UPLOAD)
    filename = clean_filename(filename)
    file_type, size, digest = await asyncio.to_thread(inspect_upload, source, filename)
    customer_id = await resolve_links(ctx, customer_id, project_id)
    document_id = uuid.uuid4()
    document = Document(
        id=document_id,
        organization_id=ctx.org_id,
        title=(title or "").strip()[:255] or filename.rpartition(".")[0] or filename,
        filename=filename,
        file_type=file_type,
        size_bytes=size,
        sha256=digest,
        storage_key=f"{ctx.org_id}/{document_id}",
        customer_id=customer_id,
        project_id=project_id,
        uploaded_by=ctx.user.id,
    )
    storage = get_storage()
    await storage.save(document.storage_key, source)
    try:
        ctx.db.add(document)
        activity.record(ctx, "uploaded", document)
        await ctx.db.commit()
    except Exception:
        await storage.delete(document.storage_key)
        raise
    return to_output(ctx, await get_document(ctx, document_id))


async def update_document(
    ctx: OrgContext, document_id: uuid.UUID, data: DocumentPatch
) -> DocumentOut:
    document = await get_document(ctx, document_id)
    if not _can_edit(ctx, document):
        raise Forbidden("You can only change documents you uploaded.")
    sent = data.model_fields_set
    customer_id = data.customer_id if "customer_id" in sent else document.customer_id
    project_id = data.project_id if "project_id" in sent else document.project_id
    if (customer_id, project_id) != (document.customer_id, document.project_id):
        data.customer_id = await resolve_links(ctx, customer_id, project_id)
    changes = activity.apply_changes(document, data)
    if changes:
        activity.record(ctx, "updated", document, changes)
        await ctx.db.commit()
    return to_output(ctx, await get_document(ctx, document_id))


async def delete_document(ctx: OrgContext, document_id: uuid.UUID) -> None:
    """Hide the record and remove the stored file."""
    document = await get_document(ctx, document_id)
    if not _can_edit(ctx, document):
        raise Forbidden("You can only delete documents you uploaded.")
    document.deleted_at = datetime.now(UTC)
    activity.record(ctx, "deleted", document)
    await ctx.db.commit()
    try:
        await get_storage().delete(document.storage_key)
    except OSError:
        log.exception("document_file_delete_failed", document_id=str(document_id))

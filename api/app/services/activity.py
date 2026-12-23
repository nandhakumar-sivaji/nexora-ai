"""Business activity history and the security audit trail."""

import uuid
from datetime import date
from enum import Enum
from typing import Any

from pydantic import BaseModel
from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.base import Base
from app.models import ActivityLog, AuditLog, Commitment, Customer, Document, EntityType, Project
from app.repositories import scope
from app.services.context import OrgContext


def _plain(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, uuid.UUID | date):
        return str(value)
    return value


def apply_changes(record: Base, data: BaseModel) -> dict[str, Any]:
    """Copy the fields the client sent onto the record and return what really changed."""
    changes: dict[str, Any] = {}
    for field in data.model_fields_set:
        old, new = getattr(record, field), getattr(data, field)
        if old != new:
            setattr(record, field, new)
            changes[field] = {"from": _plain(old), "to": _plain(new)}
    return changes


def record(
    ctx: OrgContext,
    action: str,
    entity: Customer | Project | Commitment | Document,
    changes: dict[str, Any] | None = None,
) -> None:
    customer_id: uuid.UUID | None
    project_id: uuid.UUID | None
    if isinstance(entity, Customer):
        kind, label, customer_id, project_id = EntityType.CUSTOMER, entity.name, entity.id, None
    elif isinstance(entity, Project):
        kind, label = EntityType.PROJECT, entity.name
        customer_id, project_id = entity.customer_id, entity.id
    else:
        kind = EntityType.COMMITMENT if isinstance(entity, Commitment) else EntityType.DOCUMENT
        label, customer_id, project_id = entity.title, entity.customer_id, entity.project_id
    ctx.db.add(
        ActivityLog(
            organization_id=ctx.org_id,
            actor_id=ctx.user.id,
            action=action,
            entity_type=kind,
            entity_id=entity.id,
            entity_label=label,
            customer_id=customer_id,
            project_id=project_id,
            changes=changes or {},
        )
    )


async def audit(
    db: AsyncSession,
    event: str,
    *,
    org_id: uuid.UUID | None = None,
    actor_id: uuid.UUID | None = None,
    target: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    # A plain INSERT without RETURNING: rows with no organization are not readable
    # by the runtime role, and RETURNING would need read access.
    await db.execute(
        insert(AuditLog)
        .values(
            id=uuid.uuid4(),
            organization_id=org_id,
            actor_id=actor_id,
            event=event,
            target=target,
            details=details or {},
        )
        .inline()
    )


async def list_activity(
    ctx: OrgContext,
    *,
    page: int,
    page_size: int,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
    entity_id: uuid.UUID | None = None,
) -> tuple[list[ActivityLog], int]:
    query = scope.activity(ctx)
    if customer_id:
        query = query.where(ActivityLog.customer_id == customer_id)
    if project_id:
        query = query.where(ActivityLog.project_id == project_id)
    if entity_id:
        query = query.where(ActivityLog.entity_id == entity_id)
    query = query.order_by(ActivityLog.created_at.desc(), ActivityLog.id)
    return await scope.paginate(ctx.db, query, page=page, page_size=page_size)

"""The commitment engine: agreed actions with an owner and a deadline."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, case

from app.core.errors import Forbidden, NotFound
from app.core.permissions import Permission
from app.models import OPEN_COMMITMENTS, Commitment, CommitmentStatus, Priority
from app.repositories import scope
from app.schemas.business import CommitmentIn, CommitmentOut, CommitmentPatch
from app.schemas.common import NamedRef, UserRef
from app.services import activity, notifications
from app.services.context import OrgContext
from app.services.links import resolve_links
from app.services.organizations import ensure_member

_PRIORITY_ORDER = case(
    {Priority.URGENT: 0, Priority.HIGH: 1, Priority.MEDIUM: 2, Priority.LOW: 3},
    value=Commitment.priority,
)
SORTS = {
    "due": (Commitment.due_date.asc().nulls_last(), _PRIORITY_ORDER, Commitment.id),
    "priority": (_PRIORITY_ORDER, Commitment.due_date.asc().nulls_last(), Commitment.id),
    "newest": (Commitment.created_at.desc(), Commitment.id),
}


def is_open() -> ColumnElement[bool]:
    return Commitment.status.in_(OPEN_COMMITMENTS)


def is_overdue(ctx: OrgContext) -> ColumnElement[bool]:
    return is_open() & (Commitment.due_date < ctx.today)


def is_upcoming(ctx: OrgContext, days: int = 14) -> ColumnElement[bool]:
    return is_open() & Commitment.due_date.between(ctx.today, ctx.today + timedelta(days=days))


def _can_edit(ctx: OrgContext, commitment: Commitment) -> bool:
    return ctx.can(Permission.COMMITMENTS_MANAGE) or (
        ctx.can(Permission.COMMITMENTS_CREATE)
        and ctx.user.id in (commitment.assigned_user_id, commitment.created_by)
    )


def _can_delete(ctx: OrgContext, commitment: Commitment) -> bool:
    return ctx.can(Permission.COMMITMENTS_MANAGE) or (
        ctx.can(Permission.COMMITMENTS_CREATE) and commitment.created_by == ctx.user.id
    )


def to_output(ctx: OrgContext, row: Commitment) -> CommitmentOut:
    return CommitmentOut(
        id=row.id,
        title=row.title,
        description=row.description,
        status=row.status,
        priority=row.priority,
        due_date=row.due_date,
        is_overdue=bool(
            row.due_date and row.due_date < ctx.today and row.status in OPEN_COMMITMENTS
        ),
        completed_at=row.completed_at,
        customer=NamedRef.model_validate(row.customer) if row.customer else None,
        project=NamedRef.model_validate(row.project) if row.project else None,
        assignee=UserRef.model_validate(row.assignee) if row.assignee else None,
        can_edit=_can_edit(ctx, row),
        can_delete=_can_delete(ctx, row),
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


async def list_commitments(
    ctx: OrgContext,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    status: CommitmentStatus | None = None,
    priority: Priority | None = None,
    due: str | None = None,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
    assigned_user_id: uuid.UUID | None = None,
    sort: str = "due",
) -> tuple[list[CommitmentOut], int]:
    query = scope.commitments(ctx)
    if search:
        query = query.where(scope.matches(search, Commitment.title, Commitment.description))
    if status:
        query = query.where(Commitment.status == status)
    if priority:
        query = query.where(Commitment.priority == priority)
    if due == "open":
        query = query.where(is_open())
    elif due == "overdue":
        query = query.where(is_overdue(ctx))
    elif due == "upcoming":
        query = query.where(is_upcoming(ctx))
    if customer_id:
        query = query.where(Commitment.customer_id == customer_id)
    if project_id:
        query = query.where(Commitment.project_id == project_id)
    if assigned_user_id:
        query = query.where(Commitment.assigned_user_id == assigned_user_id)
    rows, total = await scope.paginate(
        ctx.db, query.order_by(*SORTS[sort]), page=page, page_size=page_size
    )
    return [to_output(ctx, row) for row in rows], total


async def _get(ctx: OrgContext, commitment_id: uuid.UUID) -> Commitment:
    commitment = await ctx.db.scalar(
        scope.commitments(ctx)
        .where(Commitment.id == commitment_id)
        .execution_options(populate_existing=True)
    )
    if commitment is None:
        raise NotFound("Commitment not found.")
    return commitment


async def get_commitment(ctx: OrgContext, commitment_id: uuid.UUID) -> CommitmentOut:
    return to_output(ctx, await _get(ctx, commitment_id))


def _sync_completed_at(commitment: Commitment) -> None:
    done = commitment.status is CommitmentStatus.COMPLETED
    if done and commitment.completed_at is None:
        commitment.completed_at = datetime.now(UTC)
    elif not done:
        commitment.completed_at = None


async def create_commitment(ctx: OrgContext, data: CommitmentIn) -> CommitmentOut:
    ctx.require(Permission.COMMITMENTS_CREATE)
    await ensure_member(ctx, data.assigned_user_id, "assigned_user_id")
    data.customer_id = await resolve_links(ctx, data.customer_id, data.project_id)
    commitment = Commitment(
        id=uuid.uuid4(),
        organization_id=ctx.org_id,
        created_by=ctx.user.id,
        **data.model_dump(),
    )
    _sync_completed_at(commitment)
    ctx.db.add(commitment)
    activity.record(ctx, "created", commitment)
    notifications.notify_assignment(ctx, commitment, None)
    await ctx.db.commit()
    return await get_commitment(ctx, commitment.id)


async def update_commitment(
    ctx: OrgContext, commitment_id: uuid.UUID, data: CommitmentPatch
) -> CommitmentOut:
    commitment = await _get(ctx, commitment_id)
    if not _can_edit(ctx, commitment):
        raise Forbidden("You can only change commitments you created or are assigned to.")
    sent = data.model_fields_set
    if "assigned_user_id" in sent:
        await ensure_member(ctx, data.assigned_user_id, "assigned_user_id")
    customer_id = data.customer_id if "customer_id" in sent else commitment.customer_id
    project_id = data.project_id if "project_id" in sent else commitment.project_id
    if (customer_id, project_id) != (commitment.customer_id, commitment.project_id):
        data.customer_id = await resolve_links(ctx, customer_id, project_id)
    previous = commitment.assigned_user_id
    changes = activity.apply_changes(commitment, data)
    if not changes:
        return to_output(ctx, commitment)
    _sync_completed_at(commitment)
    completed = changes.get("status", {}).get("to") == CommitmentStatus.COMPLETED
    activity.record(ctx, "completed" if completed else "updated", commitment, changes)
    notifications.notify_assignment(ctx, commitment, previous)
    # Reassigning can take the commitment out of a member's own view.
    still_visible = _can_edit(ctx, commitment) or not ctx.sees_only_assigned
    await ctx.db.commit()
    if not still_visible and commitment.project_id is None:
        return to_output(ctx, commitment)
    return await get_commitment(ctx, commitment_id)


async def delete_commitment(ctx: OrgContext, commitment_id: uuid.UUID) -> None:
    commitment = await _get(ctx, commitment_id)
    if not _can_delete(ctx, commitment):
        raise Forbidden("You can only delete commitments you created.")
    commitment.deleted_at = datetime.now(UTC)
    activity.record(ctx, "deleted", commitment)
    await ctx.db.commit()

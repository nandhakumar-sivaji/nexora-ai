"""In-app notifications and the periodic deadline scan."""

import uuid
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app.database.session import SessionFactory, set_tenant
from app.models import (
    OPEN_COMMITMENTS,
    Commitment,
    Customer,
    EntityType,
    Notification,
    NotificationKind,
    Organization,
    Project,
)
from app.repositories.scope import paginate
from app.services.context import OrgContext

DUE_SOON_DAYS = 2


def _add(
    ctx: OrgContext, user_id: uuid.UUID, title: str, kind: EntityType, entity_id: uuid.UUID
) -> None:
    ctx.db.add(
        Notification(
            organization_id=ctx.org_id,
            user_id=user_id,
            kind=NotificationKind.ASSIGNMENT,
            title=title,
            entity_type=kind,
            entity_id=entity_id,
        )
    )


def notify_assignment(
    ctx: OrgContext, entity: Customer | Commitment, previous: uuid.UUID | None
) -> None:
    """Tell the new assignee, unless they assigned it to themselves."""
    assignee = entity.assigned_user_id
    if assignee is None or assignee in (previous, ctx.user.id):
        return
    if isinstance(entity, Customer):
        kind, label = EntityType.CUSTOMER, entity.name
    else:
        kind, label = EntityType.COMMITMENT, entity.title
    _add(ctx, assignee, f"{ctx.user.full_name} assigned you “{label}”", kind, entity.id)


def notify_project_team(ctx: OrgContext, project: Project, added: Iterable[uuid.UUID]) -> None:
    for user_id in added:
        if user_id != ctx.user.id:
            title = f"{ctx.user.full_name} added you to “{project.name}”"
            _add(ctx, user_id, title, EntityType.PROJECT, project.id)


async def list_notifications(
    ctx: OrgContext, *, page: int, page_size: int, unread: bool = False
) -> tuple[list[Notification], int]:
    query = select(Notification).where(
        Notification.organization_id == ctx.org_id, Notification.user_id == ctx.user.id
    )
    if unread:
        query = query.where(Notification.read_at.is_(None))
    query = query.order_by(Notification.created_at.desc(), Notification.id)
    return await paginate(ctx.db, query, page=page, page_size=page_size)


async def unread_count(ctx: OrgContext) -> int:
    return (
        await ctx.db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(
                Notification.organization_id == ctx.org_id,
                Notification.user_id == ctx.user.id,
                Notification.read_at.is_(None),
            )
        )
        or 0
    )


async def mark_read(
    ctx: OrgContext, notification_id: uuid.UUID | None = None, *, read: bool = True
) -> None:
    """Mark one of the user's notifications, or all of them when no id is given."""
    query = update(Notification).where(
        Notification.organization_id == ctx.org_id, Notification.user_id == ctx.user.id
    )
    if notification_id:
        query = query.where(Notification.id == notification_id)
    if read:
        query = query.where(Notification.read_at.is_(None))
    await ctx.db.execute(query.values(read_at=datetime.now(UTC) if read else None))
    await ctx.db.commit()


def _deadline_row(commitment: Commitment, today: date) -> dict[str, object]:
    assert commitment.due_date is not None  # noqa: S101  (guaranteed by the query)
    if commitment.due_date < today:
        kind, title = NotificationKind.OVERDUE, f"“{commitment.title}” is overdue"
    else:
        days = (commitment.due_date - today).days
        when = {0: "today", 1: "tomorrow"}.get(days, f"in {days} days")
        kind, title = NotificationKind.DUE_SOON, f"“{commitment.title}” is due {when}"
    return {
        "id": uuid.uuid4(),
        "organization_id": commitment.organization_id,
        "user_id": commitment.assigned_user_id,
        "kind": kind,
        "title": title,
        "entity_type": EntityType.COMMITMENT,
        "entity_id": commitment.id,
        "dedupe_key": f"{kind}:{commitment.id}:{commitment.due_date}",
    }


async def scan_deadlines() -> int:
    """Notify assignees about commitments that are due soon or overdue.

    Each notification has a unique key per commitment, state and date, so running this
    again, or in several processes at once, never creates duplicates.
    """
    created = 0
    async with SessionFactory() as db:
        organizations = list(await db.scalars(select(Organization)))
    for organization in organizations:
        today = datetime.now(ZoneInfo(organization.timezone)).date()
        async with SessionFactory() as db:
            await set_tenant(db, org_id=organization.id)
            rows = await db.scalars(
                select(Commitment).where(
                    Commitment.organization_id == organization.id,
                    Commitment.deleted_at.is_(None),
                    Commitment.assigned_user_id.is_not(None),
                    Commitment.status.in_(OPEN_COMMITMENTS),
                    Commitment.due_date <= today + timedelta(days=DUE_SOON_DAYS),
                )
            )
            values = [_deadline_row(row, today) for row in rows]
            if values:
                inserted = await db.scalars(
                    insert(Notification)
                    .values(values)
                    .on_conflict_do_nothing(index_elements=["user_id", "dedupe_key"])
                    .returning(Notification.id)
                )
                created += len(inserted.all())
                await db.commit()
    return created

"""Queries limited to one organization and to what the current role may see.

Services must start from these functions instead of a bare select(). Row-level security
repeats the organization check in the database.

Owners, admins, managers and viewers see the whole organization. Members see customers
assigned to them, projects they belong to, and what is connected to those.
"""

import uuid
from typing import Any

from sqlalchemy import ColumnElement, Select, exists, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.models import ActivityLog, Commitment, Customer, Document, Project, ProjectMember
from app.services.context import OrgContext


def _my_project_ids(ctx: OrgContext) -> Select[uuid.UUID]:
    return select(ProjectMember.project_id).where(
        ProjectMember.organization_id == ctx.org_id, ProjectMember.user_id == ctx.user.id
    )


def _my_customer_ids(ctx: OrgContext) -> Select[uuid.UUID]:
    return select(Customer.id).where(
        Customer.organization_id == ctx.org_id,
        or_(
            Customer.assigned_user_id == ctx.user.id,
            exists().where(
                Project.customer_id == Customer.id, Project.id.in_(_my_project_ids(ctx))
            ),
        ),
    )


def customers(ctx: OrgContext) -> Select[Customer]:
    query = (
        select(Customer)
        .where(Customer.organization_id == ctx.org_id, Customer.deleted_at.is_(None))
        .options(joinedload(Customer.assignee))
    )
    if ctx.sees_only_assigned:
        query = query.where(Customer.id.in_(_my_customer_ids(ctx)))
    return query


def projects(ctx: OrgContext) -> Select[Project]:
    query = (
        select(Project)
        .where(Project.organization_id == ctx.org_id)
        .options(
            joinedload(Project.customer),
            selectinload(Project.members).joinedload(ProjectMember.user),
        )
    )
    if ctx.sees_only_assigned:
        query = query.where(Project.id.in_(_my_project_ids(ctx)))
    return query


def commitments(ctx: OrgContext) -> Select[Commitment]:
    query = (
        select(Commitment)
        .where(Commitment.organization_id == ctx.org_id, Commitment.deleted_at.is_(None))
        .options(
            joinedload(Commitment.customer),
            joinedload(Commitment.project),
            joinedload(Commitment.assignee),
        )
    )
    if ctx.sees_only_assigned:
        query = query.where(
            or_(
                Commitment.assigned_user_id == ctx.user.id,
                Commitment.created_by == ctx.user.id,
                Commitment.project_id.in_(_my_project_ids(ctx)),
            )
        )
    return query


def documents(ctx: OrgContext) -> Select[Document]:
    query = (
        select(Document)
        .where(Document.organization_id == ctx.org_id, Document.deleted_at.is_(None))
        .options(
            joinedload(Document.customer),
            joinedload(Document.project),
            joinedload(Document.uploader),
        )
    )
    if ctx.sees_only_assigned:
        query = query.where(
            or_(
                Document.uploaded_by == ctx.user.id,
                Document.project_id.in_(_my_project_ids(ctx)),
                Document.customer_id.in_(_my_customer_ids(ctx)),
            )
        )
    return query


def activity(ctx: OrgContext) -> Select[ActivityLog]:
    query = (
        select(ActivityLog)
        .where(ActivityLog.organization_id == ctx.org_id)
        .options(joinedload(ActivityLog.actor))
    )
    if ctx.sees_only_assigned:
        query = query.where(
            or_(
                ActivityLog.actor_id == ctx.user.id,
                ActivityLog.project_id.in_(_my_project_ids(ctx)),
                ActivityLog.customer_id.in_(_my_customer_ids(ctx)),
            )
        )
    return query


def matches(term: str, *columns: Any) -> ColumnElement[bool]:
    """Case-insensitive "contains" on any column, with LIKE wildcards escaped."""
    return or_(*(column.icontains(term, autoescape=True) for column in columns))


async def paginate[T](
    db: AsyncSession, query: Select[T], *, page: int, page_size: int
) -> tuple[list[T], int]:
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    rows = await db.scalars(query.limit(page_size).offset((page - 1) * page_size))
    return list(rows), total or 0

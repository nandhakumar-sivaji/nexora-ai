"""Dashboard figures and global search. Both respect what the current role may see."""

from typing import Any

from sqlalchemy import Select, func, select

from app.models import (
    ACTIVE_PROJECTS,
    Commitment,
    Customer,
    Document,
    EntityType,
    Priority,
    Project,
    ProjectStatus,
)
from app.repositories import scope
from app.schemas.business import CountBy, DashboardMetrics, DashboardOut, SearchHit
from app.schemas.common import ActivityOut
from app.services import commitments, projects
from app.services.activity import list_activity
from app.services.context import OrgContext


async def _count(ctx: OrgContext, query: Select[Any]) -> int:
    return await ctx.db.scalar(select(func.count()).select_from(query.subquery())) or 0


async def _count_by(ctx: OrgContext, query: Select[Any], column: Any) -> dict[Any, int]:
    rows = await ctx.db.execute(
        query.options().with_only_columns(column, func.count()).order_by(None).group_by(column)
    )
    return {row[0]: row[1] for row in rows}


async def get_dashboard(ctx: OrgContext) -> DashboardOut:
    live_projects = scope.projects(ctx).where(Project.archived_at.is_(None))
    all_commitments = scope.commitments(ctx)
    by_status = await _count_by(ctx, live_projects, Project.status)
    by_priority = await _count_by(
        ctx, all_commitments.where(commitments.is_open()), Commitment.priority
    )
    due_order = commitments.SORTS["due"]
    overdue_query = all_commitments.where(commitments.is_overdue(ctx))
    overdue = await ctx.db.scalars(overdue_query.order_by(*due_order).limit(5))
    upcoming = await ctx.db.scalars(
        all_commitments.where(commitments.is_upcoming(ctx)).order_by(*due_order).limit(5)
    )
    active = await ctx.db.scalars(
        live_projects.where(Project.status.in_(ACTIVE_PROJECTS))
        .order_by(*projects.SORTS["deadline"])
        .limit(5)
    )
    recent, _ = await list_activity(ctx, page=1, page_size=8)
    return DashboardOut(
        metrics=DashboardMetrics(
            customers=await _count(ctx, scope.customers(ctx).where(Customer.archived_at.is_(None))),
            active_projects=sum(by_status.get(status, 0) for status in ACTIVE_PROJECTS),
            completed_projects=by_status.get(ProjectStatus.COMPLETED, 0),
            pending_commitments=sum(by_priority.values()),
            overdue_commitments=await _count(ctx, overdue_query),
            documents=await _count(ctx, scope.documents(ctx)),
        ),
        projects_by_status=[
            CountBy(key=status, count=by_status.get(status, 0)) for status in ProjectStatus
        ],
        commitments_by_priority=[
            CountBy(key=priority, count=by_priority.get(priority, 0)) for priority in Priority
        ],
        overdue=[commitments.to_output(ctx, row) for row in overdue],
        upcoming=[commitments.to_output(ctx, row) for row in upcoming],
        active_projects=await projects.to_output(ctx, list(active)),
        recent_activity=[ActivityOut.model_validate(row) for row in recent],
    )


async def search(ctx: OrgContext, term: str, limit: int = 5) -> list[SearchHit]:
    hits: list[SearchHit] = []
    for customer in await ctx.db.scalars(
        scope.customers(ctx)
        .where(scope.matches(term, Customer.name, Customer.company_name, Customer.email))
        .order_by(Customer.name)
        .limit(limit)
    ):
        subtitle = customer.company_name or customer.email
        hits.append(
            SearchHit(
                type=EntityType.CUSTOMER, id=customer.id, title=customer.name, subtitle=subtitle
            )
        )
    for project in await ctx.db.scalars(
        scope.projects(ctx)
        .where(scope.matches(term, Project.name))
        .order_by(Project.name)
        .limit(limit)
    ):
        subtitle = project.customer.name if project.customer else None
        hits.append(
            SearchHit(type=EntityType.PROJECT, id=project.id, title=project.name, subtitle=subtitle)
        )
    for commitment in await ctx.db.scalars(
        scope.commitments(ctx)
        .where(scope.matches(term, Commitment.title))
        .order_by(Commitment.created_at.desc())
        .limit(limit)
    ):
        subtitle = commitment.customer.name if commitment.customer else None
        hits.append(
            SearchHit(
                type=EntityType.COMMITMENT,
                id=commitment.id,
                title=commitment.title,
                subtitle=subtitle,
            )
        )
    for document in await ctx.db.scalars(
        scope.documents(ctx)
        .where(scope.matches(term, Document.title, Document.filename))
        .order_by(Document.created_at.desc())
        .limit(limit)
    ):
        hits.append(
            SearchHit(
                type=EntityType.DOCUMENT,
                id=document.id,
                title=document.title,
                subtitle=document.filename,
            )
        )
    return hits

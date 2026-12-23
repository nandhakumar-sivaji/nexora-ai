"""Projects and their teams."""

import uuid
from collections.abc import Sequence
from datetime import UTC, datetime

from sqlalchemy import ColumnElement, delete, func, select

from app.core.errors import NotFound, Unprocessable
from app.core.permissions import Permission
from app.models import (
    ACTIVE_PROJECTS,
    Commitment,
    CommitmentStatus,
    OrganizationMember,
    Project,
    ProjectMember,
    ProjectStatus,
)
from app.repositories import scope
from app.schemas.business import ProjectIn, ProjectOut, ProjectPatch
from app.schemas.common import NamedRef, UserRef
from app.services import activity, customers, notifications
from app.services.context import OrgContext

SORTS = {
    "newest": (Project.created_at.desc(), Project.id),
    "name": (Project.name, Project.id),
    "deadline": (Project.deadline.asc().nulls_last(), Project.id),
}


def is_overdue(ctx: OrgContext) -> ColumnElement[bool]:
    return Project.status.in_(ACTIVE_PROJECTS) & (Project.deadline < ctx.today)


async def to_output(ctx: OrgContext, rows: Sequence[Project]) -> list[ProjectOut]:
    counts: dict[uuid.UUID, tuple[int, int]] = {}
    if rows:
        result = await ctx.db.execute(
            select(
                Commitment.project_id,
                func.count(),
                func.count().filter(Commitment.status == CommitmentStatus.COMPLETED),
            )
            .where(
                Commitment.organization_id == ctx.org_id,
                Commitment.project_id.in_([row.id for row in rows]),
                Commitment.deleted_at.is_(None),
                Commitment.status != CommitmentStatus.CANCELLED,
            )
            .group_by(Commitment.project_id)
        )
        counts = {project_id: (total, done) for project_id, total, done in result if project_id}
    return [
        ProjectOut(
            id=row.id,
            name=row.name,
            description=row.description,
            status=row.status,
            customer=NamedRef.model_validate(row.customer) if row.customer else None,
            members=sorted(
                (UserRef.model_validate(member.user) for member in row.members),
                key=lambda user: user.full_name.lower(),
            ),
            start_date=row.start_date,
            deadline=row.deadline,
            completed_at=row.completed_at,
            archived_at=row.archived_at,
            is_overdue=bool(
                row.deadline and row.deadline < ctx.today and row.status in ACTIVE_PROJECTS
            ),
            commitments_total=counts.get(row.id, (0, 0))[0],
            commitments_completed=counts.get(row.id, (0, 0))[1],
            created_at=row.created_at,
            updated_at=row.updated_at,
        )
        for row in rows
    ]


async def list_projects(
    ctx: OrgContext,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    status: ProjectStatus | None = None,
    customer_id: uuid.UUID | None = None,
    overdue: bool = False,
    archived: bool = False,
    sort: str = "newest",
) -> tuple[list[ProjectOut], int]:
    query = scope.projects(ctx).where(
        Project.archived_at.is_not(None) if archived else Project.archived_at.is_(None)
    )
    if search:
        query = query.where(scope.matches(search, Project.name, Project.description))
    if status:
        query = query.where(Project.status == status)
    if customer_id:
        query = query.where(Project.customer_id == customer_id)
    if overdue:
        query = query.where(is_overdue(ctx))
    rows, total = await scope.paginate(
        ctx.db, query.order_by(*SORTS[sort]), page=page, page_size=page_size
    )
    return await to_output(ctx, rows), total


async def get_project(ctx: OrgContext, project_id: uuid.UUID) -> Project:
    project = await ctx.db.scalar(
        scope.projects(ctx)
        .where(Project.id == project_id)
        .execution_options(populate_existing=True)
    )
    if project is None:
        raise NotFound("Project not found.")
    return project


async def get_project_output(ctx: OrgContext, project_id: uuid.UUID) -> ProjectOut:
    return (await to_output(ctx, [await get_project(ctx, project_id)]))[0]


async def _check_customer(ctx: OrgContext, customer_id: uuid.UUID | None) -> None:
    if customer_id:
        try:
            await customers.get_customer(ctx, customer_id)
        except NotFound as exc:
            raise Unprocessable(
                "Choose a customer you have access to.", field="customer_id"
            ) from exc


def _check_dates(project: Project) -> None:
    if project.start_date and project.deadline and project.deadline < project.start_date:
        raise Unprocessable("The deadline must be after the start date.", field="deadline")


async def _replace_members(
    ctx: OrgContext, project: Project, member_ids: list[uuid.UUID]
) -> set[uuid.UUID]:
    """Set the team and return the people who were added."""
    wanted = set(member_ids)
    valid = set(
        await ctx.db.scalars(
            select(OrganizationMember.user_id).where(
                OrganizationMember.organization_id == ctx.org_id,
                OrganizationMember.user_id.in_(wanted),
            )
        )
    )
    if wanted - valid:
        raise Unprocessable(
            "Every team member must belong to this organization.", field="member_ids"
        )
    current = set(
        await ctx.db.scalars(
            select(ProjectMember.user_id).where(ProjectMember.project_id == project.id)
        )
    )
    await ctx.db.execute(
        delete(ProjectMember).where(
            ProjectMember.project_id == project.id, ProjectMember.user_id.in_(current - wanted)
        )
    )
    added = wanted - current
    ctx.db.add_all(
        ProjectMember(project_id=project.id, user_id=user_id, organization_id=ctx.org_id)
        for user_id in added
    )
    return added


def _sync_completed_at(project: Project) -> None:
    done = project.status is ProjectStatus.COMPLETED
    if done and project.completed_at is None:
        project.completed_at = datetime.now(UTC)
    elif not done:
        project.completed_at = None


async def create_project(ctx: OrgContext, data: ProjectIn) -> ProjectOut:
    ctx.require(Permission.PROJECTS_WRITE)
    await _check_customer(ctx, data.customer_id)
    project = Project(
        id=uuid.uuid4(),
        organization_id=ctx.org_id,
        created_by=ctx.user.id,
        **data.model_dump(exclude={"member_ids"}),
    )
    _check_dates(project)
    _sync_completed_at(project)
    ctx.db.add(project)
    await ctx.db.flush()
    added = await _replace_members(ctx, project, data.member_ids)
    activity.record(ctx, "created", project)
    notifications.notify_project_team(ctx, project, added)
    await ctx.db.commit()
    return await get_project_output(ctx, project.id)


async def update_project(ctx: OrgContext, project_id: uuid.UUID, data: ProjectPatch) -> ProjectOut:
    ctx.require(Permission.PROJECTS_WRITE)
    project = await get_project(ctx, project_id)
    if "customer_id" in data.model_fields_set:
        await _check_customer(ctx, data.customer_id)
    before = {str(member.user_id) for member in project.members}
    member_ids = data.member_ids if "member_ids" in data.model_fields_set else None
    data.model_fields_set.discard("member_ids")
    changes = activity.apply_changes(project, data)
    _check_dates(project)
    _sync_completed_at(project)
    added: set[uuid.UUID] = set()
    if member_ids is not None:
        added = await _replace_members(ctx, project, member_ids)
        after = {str(user_id) for user_id in member_ids}
        if before != after:
            changes["members"] = {"from": sorted(before), "to": sorted(after)}
    if changes:
        activity.record(ctx, "updated", project, changes)
        notifications.notify_project_team(ctx, project, added)
        await ctx.db.commit()
    return await get_project_output(ctx, project_id)


async def set_archived(ctx: OrgContext, project_id: uuid.UUID, archived: bool) -> ProjectOut:
    ctx.require(Permission.PROJECTS_WRITE)
    project = await get_project(ctx, project_id)
    if (project.archived_at is not None) != archived:
        project.archived_at = datetime.now(UTC) if archived else None
        activity.record(ctx, "archived" if archived else "restored", project)
        await ctx.db.commit()
    return await get_project_output(ctx, project_id)

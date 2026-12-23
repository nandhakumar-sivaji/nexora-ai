"""Customers, projects and commitments."""

import uuid
from typing import Literal

from fastapi import APIRouter, Response

from app.api.deps import Ctx, PageNumber, PageSize, SearchTerm
from app.models import CommitmentStatus, CustomerStatus, Priority, ProjectStatus
from app.schemas.business import (
    CommitmentIn,
    CommitmentOut,
    CommitmentPatch,
    CustomerIn,
    CustomerOut,
    CustomerPatch,
    ProjectIn,
    ProjectOut,
    ProjectPatch,
)
from app.schemas.common import Page
from app.services import commitments, customers, projects

router = APIRouter()


@router.get("/customers", tags=["Customers"])
async def list_customers(
    ctx: Ctx,
    page: PageNumber = 1,
    page_size: PageSize = 20,
    search: SearchTerm = None,
    status: CustomerStatus | None = None,
    assigned_user_id: uuid.UUID | None = None,
    archived: bool = False,
    sort: Literal["newest", "name", "updated"] = "newest",
) -> Page[CustomerOut]:
    rows, total = await customers.list_customers(
        ctx,
        page=page,
        page_size=page_size,
        search=search,
        status=status,
        assigned_user_id=assigned_user_id,
        archived=archived,
        sort=sort,
    )
    items = [CustomerOut.model_validate(row) for row in rows]
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.post("/customers", status_code=201, tags=["Customers"])
async def create_customer(data: CustomerIn, ctx: Ctx) -> CustomerOut:
    return CustomerOut.model_validate(await customers.create_customer(ctx, data))


@router.get("/customers/{customer_id}", tags=["Customers"])
async def get_customer(customer_id: uuid.UUID, ctx: Ctx) -> CustomerOut:
    return CustomerOut.model_validate(await customers.get_customer(ctx, customer_id))


@router.patch("/customers/{customer_id}", tags=["Customers"])
async def update_customer(customer_id: uuid.UUID, data: CustomerPatch, ctx: Ctx) -> CustomerOut:
    return CustomerOut.model_validate(await customers.update_customer(ctx, customer_id, data))


@router.post("/customers/{customer_id}/archive", tags=["Customers"])
async def archive_customer(customer_id: uuid.UUID, ctx: Ctx) -> CustomerOut:
    return CustomerOut.model_validate(await customers.set_archived(ctx, customer_id, True))


@router.post("/customers/{customer_id}/restore", tags=["Customers"])
async def restore_customer(customer_id: uuid.UUID, ctx: Ctx) -> CustomerOut:
    return CustomerOut.model_validate(await customers.set_archived(ctx, customer_id, False))


@router.delete("/customers/{customer_id}", status_code=204, tags=["Customers"])
async def delete_customer(customer_id: uuid.UUID, ctx: Ctx) -> Response:
    await customers.delete_customer(ctx, customer_id)
    return Response(status_code=204)


@router.get("/projects", tags=["Projects"])
async def list_projects(
    ctx: Ctx,
    page: PageNumber = 1,
    page_size: PageSize = 20,
    search: SearchTerm = None,
    status: ProjectStatus | None = None,
    customer_id: uuid.UUID | None = None,
    overdue: bool = False,
    archived: bool = False,
    sort: Literal["newest", "name", "deadline"] = "newest",
) -> Page[ProjectOut]:
    items, total = await projects.list_projects(
        ctx,
        page=page,
        page_size=page_size,
        search=search,
        status=status,
        customer_id=customer_id,
        overdue=overdue,
        archived=archived,
        sort=sort,
    )
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.post("/projects", status_code=201, tags=["Projects"])
async def create_project(data: ProjectIn, ctx: Ctx) -> ProjectOut:
    return await projects.create_project(ctx, data)


@router.get("/projects/{project_id}", tags=["Projects"])
async def get_project(project_id: uuid.UUID, ctx: Ctx) -> ProjectOut:
    return await projects.get_project_output(ctx, project_id)


@router.patch("/projects/{project_id}", tags=["Projects"])
async def update_project(project_id: uuid.UUID, data: ProjectPatch, ctx: Ctx) -> ProjectOut:
    return await projects.update_project(ctx, project_id, data)


@router.post("/projects/{project_id}/archive", tags=["Projects"])
async def archive_project(project_id: uuid.UUID, ctx: Ctx) -> ProjectOut:
    return await projects.set_archived(ctx, project_id, True)


@router.post("/projects/{project_id}/restore", tags=["Projects"])
async def restore_project(project_id: uuid.UUID, ctx: Ctx) -> ProjectOut:
    return await projects.set_archived(ctx, project_id, False)


@router.get("/commitments", tags=["Commitments"])
async def list_commitments(
    ctx: Ctx,
    page: PageNumber = 1,
    page_size: PageSize = 20,
    search: SearchTerm = None,
    status: CommitmentStatus | None = None,
    priority: Priority | None = None,
    due: Literal["open", "overdue", "upcoming"] | None = None,
    customer_id: uuid.UUID | None = None,
    project_id: uuid.UUID | None = None,
    assigned_user_id: uuid.UUID | None = None,
    sort: Literal["due", "priority", "newest"] = "due",
) -> Page[CommitmentOut]:
    items, total = await commitments.list_commitments(
        ctx,
        page=page,
        page_size=page_size,
        search=search,
        status=status,
        priority=priority,
        due=due,
        customer_id=customer_id,
        project_id=project_id,
        assigned_user_id=assigned_user_id,
        sort=sort,
    )
    return Page(items=items, total=total, page=page, page_size=page_size)


@router.post("/commitments", status_code=201, tags=["Commitments"])
async def create_commitment(data: CommitmentIn, ctx: Ctx) -> CommitmentOut:
    return await commitments.create_commitment(ctx, data)


@router.get("/commitments/{commitment_id}", tags=["Commitments"])
async def get_commitment(commitment_id: uuid.UUID, ctx: Ctx) -> CommitmentOut:
    return await commitments.get_commitment(ctx, commitment_id)


@router.patch("/commitments/{commitment_id}", tags=["Commitments"])
async def update_commitment(
    commitment_id: uuid.UUID, data: CommitmentPatch, ctx: Ctx
) -> CommitmentOut:
    return await commitments.update_commitment(ctx, commitment_id, data)


@router.delete("/commitments/{commitment_id}", status_code=204, tags=["Commitments"])
async def delete_commitment(commitment_id: uuid.UUID, ctx: Ctx) -> Response:
    await commitments.delete_commitment(ctx, commitment_id)
    return Response(status_code=204)

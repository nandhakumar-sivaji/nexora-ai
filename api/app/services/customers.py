"""Customer records."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import exists, or_, select
from sqlalchemy.exc import IntegrityError

from app.core.errors import Conflict, NotFound
from app.core.permissions import Permission
from app.models import Commitment, Customer, CustomerStatus, Document, Project
from app.repositories import scope
from app.schemas.business import CustomerIn, CustomerPatch
from app.services import activity, notifications
from app.services.context import OrgContext
from app.services.organizations import ensure_member

SORTS = {
    "newest": (Customer.created_at.desc(), Customer.id),
    "name": (Customer.name, Customer.id),
    "updated": (Customer.updated_at.desc(), Customer.id),
}


async def list_customers(
    ctx: OrgContext,
    *,
    page: int,
    page_size: int,
    search: str | None = None,
    status: CustomerStatus | None = None,
    assigned_user_id: uuid.UUID | None = None,
    archived: bool = False,
    sort: str = "newest",
) -> tuple[list[Customer], int]:
    query = scope.customers(ctx).where(
        Customer.archived_at.is_not(None) if archived else Customer.archived_at.is_(None)
    )
    if search:
        query = query.where(
            scope.matches(search, Customer.name, Customer.company_name, Customer.email)
        )
    if status:
        query = query.where(Customer.status == status)
    if assigned_user_id:
        query = query.where(Customer.assigned_user_id == assigned_user_id)
    return await scope.paginate(
        ctx.db, query.order_by(*SORTS[sort]), page=page, page_size=page_size
    )


async def get_customer(ctx: OrgContext, customer_id: uuid.UUID) -> Customer:
    customer = await ctx.db.scalar(
        scope.customers(ctx)
        .where(Customer.id == customer_id)
        .execution_options(populate_existing=True)
    )
    if customer is None:
        raise NotFound("Customer not found.")
    return customer


async def _save(ctx: OrgContext, customer: Customer) -> Customer:
    customer_id = customer.id
    try:
        await ctx.db.commit()
    except IntegrityError as exc:
        await ctx.db.rollback()
        if "uq_customers_org_email" in str(exc.orig):
            raise Conflict("Another customer already uses this email.", field="email") from exc
        raise
    return await get_customer(ctx, customer_id)


async def create_customer(ctx: OrgContext, data: CustomerIn) -> Customer:
    ctx.require(Permission.CUSTOMERS_WRITE)
    await ensure_member(ctx, data.assigned_user_id, "assigned_user_id")
    customer = Customer(
        id=uuid.uuid4(),
        organization_id=ctx.org_id,
        created_by=ctx.user.id,
        **data.model_dump(),
    )
    ctx.db.add(customer)
    activity.record(ctx, "created", customer)
    notifications.notify_assignment(ctx, customer, None)
    return await _save(ctx, customer)


async def update_customer(ctx: OrgContext, customer_id: uuid.UUID, data: CustomerPatch) -> Customer:
    ctx.require(Permission.CUSTOMERS_WRITE)
    customer = await get_customer(ctx, customer_id)
    if "assigned_user_id" in data.model_fields_set:
        await ensure_member(ctx, data.assigned_user_id, "assigned_user_id")
    previous = customer.assigned_user_id
    changes = activity.apply_changes(customer, data)
    if not changes:
        return customer
    activity.record(ctx, "updated", customer, changes)
    notifications.notify_assignment(ctx, customer, previous)
    return await _save(ctx, customer)


async def set_archived(ctx: OrgContext, customer_id: uuid.UUID, archived: bool) -> Customer:
    ctx.require(Permission.CUSTOMERS_WRITE)
    customer = await get_customer(ctx, customer_id)
    if (customer.archived_at is not None) != archived:
        customer.archived_at = datetime.now(UTC) if archived else None
        activity.record(ctx, "archived" if archived else "restored", customer)
        await ctx.db.commit()
    return await get_customer(ctx, customer_id)


async def delete_customer(ctx: OrgContext, customer_id: uuid.UUID) -> None:
    """Soft delete, allowed only while nothing else depends on the customer."""
    ctx.require(Permission.CUSTOMERS_DELETE)
    customer = await get_customer(ctx, customer_id)
    in_use = await ctx.db.scalar(
        select(
            or_(
                exists().where(Project.customer_id == customer_id),
                exists().where(
                    Commitment.customer_id == customer_id, Commitment.deleted_at.is_(None)
                ),
                exists().where(Document.customer_id == customer_id, Document.deleted_at.is_(None)),
            )
        )
    )
    if in_use:
        raise Conflict(
            "This customer has projects, commitments or documents. Archive it instead.",
            code="customer_in_use",
        )
    customer.deleted_at = datetime.now(UTC)
    activity.record(ctx, "deleted", customer)
    await ctx.db.commit()

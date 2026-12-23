"""Checks shared by records that can point at a customer and a project."""

import uuid

from app.core.errors import NotFound, Unprocessable
from app.services import customers, projects
from app.services.context import OrgContext


async def resolve_links(
    ctx: OrgContext, customer_id: uuid.UUID | None, project_id: uuid.UUID | None
) -> uuid.UUID | None:
    """Check that both records are visible to the user and agree with each other.

    Returns the customer to store: a project's own customer is used when none was given.
    """
    if customer_id:
        try:
            await customers.get_customer(ctx, customer_id)
        except NotFound as exc:
            raise Unprocessable(
                "Choose a customer you have access to.", field="customer_id"
            ) from exc
    if project_id:
        try:
            project = await projects.get_project(ctx, project_id)
        except NotFound as exc:
            raise Unprocessable("Choose a project you have access to.", field="project_id") from exc
        if customer_id and project.customer_id and project.customer_id != customer_id:
            raise Unprocessable("This project belongs to another customer.", field="project_id")
        return customer_id or project.customer_id
    return customer_id

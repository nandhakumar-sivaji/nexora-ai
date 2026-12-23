"""Organizations, members and invitations."""

import uuid

from fastapi import APIRouter, BackgroundTasks, Response

from app.api.deps import ClientIp, Ctx, CurrentUser, Db
from app.api.v1.auth import web_link
from app.core import rate_limit
from app.schemas.auth import (
    InvitationAccepted,
    InvitationCreated,
    InvitationIn,
    InvitationOut,
    InvitationPreview,
    MemberOut,
    OrganizationIn,
    OrganizationOut,
    OrganizationUpdate,
    RoleIn,
    TokenIn,
)
from app.services import auth, organizations
from app.services.email import send_safely

router = APIRouter(tags=["Organizations"])


@router.post("/organizations", status_code=201)
async def create_organization(data: OrganizationIn, user: CurrentUser, db: Db) -> OrganizationOut:
    await rate_limit.enforce("create-org", str(user.id), limit=10, window=3600)
    organization = await auth.create_organization(db, user, data.name, data.timezone)
    await db.commit()
    return OrganizationOut.model_validate(organization)


@router.get("/organization")
async def get_organization(ctx: Ctx) -> OrganizationOut:
    return OrganizationOut.model_validate(ctx.organization)


@router.put("/organization")
async def update_organization(data: OrganizationUpdate, ctx: Ctx) -> OrganizationOut:
    return OrganizationOut.model_validate(await organizations.update_organization(ctx, data))


@router.get("/members")
async def list_members(ctx: Ctx) -> list[MemberOut]:
    return await organizations.list_members(ctx)


@router.put("/members/{user_id}/role", status_code=204)
async def change_role(user_id: uuid.UUID, data: RoleIn, ctx: Ctx) -> Response:
    await organizations.change_role(ctx, user_id, data.role)
    return Response(status_code=204)


@router.delete("/members/{user_id}", status_code=204)
async def remove_member(user_id: uuid.UUID, ctx: Ctx) -> Response:
    await organizations.remove_member(ctx, user_id)
    return Response(status_code=204)


@router.get("/invitations")
async def list_invitations(ctx: Ctx) -> list[InvitationOut]:
    return [InvitationOut.model_validate(row) for row in await organizations.list_invitations(ctx)]


@router.post("/invitations", status_code=201)
async def invite(data: InvitationIn, ctx: Ctx, tasks: BackgroundTasks) -> InvitationCreated:
    await rate_limit.enforce("invite", str(ctx.org_id), limit=50, window=3600)
    invitation, token = await organizations.invite(ctx, data)
    url = web_link("/invite", token)
    body = (
        f"{ctx.user.full_name} invited you to join {ctx.organization.name} on Nexora AI "
        f"as {data.role}:\n\n{url}\n\nThis invitation expires in 7 days."
    )
    tasks.add_task(send_safely, data.email, f"Join {ctx.organization.name} on Nexora AI", body)
    return InvitationCreated(invitation=InvitationOut.model_validate(invitation), invite_url=url)


@router.delete("/invitations/{invitation_id}", status_code=204)
async def revoke_invitation(invitation_id: uuid.UUID, ctx: Ctx) -> Response:
    await organizations.revoke_invitation(ctx, invitation_id)
    return Response(status_code=204)


@router.post("/invitations/preview")
async def preview_invitation(data: TokenIn, db: Db, ip: ClientIp) -> InvitationPreview:
    await rate_limit.enforce("invite-preview", ip, limit=60, window=900)
    return await organizations.preview_invitation(db, data.token)


@router.post("/invitations/accept")
async def accept_invitation(data: TokenIn, user: CurrentUser, db: Db) -> InvitationAccepted:
    return InvitationAccepted(
        organization_id=await organizations.accept_invitation(db, user, data.token)
    )

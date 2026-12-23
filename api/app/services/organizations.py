"""Organizations, members and invitations."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.errors import AppError, Conflict, Forbidden, NotFound, Unprocessable
from app.core.permissions import ROLE_PERMISSIONS, Permission, Role, can_assign_role
from app.core.security import hash_token, new_token
from app.database.session import set_tenant
from app.models import Invitation, Notification, Organization, OrganizationMember, User
from app.schemas.auth import (
    InvitationIn,
    InvitationPreview,
    MemberOut,
    MembershipOut,
    OrganizationOut,
    OrganizationUpdate,
)
from app.services.activity import apply_changes, audit
from app.services.context import OrgContext

INVITATION_LIFETIME = timedelta(days=7)


async def memberships(db: AsyncSession, user: User) -> list[MembershipOut]:
    rows = await db.scalars(
        select(OrganizationMember)
        .where(OrganizationMember.user_id == user.id)
        .options(joinedload(OrganizationMember.organization))
        .order_by(OrganizationMember.created_at)
    )
    return [
        MembershipOut(
            organization=OrganizationOut.model_validate(row.organization),
            role=row.role,
            permissions=sorted(ROLE_PERMISSIONS[row.role]),
        )
        for row in rows
    ]


async def load_context(db: AsyncSession, user: User, org_id: uuid.UUID) -> OrgContext:
    """The gate for every organization request: the user must be a member."""
    membership = await db.scalar(
        select(OrganizationMember)
        .where(OrganizationMember.organization_id == org_id, OrganizationMember.user_id == user.id)
        .options(joinedload(OrganizationMember.organization))
    )
    if membership is None:
        # The same answer for "does not exist" and "not yours".
        raise NotFound("Organization not found.", code="organization_not_found")
    await set_tenant(db, org_id=org_id)
    return OrgContext(db, user, membership.organization, membership.role)


async def update_organization(ctx: OrgContext, data: OrganizationUpdate) -> Organization:
    ctx.require(Permission.ORG_UPDATE)
    changes = apply_changes(ctx.organization, data)
    if changes:
        await audit(
            ctx.db,
            "organization.updated",
            org_id=ctx.org_id,
            actor_id=ctx.user.id,
            details=changes,
        )
    await ctx.db.commit()
    return ctx.organization


async def ensure_member(ctx: OrgContext, user_id: uuid.UUID | None, field: str) -> None:
    if user_id is None:
        return
    found = await ctx.db.scalar(
        select(OrganizationMember.id).where(
            OrganizationMember.organization_id == ctx.org_id,
            OrganizationMember.user_id == user_id,
        )
    )
    if not found:
        raise Unprocessable("Choose someone who is a member of this organization.", field=field)


async def list_members(ctx: OrgContext) -> list[MemberOut]:
    rows = await ctx.db.scalars(
        select(OrganizationMember)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.organization_id == ctx.org_id)
        .options(joinedload(OrganizationMember.user))
        .order_by(func.lower(User.full_name))
    )
    return [
        MemberOut(
            user_id=row.user_id,
            full_name=row.user.full_name,
            email=row.user.email,
            job_title=row.user.job_title,
            role=row.role,
            joined_at=row.created_at,
        )
        for row in rows
    ]


async def _member_for_change(ctx: OrgContext, user_id: uuid.UUID) -> OrganizationMember:
    # Lock the organization, so two requests cannot each remove "the other" last owner.
    await ctx.db.execute(
        select(Organization.id).where(Organization.id == ctx.org_id).with_for_update()
    )
    member = await ctx.db.scalar(
        select(OrganizationMember)
        .where(
            OrganizationMember.organization_id == ctx.org_id,
            OrganizationMember.user_id == user_id,
        )
        .options(joinedload(OrganizationMember.user))
        .execution_options(populate_existing=True)
    )
    if member is None:
        raise NotFound("Member not found.")
    return member


async def _ensure_other_owner(ctx: OrgContext, user_id: uuid.UUID) -> None:
    others = await ctx.db.scalar(
        select(func.count())
        .select_from(OrganizationMember)
        .where(
            OrganizationMember.organization_id == ctx.org_id,
            OrganizationMember.role == Role.OWNER,
            OrganizationMember.user_id != user_id,
        )
    )
    if not others:
        raise Conflict("An organization needs at least one owner.", code="last_owner")


async def change_role(ctx: OrgContext, user_id: uuid.UUID, role: Role) -> None:
    ctx.require(Permission.MEMBERS_MANAGE)
    member = await _member_for_change(ctx, user_id)
    if not can_assign_role(ctx.role, member.role, role):
        raise Forbidden("Only an owner can do this.")
    if member.role is Role.OWNER and role is not Role.OWNER:
        await _ensure_other_owner(ctx, user_id)
    previous, member.role = member.role, role
    await audit(
        ctx.db,
        "member.role_changed",
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        target=member.user.email,
        details={"from": previous, "to": role},
    )
    await ctx.db.commit()


async def remove_member(ctx: OrgContext, user_id: uuid.UUID) -> None:
    """Remove someone, or leave the organization yourself."""
    leaving = user_id == ctx.user.id
    if not leaving:
        ctx.require(Permission.MEMBERS_MANAGE)
    member = await _member_for_change(ctx, user_id)
    if not leaving and not can_assign_role(ctx.role, member.role, Role.VIEWER):
        raise Forbidden("Only an owner can do this.")
    if member.role is Role.OWNER:
        await _ensure_other_owner(ctx, user_id)
    email = member.user.email
    await ctx.db.execute(
        delete(Notification).where(
            Notification.organization_id == ctx.org_id, Notification.user_id == user_id
        )
    )
    # Foreign keys unassign this person's work and remove them from projects.
    await ctx.db.delete(member)
    await audit(
        ctx.db,
        "member.left" if leaving else "member.removed",
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        target=email,
    )
    await ctx.db.commit()


# Invitations


async def list_invitations(ctx: OrgContext) -> list[Invitation]:
    ctx.require(Permission.MEMBERS_MANAGE)
    rows = await ctx.db.scalars(
        select(Invitation)
        .where(
            Invitation.organization_id == ctx.org_id,
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
        )
        .order_by(Invitation.created_at.desc())
    )
    return list(rows)


async def invite(ctx: OrgContext, data: InvitationIn) -> tuple[Invitation, str]:
    """Create an invitation, replacing an earlier one for the same address."""
    ctx.require(Permission.MEMBERS_MANAGE)
    if not can_assign_role(ctx.role, None, data.role):
        raise Forbidden("Only an owner can invite another owner.")
    already = await ctx.db.scalar(
        select(OrganizationMember.id)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.organization_id == ctx.org_id, User.email == data.email)
    )
    if already:
        raise Conflict("This person is already a member.", field="email")
    now = datetime.now(UTC)
    await ctx.db.execute(
        update(Invitation)
        .where(
            Invitation.organization_id == ctx.org_id,
            Invitation.email == data.email,
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    token = new_token()
    invitation = Invitation(
        organization_id=ctx.org_id,
        email=data.email,
        role=data.role,
        token_hash=hash_token(token),
        invited_by=ctx.user.id,
        expires_at=now + INVITATION_LIFETIME,
    )
    ctx.db.add(invitation)
    await audit(
        ctx.db,
        "invitation.created",
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        target=data.email,
        details={"role": data.role},
    )
    try:
        await ctx.db.commit()
    except IntegrityError as exc:
        await ctx.db.rollback()
        raise Conflict("This person was just invited. Refresh the page.", field="email") from exc
    return invitation, token


async def revoke_invitation(ctx: OrgContext, invitation_id: uuid.UUID) -> None:
    ctx.require(Permission.MEMBERS_MANAGE)
    email = await ctx.db.scalar(
        update(Invitation)
        .where(
            Invitation.id == invitation_id,
            Invitation.organization_id == ctx.org_id,
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(UTC))
        .returning(Invitation.email)
    )
    if email is None:
        raise NotFound("Invitation not found.")
    await audit(ctx.db, "invitation.revoked", org_id=ctx.org_id, actor_id=ctx.user.id, target=email)
    await ctx.db.commit()


async def _open_invitation(db: AsyncSession, token: str, *, lock: bool = False) -> Invitation:
    query = (
        select(Invitation)
        .where(
            Invitation.token_hash == hash_token(token),
            Invitation.accepted_at.is_(None),
            Invitation.revoked_at.is_(None),
            Invitation.expires_at > datetime.now(UTC),
        )
        .options(joinedload(Invitation.organization))
    )
    if lock:
        query = query.with_for_update(of=Invitation)
    invitation = await db.scalar(query)
    if invitation is None:
        raise AppError(
            "This invitation has expired or was withdrawn. Ask for a new one.",
            code="invalid_token",
        )
    return invitation


async def preview_invitation(db: AsyncSession, token: str) -> InvitationPreview:
    invitation = await _open_invitation(db, token)
    return InvitationPreview(
        organization_name=invitation.organization.name,
        email=invitation.email,
        role=invitation.role,
        expires_at=invitation.expires_at,
    )


async def accept_invitation(db: AsyncSession, user: User, token: str) -> uuid.UUID:
    invitation = await _open_invitation(db, token, lock=True)
    if invitation.email != user.email:
        raise Forbidden(
            f"This invitation was sent to {invitation.email}. Log in with that address.",
            code="wrong_account",
        )
    org_id = invitation.organization_id
    await set_tenant(db, org_id=org_id, user_id=user.id)
    invitation.accepted_at = datetime.now(UTC)
    db.add(OrganizationMember(organization_id=org_id, user_id=user.id, role=invitation.role))
    await audit(
        db,
        "invitation.accepted",
        org_id=org_id,
        actor_id=user.id,
        target=user.email,
        details={"role": invitation.role},
    )
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise Conflict("You are already a member of this organization.") from exc
    return org_id

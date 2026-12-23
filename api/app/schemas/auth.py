"""Accounts, sessions, organizations, members and invitations."""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field

from app.core.permissions import Permission, Role
from app.schemas.common import BlankToNone, Email, Input, Output, Password, Text80, TimezoneName

FullName = Annotated[str, Field(min_length=1, max_length=120)]
OrgName = Annotated[str, Field(min_length=2, max_length=120)]


def _web_url(value: str | None) -> str | None:
    if value and not value.startswith(("https://", "http://")):
        raise ValueError("Enter a full address that starts with https://")
    return value


Website = Annotated[
    Annotated[str, Field(max_length=300)] | None, BlankToNone, AfterValidator(_web_url)
]
JobTitle = Annotated[Annotated[str, Field(max_length=120)] | None, BlankToNone]


class RegisterIn(Input):
    full_name: FullName
    email: Email
    password: Password
    # Left out when someone registers to accept an invitation.
    organization_name: OrgName | None = None
    timezone: TimezoneName = "UTC"


class LoginIn(Input):
    email: Email
    password: Annotated[str, Field(min_length=1, max_length=128)]


class RefreshIn(Input):
    refresh_token: Annotated[str, Field(max_length=200)]


class OidcIn(Input):
    id_token: Annotated[str, Field(max_length=10_000)]


class EmailIn(Input):
    email: Email


class TokenIn(Input):
    token: Annotated[str, Field(max_length=200)]


class ResetPasswordIn(TokenIn):
    password: Password


class ChangePasswordIn(Input):
    current_password: Annotated[str, Field(max_length=128)]
    new_password: Password


class ProfileIn(Input):
    full_name: FullName
    job_title: JobTitle = None


class UserOut(Output):
    id: uuid.UUID
    email: str
    full_name: str
    job_title: str | None
    email_verified_at: datetime | None


class AuthOut(BaseModel):
    user: UserOut
    access_token: str
    access_token_expires_at: datetime
    # Only returned when a session starts, not when it is refreshed.
    refresh_token: str | None = None


class SessionOut(Output):
    id: uuid.UUID
    user_agent: str | None
    created_at: datetime
    last_used_at: datetime
    is_current: bool = False


class OrganizationOut(Output):
    id: uuid.UUID
    name: str
    industry: str | None
    website: str | None
    timezone: str
    created_at: datetime


class MembershipOut(BaseModel):
    organization: OrganizationOut
    role: Role
    permissions: list[Permission]


class MeOut(BaseModel):
    user: UserOut
    memberships: list[MembershipOut]


class OrganizationIn(Input):
    name: OrgName
    timezone: TimezoneName = "UTC"


class OrganizationUpdate(Input):
    name: OrgName
    industry: Text80 = None
    website: Website = None
    timezone: TimezoneName


class MemberOut(BaseModel):
    user_id: uuid.UUID
    full_name: str
    email: str
    job_title: str | None
    role: Role
    joined_at: datetime


class RoleIn(Input):
    role: Role


class InvitationIn(Input):
    email: Email
    role: Role


class InvitationOut(Output):
    id: uuid.UUID
    email: str
    role: Role
    created_at: datetime
    expires_at: datetime


class InvitationCreated(BaseModel):
    invitation: InvitationOut
    # Shown once, so it can be shared when email delivery is not set up.
    invite_url: str


class InvitationPreview(BaseModel):
    organization_name: str
    email: str
    role: Role
    expires_at: datetime


class InvitationAccepted(BaseModel):
    organization_id: uuid.UUID

"""Who is acting, in which organization, and with which role."""

import uuid
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import Forbidden
from app.core.permissions import ROLE_PERMISSIONS, Permission, Role
from app.models import Organization, User


@dataclass(frozen=True)
class OrgContext:
    db: AsyncSession
    user: User
    organization: Organization
    role: Role

    @property
    def org_id(self) -> uuid.UUID:
        return self.organization.id

    @property
    def today(self) -> date:
        """The current date where the organization works."""
        return datetime.now(ZoneInfo(self.organization.timezone)).date()

    @property
    def sees_only_assigned(self) -> bool:
        return self.role is Role.MEMBER

    def can(self, permission: Permission) -> bool:
        return permission in ROLE_PERMISSIONS[self.role]

    def require(self, permission: Permission) -> None:
        if not self.can(permission):
            raise Forbidden("Your role does not allow this action.")

"""Role permissions. The API is the only place where these are enforced."""

from enum import StrEnum


class Role(StrEnum):
    OWNER = "owner"
    ADMIN = "admin"
    MANAGER = "manager"
    MEMBER = "member"
    VIEWER = "viewer"


class Permission(StrEnum):
    ORG_UPDATE = "org:update"
    MEMBERS_MANAGE = "members:manage"
    CUSTOMERS_WRITE = "customers:write"
    CUSTOMERS_DELETE = "customers:delete"
    PROJECTS_WRITE = "projects:write"
    COMMITMENTS_CREATE = "commitments:create"
    COMMITMENTS_MANAGE = "commitments:manage"
    DOCUMENTS_UPLOAD = "documents:upload"
    DOCUMENTS_MANAGE = "documents:manage"


_MEMBER = frozenset({Permission.COMMITMENTS_CREATE, Permission.DOCUMENTS_UPLOAD})
_MANAGER = _MEMBER | {
    Permission.CUSTOMERS_WRITE,
    Permission.PROJECTS_WRITE,
    Permission.COMMITMENTS_MANAGE,
    Permission.DOCUMENTS_MANAGE,
}
_ADMIN = _MANAGER | {
    Permission.ORG_UPDATE,
    Permission.MEMBERS_MANAGE,
    Permission.CUSTOMERS_DELETE,
}

ROLE_PERMISSIONS: dict[Role, frozenset[Permission]] = {
    Role.OWNER: _ADMIN,
    Role.ADMIN: _ADMIN,
    Role.MANAGER: _MANAGER,
    Role.MEMBER: _MEMBER,
    Role.VIEWER: frozenset(),
}

_RANK = {Role.VIEWER: 0, Role.MEMBER: 1, Role.MANAGER: 2, Role.ADMIN: 3, Role.OWNER: 4}


def can_assign_role(actor: Role, target_current: Role | None, target_new: Role) -> bool:
    """Only owners may grant, change or remove the owner role."""
    if actor is Role.OWNER:
        return True
    current_rank = _RANK[target_current] if target_current else 0
    return max(current_rank, _RANK[target_new]) <= _RANK[actor]

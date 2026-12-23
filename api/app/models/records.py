"""Notifications, activity history, and the security audit trail."""

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, IdMixin, enum_column
from app.models.business import TenantMixin
from app.models.identity import User


class NotificationKind(StrEnum):
    ASSIGNMENT = "assignment"
    DUE_SOON = "due_soon"
    OVERDUE = "overdue"


class EntityType(StrEnum):
    ORGANIZATION = "organization"
    MEMBER = "member"
    CUSTOMER = "customer"
    PROJECT = "project"
    COMMITMENT = "commitment"
    DOCUMENT = "document"


class Notification(TenantMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        # Makes the periodic deadline scan safe to repeat or run in parallel.
        UniqueConstraint("user_id", "dedupe_key"),
        Index("ix_notifications_org_user_created", "organization_id", "user_id", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[NotificationKind] = mapped_column(enum_column(NotificationKind, "kind"))
    title: Mapped[str] = mapped_column(String(300))
    entity_type: Mapped[EntityType] = mapped_column(enum_column(EntityType, "entity_type"))
    entity_id: Mapped[uuid.UUID]
    dedupe_key: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(server_default=text("now()"))
    read_at: Mapped[datetime | None]


class ActivityLog(TenantMixin, Base):
    """Business history shown to users. Rows are never updated."""

    __tablename__ = "activity_logs"
    __table_args__ = (
        Index("ix_activity_logs_org_created", "organization_id", "created_at"),
        Index("ix_activity_logs_org_customer", "organization_id", "customer_id"),
        Index("ix_activity_logs_org_project", "organization_id", "project_id"),
        Index("ix_activity_logs_org_entity", "organization_id", "entity_id"),
    )

    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    action: Mapped[str] = mapped_column(String(40))
    entity_type: Mapped[EntityType] = mapped_column(enum_column(EntityType, "entity_type"))
    entity_id: Mapped[uuid.UUID]
    entity_label: Mapped[str] = mapped_column(String(255))
    # Related records, so a customer or project page can show everything about it.
    customer_id: Mapped[uuid.UUID | None]
    project_id: Mapped[uuid.UUID | None]
    changes: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(server_default=text("now()"))

    actor: Mapped[User | None] = relationship(viewonly=True)


class AuditLog(IdMixin, Base):
    """Security events. The runtime role may insert and read, never change or delete."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_org_created", "organization_id", "created_at"),)

    # Empty for events outside an organization, such as a failed login.
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE")
    )
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    event: Mapped[str] = mapped_column(String(80))
    target: Mapped[str | None] = mapped_column(String(255))
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    created_at: Mapped[datetime] = mapped_column(server_default=text("now()"))

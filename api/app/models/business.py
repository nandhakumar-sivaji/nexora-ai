"""Tenant-owned business records.

Every table has organization_id, a row-level security policy (see migrations), and
composite foreign keys, so the database itself rejects links between organizations.
"""

import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, IdMixin, TimestampMixin, enum_column
from app.models.identity import User


class CustomerStatus(StrEnum):
    LEAD = "lead"
    ACTIVE = "active"
    INACTIVE = "inactive"


class ProjectStatus(StrEnum):
    PLANNING = "planning"
    IN_PROGRESS = "in_progress"
    ON_HOLD = "on_hold"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class Priority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class CommitmentStatus(StrEnum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


OPEN_COMMITMENTS = (CommitmentStatus.PENDING, CommitmentStatus.IN_PROGRESS)
ACTIVE_PROJECTS = (ProjectStatus.PLANNING, ProjectStatus.IN_PROGRESS, ProjectStatus.ON_HOLD)


class TenantMixin(IdMixin):
    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE")
    )


def _member_fk(column: str) -> ForeignKeyConstraint:
    """The user must belong to the same organization; removing the member unassigns them."""
    return ForeignKeyConstraint(
        ["organization_id", column],
        ["organization_members.organization_id", "organization_members.user_id"],
        ondelete=f"SET NULL ({column})",
    )


class Customer(TenantMixin, TimestampMixin, Base):
    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("organization_id", "id"),
        _member_fk("assigned_user_id"),
        Index("ix_customers_org_created", "organization_id", "created_at"),
        Index("ix_customers_org_assignee", "organization_id", "assigned_user_id"),
        Index(
            "uq_customers_org_email",
            "organization_id",
            text("lower(email)"),
            unique=True,
            postgresql_where=text("email IS NOT NULL AND deleted_at IS NULL"),
        ),
    )

    name: Mapped[str] = mapped_column(String(160))
    company_name: Mapped[str | None] = mapped_column(String(160))
    email: Mapped[str | None] = mapped_column(String(320))
    phone: Mapped[str | None] = mapped_column(String(40))
    address: Mapped[str | None] = mapped_column(String(500))
    industry: Mapped[str | None] = mapped_column(String(80))
    status: Mapped[CustomerStatus] = mapped_column(enum_column(CustomerStatus, "status"))
    notes: Mapped[str | None] = mapped_column(Text)
    assigned_user_id: Mapped[uuid.UUID | None]
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    archived_at: Mapped[datetime | None]
    deleted_at: Mapped[datetime | None]

    assignee: Mapped[User | None] = relationship(
        primaryjoin="foreign(Customer.assigned_user_id) == User.id", viewonly=True
    )


class Project(TenantMixin, TimestampMixin, Base):
    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("organization_id", "id"),
        ForeignKeyConstraint(
            ["organization_id", "customer_id"], ["customers.organization_id", "customers.id"]
        ),
        CheckConstraint(
            "deadline IS NULL OR start_date IS NULL OR deadline >= start_date", "dates"
        ),
        Index("ix_projects_org_status", "organization_id", "status"),
        Index("ix_projects_org_customer", "organization_id", "customer_id"),
    )

    name: Mapped[str] = mapped_column(String(160))
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[ProjectStatus] = mapped_column(enum_column(ProjectStatus, "status"))
    customer_id: Mapped[uuid.UUID | None]
    start_date: Mapped[date | None]
    deadline: Mapped[date | None]
    completed_at: Mapped[datetime | None]
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    archived_at: Mapped[datetime | None]

    customer: Mapped[Customer | None] = relationship(
        primaryjoin="foreign(Project.customer_id) == Customer.id", viewonly=True
    )
    members: Mapped[list["ProjectMember"]] = relationship(
        primaryjoin="Project.id == foreign(ProjectMember.project_id)", viewonly=True
    )


class ProjectMember(Base):
    __tablename__ = "project_members"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "project_id"],
            ["projects.organization_id", "projects.id"],
            ondelete="CASCADE",
        ),
        ForeignKeyConstraint(
            ["organization_id", "user_id"],
            ["organization_members.organization_id", "organization_members.user_id"],
            ondelete="CASCADE",
        ),
        Index("ix_project_members_org_user", "organization_id", "user_id"),
    )

    project_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(primary_key=True)
    organization_id: Mapped[uuid.UUID]
    created_at: Mapped[datetime] = mapped_column(server_default=text("now()"))

    user: Mapped[User] = relationship(
        primaryjoin="foreign(ProjectMember.user_id) == User.id", viewonly=True
    )


class Commitment(TenantMixin, TimestampMixin, Base):
    """An agreed action. A commitment linked to a project is that project's task."""

    __tablename__ = "commitments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "customer_id"], ["customers.organization_id", "customers.id"]
        ),
        ForeignKeyConstraint(
            ["organization_id", "project_id"], ["projects.organization_id", "projects.id"]
        ),
        _member_fk("assigned_user_id"),
        CheckConstraint("(status = 'completed') = (completed_at IS NOT NULL)", "completed_at_set"),
        Index("ix_commitments_org_status_due", "organization_id", "status", "due_date"),
        Index("ix_commitments_org_assignee", "organization_id", "assigned_user_id"),
        Index("ix_commitments_org_customer", "organization_id", "customer_id"),
        Index("ix_commitments_org_project", "organization_id", "project_id"),
    )

    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[CommitmentStatus] = mapped_column(enum_column(CommitmentStatus, "status"))
    priority: Mapped[Priority] = mapped_column(enum_column(Priority, "priority"))
    due_date: Mapped[date | None]
    completed_at: Mapped[datetime | None]
    customer_id: Mapped[uuid.UUID | None]
    project_id: Mapped[uuid.UUID | None]
    assigned_user_id: Mapped[uuid.UUID | None]
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    deleted_at: Mapped[datetime | None]

    customer: Mapped[Customer | None] = relationship(
        primaryjoin="foreign(Commitment.customer_id) == Customer.id", viewonly=True
    )
    project: Mapped[Project | None] = relationship(
        primaryjoin="foreign(Commitment.project_id) == Project.id", viewonly=True
    )
    assignee: Mapped[User | None] = relationship(
        primaryjoin="foreign(Commitment.assigned_user_id) == User.id", viewonly=True
    )


class DocumentType(StrEnum):
    PDF = "pdf"
    DOCX = "docx"
    TXT = "txt"
    MD = "md"


class Document(TenantMixin, TimestampMixin, Base):
    __tablename__ = "documents"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "customer_id"], ["customers.organization_id", "customers.id"]
        ),
        ForeignKeyConstraint(
            ["organization_id", "project_id"], ["projects.organization_id", "projects.id"]
        ),
        CheckConstraint("size_bytes > 0", "size_positive"),
        Index("ix_documents_org_created", "organization_id", "created_at"),
        Index("ix_documents_org_customer", "organization_id", "customer_id"),
        Index("ix_documents_org_project", "organization_id", "project_id"),
    )

    title: Mapped[str] = mapped_column(String(255))
    # The original name is shown to people and never used as a path.
    filename: Mapped[str] = mapped_column(String(255))
    file_type: Mapped[DocumentType] = mapped_column(enum_column(DocumentType, "file_type"))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    sha256: Mapped[str] = mapped_column(String(64))
    storage_key: Mapped[str] = mapped_column(String(300), unique=True)
    customer_id: Mapped[uuid.UUID | None]
    project_id: Mapped[uuid.UUID | None]
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    deleted_at: Mapped[datetime | None]

    customer: Mapped[Customer | None] = relationship(
        primaryjoin="foreign(Document.customer_id) == Customer.id", viewonly=True
    )
    project: Mapped[Project | None] = relationship(
        primaryjoin="foreign(Document.project_id) == Project.id", viewonly=True
    )
    uploader: Mapped[User | None] = relationship(viewonly=True)

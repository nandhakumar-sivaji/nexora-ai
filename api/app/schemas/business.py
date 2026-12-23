"""Customers, projects, commitments, documents, notifications and dashboard."""

import uuid
from datetime import date, datetime
from typing import Annotated, ClassVar, Self

from pydantic import BaseModel, Field, model_validator

from app.models import (
    CommitmentStatus,
    CustomerStatus,
    DocumentType,
    EntityType,
    NotificationKind,
    Priority,
    ProjectStatus,
)
from app.schemas.common import (
    ActivityOut,
    Input,
    LongText,
    NamedRef,
    OptionalEmail,
    Output,
    Text40,
    Text80,
    Text160,
    Text500,
    UserRef,
)

Name = Annotated[str, Field(min_length=1, max_length=160)]
Title = Annotated[str, Field(min_length=1, max_length=200)]


class Patch(Input):
    """Partial update. Fields left out stay unchanged; `required` fields cannot be cleared."""

    required: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def _keep_required(self) -> Self:
        for name in self.required & self.model_fields_set:
            if getattr(self, name) is None:
                raise ValueError(f"{name.replace('_', ' ')} cannot be empty")
        return self


# Customers


class CustomerIn(Input):
    name: Name
    company_name: Text160 = None
    email: OptionalEmail = None
    phone: Text40 = None
    address: Text500 = None
    industry: Text80 = None
    status: CustomerStatus = CustomerStatus.ACTIVE
    notes: LongText = None
    assigned_user_id: uuid.UUID | None = None


class CustomerPatch(Patch):
    required = frozenset({"name", "status"})

    name: Name | None = None
    company_name: Text160 = None
    email: OptionalEmail = None
    phone: Text40 = None
    address: Text500 = None
    industry: Text80 = None
    status: CustomerStatus | None = None
    notes: LongText = None
    assigned_user_id: uuid.UUID | None = None


class CustomerOut(Output):
    id: uuid.UUID
    name: str
    company_name: str | None
    email: str | None
    phone: str | None
    address: str | None
    industry: str | None
    status: CustomerStatus
    notes: str | None
    assignee: UserRef | None
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime


# Projects


class ProjectIn(Input):
    name: Name
    description: LongText = None
    status: ProjectStatus = ProjectStatus.PLANNING
    customer_id: uuid.UUID | None = None
    start_date: date | None = None
    deadline: date | None = None
    member_ids: Annotated[list[uuid.UUID], Field(max_length=100, default_factory=list)]


class ProjectPatch(Patch):
    required = frozenset({"name", "status", "member_ids"})

    name: Name | None = None
    description: LongText = None
    status: ProjectStatus | None = None
    customer_id: uuid.UUID | None = None
    start_date: date | None = None
    deadline: date | None = None
    member_ids: Annotated[list[uuid.UUID], Field(max_length=100)] | None = None


class ProjectOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    status: ProjectStatus
    customer: NamedRef | None
    members: list[UserRef]
    start_date: date | None
    deadline: date | None
    completed_at: datetime | None
    archived_at: datetime | None
    is_overdue: bool
    # Progress is calculated from the project's commitments. Cancelled ones do not count.
    commitments_total: int
    commitments_completed: int
    created_at: datetime
    updated_at: datetime


# Commitments


class CommitmentIn(Input):
    title: Title
    description: LongText = None
    status: CommitmentStatus = CommitmentStatus.PENDING
    priority: Priority = Priority.MEDIUM
    due_date: date | None = None
    customer_id: uuid.UUID | None = None
    project_id: uuid.UUID | None = None
    assigned_user_id: uuid.UUID | None = None


class CommitmentPatch(Patch):
    required = frozenset({"title", "status", "priority"})

    title: Title | None = None
    description: LongText = None
    status: CommitmentStatus | None = None
    priority: Priority | None = None
    due_date: date | None = None
    customer_id: uuid.UUID | None = None
    project_id: uuid.UUID | None = None
    assigned_user_id: uuid.UUID | None = None


class CommitmentOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    status: CommitmentStatus
    priority: Priority
    due_date: date | None
    is_overdue: bool
    completed_at: datetime | None
    customer: NamedRef | None
    project: NamedRef | None
    assignee: UserRef | None
    can_edit: bool
    can_delete: bool
    created_at: datetime
    updated_at: datetime


# Documents


class DocumentPatch(Patch):
    required = frozenset({"title"})

    title: Annotated[str, Field(min_length=1, max_length=255)] | None = None
    customer_id: uuid.UUID | None = None
    project_id: uuid.UUID | None = None


class DocumentOut(BaseModel):
    id: uuid.UUID
    title: str
    filename: str
    file_type: DocumentType
    size_bytes: int
    customer: NamedRef | None
    project: NamedRef | None
    uploader: UserRef | None
    can_edit: bool
    created_at: datetime
    updated_at: datetime


# Notifications


class NotificationOut(Output):
    id: uuid.UUID
    kind: NotificationKind
    title: str
    entity_type: EntityType
    entity_id: uuid.UUID
    created_at: datetime
    read_at: datetime | None


class UnreadCount(BaseModel):
    unread: int


# Dashboard and search


class CountBy(BaseModel):
    key: str
    count: int


class DashboardMetrics(BaseModel):
    customers: int
    active_projects: int
    completed_projects: int
    pending_commitments: int
    overdue_commitments: int
    documents: int


class DashboardOut(BaseModel):
    metrics: DashboardMetrics
    projects_by_status: list[CountBy]
    commitments_by_priority: list[CountBy]
    overdue: list[CommitmentOut]
    upcoming: list[CommitmentOut]
    active_projects: list[ProjectOut]
    recent_activity: list[ActivityOut]


class SearchHit(BaseModel):
    type: EntityType
    id: uuid.UUID
    title: str
    subtitle: str | None

"""Shared field types and response shapes."""

import uuid
from datetime import datetime
from typing import Annotated, Any
from zoneinfo import available_timezones

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, EmailStr, Field


def _blank_to_none(value: Any) -> Any:
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError("Choose a valid time zone.")
    return value


BlankToNone = BeforeValidator(_blank_to_none)
Email = Annotated[EmailStr, AfterValidator(str.lower), Field(max_length=320)]
OptionalEmail = Annotated[Email | None, BlankToNone]
Text40 = Annotated[Annotated[str, Field(max_length=40)] | None, BlankToNone]
Text80 = Annotated[Annotated[str, Field(max_length=80)] | None, BlankToNone]
Text160 = Annotated[Annotated[str, Field(max_length=160)] | None, BlankToNone]
Text500 = Annotated[Annotated[str, Field(max_length=500)] | None, BlankToNone]
LongText = Annotated[Annotated[str, Field(max_length=10_000)] | None, BlankToNone]
TimezoneName = Annotated[str, AfterValidator(_known_timezone)]
Password = Annotated[str, Field(min_length=10, max_length=128)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int


class Message(BaseModel):
    message: str


class UserRef(Output):
    id: uuid.UUID
    full_name: str
    email: str


class NamedRef(Output):
    id: uuid.UUID
    name: str


class ActivityOut(Output):
    id: uuid.UUID
    action: str
    entity_type: str
    entity_id: uuid.UUID
    entity_label: str
    customer_id: uuid.UUID | None
    project_id: uuid.UUID | None
    changes: dict[str, Any]
    actor: UserRef | None
    created_at: datetime

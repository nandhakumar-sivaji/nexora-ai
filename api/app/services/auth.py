"""Registration, login, sessions, email verification and password reset."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.config import get_settings
from app.core.errors import AppError, Conflict, Unauthorized
from app.core.permissions import Role
from app.core.security import (
    AccessClaims,
    create_access_token,
    hash_password,
    hash_token,
    new_token,
    verify_password,
)
from app.database.session import set_tenant
from app.models import (
    Organization,
    OrganizationMember,
    TokenPurpose,
    User,
    UserSession,
    UserToken,
)
from app.schemas.auth import AuthOut, ProfileIn, RegisterIn, UserOut
from app.services.activity import apply_changes, audit
from app.services.oidc import OidcIdentity

TOKEN_LIFETIME = {
    TokenPurpose.VERIFY_EMAIL: timedelta(days=2),
    TokenPurpose.RESET_PASSWORD: timedelta(hours=1),
}


async def create_organization(
    db: AsyncSession, user: User, name: str, timezone: str
) -> Organization:
    """Add an organization with `user` as its owner. The caller commits."""
    organization = Organization(id=uuid.uuid4(), name=name, timezone=timezone)
    await set_tenant(db, org_id=organization.id, user_id=user.id)
    db.add(organization)
    await db.flush()
    db.add(OrganizationMember(organization_id=organization.id, user_id=user.id, role=Role.OWNER))
    await db.flush()
    await audit(db, "organization.created", org_id=organization.id, actor_id=user.id, target=name)
    return organization


async def _issue_token(db: AsyncSession, user: User, purpose: TokenPurpose) -> str:
    # Requesting a new link makes earlier ones useless.
    await db.execute(
        update(UserToken)
        .where(
            UserToken.user_id == user.id,
            UserToken.purpose == purpose,
            UserToken.used_at.is_(None),
        )
        .values(used_at=datetime.now(UTC))
    )
    token = new_token()
    db.add(
        UserToken(
            user_id=user.id,
            purpose=purpose,
            token_hash=hash_token(token),
            expires_at=datetime.now(UTC) + TOKEN_LIFETIME[purpose],
        )
    )
    return token


async def _use_token(db: AsyncSession, token: str, purpose: TokenPurpose) -> User:
    now = datetime.now(UTC)
    # One atomic statement, so two simultaneous requests cannot both use the token.
    user_id = await db.scalar(
        update(UserToken)
        .where(
            UserToken.token_hash == hash_token(token),
            UserToken.purpose == purpose,
            UserToken.used_at.is_(None),
            UserToken.expires_at > now,
        )
        .values(used_at=now)
        .returning(UserToken.user_id)
    )
    user = await db.get(User, user_id) if user_id else None
    if user is None:
        raise AppError(
            "This link has expired or was already used. Request a new one.", code="invalid_token"
        )
    return user


async def _start_session(db: AsyncSession, user: User, user_agent: str | None) -> AuthOut:
    refresh_token = new_token()
    session = UserSession(
        id=uuid.uuid4(),
        user_id=user.id,
        refresh_token_hash=hash_token(refresh_token),
        user_agent=(user_agent or "")[:300] or None,
        expires_at=datetime.now(UTC) + timedelta(days=get_settings().session_days),
    )
    db.add(session)
    await db.flush()
    access_token, expires = create_access_token(user.id, session.id)
    return AuthOut(
        user=UserOut.model_validate(user),
        access_token=access_token,
        access_token_expires_at=expires,
        refresh_token=refresh_token,
    )


async def register(
    db: AsyncSession, data: RegisterIn, user_agent: str | None
) -> tuple[AuthOut, str]:
    """Returns the new session and the email verification token."""
    user = User(
        id=uuid.uuid4(),
        email=data.email,
        full_name=data.full_name,
        password_hash=await asyncio.to_thread(hash_password, data.password),
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise Conflict(
            "An account with this email already exists. Log in instead.",
            code="email_taken",
            field="email",
        ) from exc
    if data.organization_name:
        await create_organization(db, user, data.organization_name, data.timezone)
    token = await _issue_token(db, user, TokenPurpose.VERIFY_EMAIL)
    result = await _start_session(db, user, user_agent)
    await audit(db, "user.registered", actor_id=user.id)
    await db.commit()
    return result, token


async def login(db: AsyncSession, email: str, password: str, user_agent: str | None) -> AuthOut:
    user = await db.scalar(select(User).where(User.email == email))
    valid = await asyncio.to_thread(verify_password, password, user.password_hash if user else None)
    if user is None or not valid:
        await audit(db, "user.login_failed", actor_id=user.id if user else None)
        await db.commit()
        raise Unauthorized("The email or password is incorrect.", code="invalid_credentials")
    result = await _start_session(db, user, user_agent)
    await audit(db, "user.login", actor_id=user.id)
    await db.commit()
    return result


async def login_with_oidc(
    db: AsyncSession, identity: OidcIdentity, user_agent: str | None
) -> AuthOut:
    user = await db.scalar(select(User).where(User.oidc_subject == identity.subject))
    if user is None:
        # Linking by email is only safe when the provider has verified that email.
        if not identity.email_verified:
            raise Unauthorized("Your identity provider has not verified this email address.")
        user = await db.scalar(select(User).where(User.email == identity.email))
        if user is None:
            user = User(id=uuid.uuid4(), email=identity.email, full_name=identity.name)
            db.add(user)
        elif user.email_verified_at is None:
            # Someone may have registered this address before its real owner arrived.
            user.password_hash = None
            await _revoke_sessions(db, user.id)
        user.oidc_subject = identity.subject
        user.email_verified_at = user.email_verified_at or datetime.now(UTC)
        await db.flush()
    result = await _start_session(db, user, user_agent)
    await audit(db, "user.login_oidc", actor_id=user.id)
    await db.commit()
    return result


async def refresh(db: AsyncSession, refresh_token: str) -> AuthOut:
    now = datetime.now(UTC)
    session = await db.scalar(
        select(UserSession)
        .where(
            UserSession.refresh_token_hash == hash_token(refresh_token),
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
        )
        .options(joinedload(UserSession.user))
    )
    if session is None:
        raise Unauthorized("Your session has ended. Please log in again.", code="session_expired")
    session.last_used_at = now
    access_token, expires = create_access_token(session.user_id, session.id)
    await db.commit()
    return AuthOut(
        user=UserOut.model_validate(session.user),
        access_token=access_token,
        access_token_expires_at=expires,
    )


async def authenticate(db: AsyncSession, claims: AccessClaims) -> User:
    """Check the session on every request, so signing out takes effect immediately."""
    user = await db.scalar(
        select(User)
        .join(UserSession, UserSession.user_id == User.id)
        .where(
            User.id == claims.user_id,
            UserSession.id == claims.session_id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > datetime.now(UTC),
        )
    )
    if user is None:
        raise Unauthorized("Your session has ended. Please log in again.", code="session_expired")
    return user


async def _revoke_sessions(
    db: AsyncSession, user_id: uuid.UUID, *, keep: uuid.UUID | None = None
) -> None:
    query = update(UserSession).where(
        UserSession.user_id == user_id, UserSession.revoked_at.is_(None)
    )
    if keep:
        query = query.where(UserSession.id != keep)
    await db.execute(query.values(revoked_at=datetime.now(UTC)))


async def revoke_session(db: AsyncSession, user_id: uuid.UUID, session_id: uuid.UUID) -> None:
    await db.execute(
        update(UserSession)
        .where(UserSession.id == session_id, UserSession.user_id == user_id)
        .values(revoked_at=datetime.now(UTC))
    )
    await audit(db, "user.session_revoked", actor_id=user_id)
    await db.commit()


async def list_sessions(db: AsyncSession, user_id: uuid.UUID) -> list[UserSession]:
    rows = await db.scalars(
        select(UserSession)
        .where(
            UserSession.user_id == user_id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > datetime.now(UTC),
        )
        .order_by(UserSession.last_used_at.desc())
    )
    return list(rows)


async def request_verification(db: AsyncSession, user: User) -> str | None:
    if user.email_verified_at:
        return None
    token = await _issue_token(db, user, TokenPurpose.VERIFY_EMAIL)
    await db.commit()
    return token


async def verify_email(db: AsyncSession, token: str) -> None:
    user = await _use_token(db, token, TokenPurpose.VERIFY_EMAIL)
    user.email_verified_at = user.email_verified_at or datetime.now(UTC)
    await audit(db, "user.email_verified", actor_id=user.id)
    await db.commit()


async def request_password_reset(db: AsyncSession, email: str) -> str | None:
    user = await db.scalar(select(User).where(User.email == email))
    if user is None:
        return None
    token = await _issue_token(db, user, TokenPurpose.RESET_PASSWORD)
    await audit(db, "user.password_reset_requested", actor_id=user.id)
    await db.commit()
    return token


async def reset_password(db: AsyncSession, token: str, password: str) -> None:
    user = await _use_token(db, token, TokenPurpose.RESET_PASSWORD)
    user.password_hash = await asyncio.to_thread(hash_password, password)
    # Receiving the link proves control of the mailbox.
    user.email_verified_at = user.email_verified_at or datetime.now(UTC)
    await _revoke_sessions(db, user.id)
    await audit(db, "user.password_reset", actor_id=user.id)
    await db.commit()


async def change_password(
    db: AsyncSession, user: User, session_id: uuid.UUID, current: str, new: str
) -> None:
    if not await asyncio.to_thread(verify_password, current, user.password_hash):
        raise AppError(
            "Your current password is incorrect.",
            code="invalid_credentials",
            field="current_password",
        )
    user.password_hash = await asyncio.to_thread(hash_password, new)
    await _revoke_sessions(db, user.id, keep=session_id)
    await audit(db, "user.password_changed", actor_id=user.id)
    await db.commit()


async def update_profile(db: AsyncSession, user: User, data: ProfileIn) -> User:
    apply_changes(user, data)
    await db.commit()
    return user

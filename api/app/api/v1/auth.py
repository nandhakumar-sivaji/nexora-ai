"""Accounts and sessions."""

import uuid
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Response

from app.api.deps import Claims, ClientIp, CurrentUser, Db, UserAgent
from app.core import rate_limit
from app.core.config import get_settings
from app.schemas.auth import (
    AuthOut,
    ChangePasswordIn,
    EmailIn,
    LoginIn,
    MeOut,
    OidcIn,
    ProfileIn,
    RefreshIn,
    RegisterIn,
    ResetPasswordIn,
    SessionOut,
    TokenIn,
    UserOut,
)
from app.schemas.common import Message
from app.services import auth, oidc, organizations
from app.services.email import send_safely

router = APIRouter(prefix="/auth", tags=["Authentication"])

QUARTER_HOUR = 15 * 60


def web_link(path: str, token: str) -> str:
    # The token goes in the fragment, which browsers never send to a server or in a Referer.
    return f"{get_settings().web_url}{path}#{urlencode({'token': token})}"


def _send_verification(tasks: BackgroundTasks, email: str, token: str) -> None:
    link = web_link("/verify-email", token)
    body = f"Confirm your email address:\n\n{link}\n\nThis link works once and for 2 days."
    tasks.add_task(send_safely, email, "Confirm your email for Nexora AI", body)


@router.post("/register", status_code=201)
async def register(
    data: RegisterIn, db: Db, tasks: BackgroundTasks, ip: ClientIp, user_agent: UserAgent = None
) -> AuthOut:
    await rate_limit.enforce("register-ip", ip, limit=20, window=3600)
    result, token = await auth.register(db, data, user_agent)
    _send_verification(tasks, result.user.email, token)
    return result


@router.post("/login")
async def login(data: LoginIn, db: Db, ip: ClientIp, user_agent: UserAgent = None) -> AuthOut:
    await rate_limit.enforce("login-ip", ip, limit=60, window=QUARTER_HOUR)
    await rate_limit.enforce("login", f"{ip}|{data.email}", limit=10, window=QUARTER_HOUR)
    return await auth.login(db, data.email, data.password, user_agent)


@router.post("/oidc")
async def login_with_oidc(
    data: OidcIn, db: Db, ip: ClientIp, user_agent: UserAgent = None
) -> AuthOut:
    await rate_limit.enforce("login-ip", ip, limit=60, window=QUARTER_HOUR)
    identity = await oidc.verify_id_token(data.id_token)
    return await auth.login_with_oidc(db, identity, user_agent)


@router.post("/refresh")
async def refresh(data: RefreshIn, db: Db) -> AuthOut:
    return await auth.refresh(db, data.refresh_token)


@router.post("/logout", status_code=204)
async def logout(db: Db, user: CurrentUser, claims: Claims) -> Response:
    await auth.revoke_session(db, user.id, claims.session_id)
    return Response(status_code=204)


@router.post("/verify-email")
async def verify_email(data: TokenIn, db: Db) -> Message:
    await auth.verify_email(db, data.token)
    return Message(message="Your email address is confirmed.")


@router.post("/resend-verification")
async def resend_verification(user: CurrentUser, db: Db, tasks: BackgroundTasks) -> Message:
    await rate_limit.enforce("verify", str(user.id), limit=5, window=3600)
    token = await auth.request_verification(db, user)
    if token:
        _send_verification(tasks, user.email, token)
    return Message(message="We sent you a new confirmation link.")


@router.post("/forgot-password")
async def forgot_password(data: EmailIn, db: Db, tasks: BackgroundTasks, ip: ClientIp) -> Message:
    await rate_limit.enforce("forgot-ip", ip, limit=20, window=3600)
    await rate_limit.enforce("forgot", data.email, limit=5, window=3600)
    token = await auth.request_password_reset(db, data.email)
    if token:
        link = web_link("/reset-password", token)
        body = (
            f"Choose a new password:\n\n{link}\n\nThis link works once and for 1 hour. "
            "If you did not ask for it, you can ignore this email."
        )
        tasks.add_task(send_safely, data.email, "Reset your Nexora AI password", body)
    # The same answer either way, so this cannot be used to discover accounts.
    return Message(message="If an account exists for this email, we sent a reset link.")


@router.post("/reset-password")
async def reset_password(data: ResetPasswordIn, db: Db, ip: ClientIp) -> Message:
    await rate_limit.enforce("reset-ip", ip, limit=20, window=3600)
    await auth.reset_password(db, data.token, data.password)
    return Message(message="Your password was changed. You can log in now.")


@router.get("/me")
async def me(user: CurrentUser, db: Db) -> MeOut:
    return MeOut(
        user=UserOut.model_validate(user), memberships=await organizations.memberships(db, user)
    )


@router.put("/me")
async def update_profile(data: ProfileIn, user: CurrentUser, db: Db) -> UserOut:
    return UserOut.model_validate(await auth.update_profile(db, user, data))


@router.post("/change-password")
async def change_password(
    data: ChangePasswordIn, user: CurrentUser, claims: Claims, db: Db
) -> Message:
    await rate_limit.enforce("change-password", str(user.id), limit=10, window=QUARTER_HOUR)
    await auth.change_password(
        db, user, claims.session_id, data.current_password, data.new_password
    )
    return Message(message="Password changed. Other devices were logged out.")


@router.get("/sessions")
async def list_sessions(user: CurrentUser, claims: Claims, db: Db) -> list[SessionOut]:
    return [
        SessionOut.model_validate(row).model_copy(
            update={"is_current": row.id == claims.session_id}
        )
        for row in await auth.list_sessions(db, user.id)
    ]


@router.delete("/sessions/{session_id}", status_code=204)
async def revoke_session(session_id: uuid.UUID, user: CurrentUser, db: Db) -> Response:
    await auth.revoke_session(db, user.id, session_id)
    return Response(status_code=204)

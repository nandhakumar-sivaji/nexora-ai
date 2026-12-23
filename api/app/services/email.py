"""Outgoing email behind one interface."""

import asyncio
import smtplib
from datetime import UTC, datetime
from email.message import EmailMessage
from pathlib import Path
from typing import Protocol

import structlog

from app.core.config import Settings, get_settings

log = structlog.get_logger(__name__)


class EmailSender(Protocol):
    async def send(self, to: str, subject: str, body: str) -> None: ...


class FileEmailSender:
    """Development adapter: writes each message to .data/mail instead of sending it."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    async def send(self, to: str, subject: str, body: str) -> None:
        stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S-%f")
        path = self.folder / f"{stamp}.txt"

        def write() -> None:
            self.folder.mkdir(parents=True, exist_ok=True)
            path.write_text(f"To: {to}\nSubject: {subject}\n\n{body}\n", encoding="utf-8")

        await asyncio.to_thread(write)
        # The path only: the body can contain a login link.
        log.info("email_written_to_file", path=str(path), subject=subject)


class SmtpEmailSender:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def send(self, to: str, subject: str, body: str) -> None:
        message = EmailMessage()
        message["From"], message["To"], message["Subject"] = self.settings.email_from, to, subject
        message.set_content(body)

        def deliver() -> None:
            with smtplib.SMTP(self.settings.smtp_host, self.settings.smtp_port, timeout=15) as smtp:
                smtp.starttls()
                if self.settings.smtp_username:
                    smtp.login(
                        self.settings.smtp_username, self.settings.smtp_password.get_secret_value()
                    )
                smtp.send_message(message)

        await asyncio.to_thread(deliver)


def get_email_sender() -> EmailSender:
    settings = get_settings()
    if settings.email_provider == "smtp":
        return SmtpEmailSender(settings)
    return FileEmailSender(settings.mail_dir)


async def send_safely(to: str, subject: str, body: str) -> None:
    """Runs after the response. A mail outage is logged and never breaks the request."""
    try:
        await get_email_sender().send(to, subject, body)
    except (OSError, smtplib.SMTPException) as exc:
        log.error("email_failed", subject=subject, error=type(exc).__name__)

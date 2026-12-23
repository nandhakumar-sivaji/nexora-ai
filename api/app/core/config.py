"""Application settings, validated once at startup."""

from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_env: Literal["development", "test", "production"] = "development"
    app_name: str = "Nexora AI"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    web_url: str = "http://localhost:3000"

    database_url: SecretStr
    redis_url: str = "redis://127.0.0.1:6379/0"

    secret_key: SecretStr = Field(min_length=32)
    access_token_minutes: int = Field(default=15, ge=1, le=60)
    session_days: int = Field(default=14, ge=1, le=90)

    oidc_issuer_url: str = ""
    oidc_client_id: str = ""

    email_provider: Literal["file", "smtp"] = "file"
    email_from: str = "Nexora AI <no-reply@example.com>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: SecretStr = SecretStr("")

    storage_provider: Literal["local"] = "local"
    storage_local_path: Path = Path(".data/uploads")
    max_upload_mb: int = Field(default=25, ge=1, le=200)

    deadline_scan_minutes: int = Field(default=15, ge=1)

    @model_validator(mode="after")
    def _check_combinations(self) -> Self:
        if self.email_provider == "smtp" and not self.smtp_host:
            raise ValueError("SMTP_HOST is required when EMAIL_PROVIDER=smtp")
        if bool(self.oidc_issuer_url) != bool(self.oidc_client_id):
            raise ValueError("Set both OIDC_ISSUER_URL and OIDC_CLIENT_ID, or neither")
        if self.app_env == "production":
            if self.email_provider == "file":
                raise ValueError("EMAIL_PROVIDER=file is for development only")
            if not self.web_url.startswith("https://"):
                raise ValueError("WEB_URL must use https in production")
        return self

    @property
    def upload_dir(self) -> Path:
        path = self.storage_local_path
        return path if path.is_absolute() else ROOT_DIR / path

    @property
    def mail_dir(self) -> Path:
        return ROOT_DIR / ".data" / "mail"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()

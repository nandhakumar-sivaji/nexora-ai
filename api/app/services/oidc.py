"""Optional single sign-on with any OpenID Connect provider."""

import asyncio
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

import httpx
import jwt

from app.core.config import get_settings
from app.core.errors import NotFound, Unauthorized


@dataclass(frozen=True)
class OidcIdentity:
    subject: str
    email: str
    email_verified: bool
    name: str


class OidcVerifier:
    """Validates ID tokens against the provider's published signing keys."""

    def __init__(self, issuer: str, client_id: str, keys: Any) -> None:
        self.issuer, self.client_id, self.keys = issuer, client_id, keys

    def verify(self, id_token: str) -> OidcIdentity:
        try:
            key = self.keys.get_signing_key_from_jwt(id_token).key
            claims = jwt.decode(
                id_token,
                key,
                algorithms=["RS256", "ES256"],
                audience=self.client_id,
                issuer=self.issuer,
                options={"require": ["exp", "iat", "sub"]},
            )
        except jwt.PyJWTError as exc:
            raise Unauthorized("Single sign-on failed. Please try again.") from exc
        email = str(claims.get("email") or "").lower()
        if not email:
            raise Unauthorized("Your identity provider did not share an email address.")
        return OidcIdentity(
            subject=f"{self.issuer}|{claims['sub']}",
            email=email,
            email_verified=claims.get("email_verified") is True,
            name=str(claims.get("name") or email.split("@")[0])[:120],
        )


@lru_cache
def _load_verifier() -> OidcVerifier:
    settings = get_settings()
    issuer = settings.oidc_issuer_url
    response = httpx.get(f"{issuer.rstrip('/')}/.well-known/openid-configuration", timeout=10)
    response.raise_for_status()
    metadata = response.json()
    if metadata["issuer"].rstrip("/") != issuer.rstrip("/"):
        raise ValueError("The provider reports a different issuer")
    return OidcVerifier(
        metadata["issuer"], settings.oidc_client_id, jwt.PyJWKClient(metadata["jwks_uri"])
    )


async def verify_id_token(id_token: str) -> OidcIdentity:
    if not get_settings().oidc_issuer_url:
        raise NotFound("Single sign-on is not configured.")
    try:
        verifier = await asyncio.to_thread(_load_verifier)
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        raise Unauthorized("The identity provider is not reachable. Please try again.") from exc
    return await asyncio.to_thread(verifier.verify, id_token)

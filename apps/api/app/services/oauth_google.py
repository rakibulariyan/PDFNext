import base64
import hashlib
import secrets
import time
from typing import Dict, Any, Tuple
from urllib.parse import urlencode
import httpx
from app.core.config import settings

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_VALID_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}

# Basic OIDC scopes ONLY — Google Drive permissions are never requested during sign-in.
GOOGLE_BASIC_SCOPES = "openid email profile"


def is_google_oauth_configured() -> bool:
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def get_google_redirect_uri() -> str:
    if settings.GOOGLE_OAUTH_REDIRECT_URI:
        return settings.GOOGLE_OAUTH_REDIRECT_URI.strip()
    base = (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "http://localhost:3000").rstrip("/")
    return f"{base}/api/v1/auth/google/callback"


def generate_pkce_pair() -> Tuple[str, str]:
    """Generates RFC 7636 PKCE verifier and S256 challenge."""
    code_verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
    return code_verifier, code_challenge


def sanitize_return_to(return_to: str | None) -> str:
    """Allows only safe relative same-origin redirect paths."""
    if not return_to:
        return "/account"
    val = return_to.strip()
    if not val.startswith("/") or val.startswith("//") or "\\" in val:
        return "/account"
    return val[:500]


def build_google_authorization_url(state: str, nonce: str, code_challenge: str) -> str:
    params = {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "redirect_uri": get_google_redirect_uri(),
        "response_type": "code",
        "scope": GOOGLE_BASIC_SCOPES,
        "state": state,
        "nonce": nonce,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


def exchange_and_validate_google_code(
    code: str,
    code_verifier: str,
    expected_nonce: str,
) -> Dict[str, Any]:
    """
    Exchanges authorization code with Google token endpoint using PKCE verifier,
    and validates the returned ID token issuer, audience, expiry, nonce, and verified email.
    """
    redirect_uri = get_google_redirect_uri()
    token_payload = {
        "code": code,
        "client_id": settings.GOOGLE_CLIENT_ID,
        "client_secret": settings.GOOGLE_CLIENT_SECRET,
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
        "code_verifier": code_verifier,
    }

    with httpx.Client(timeout=15.0) as client:
        token_res = client.post(GOOGLE_TOKEN_URL, data=token_payload)
        if token_res.status_code != 200:
            raise ValueError("Failed to exchange Google authorization code.")
        tokens = token_res.json()

        id_token = tokens.get("id_token")
        access_token = tokens.get("access_token")
        if not id_token:
            raise ValueError("Missing Google ID token.")

        # Verify ID token claims via Google's tokeninfo endpoint (validates Google signature)
        info_res = client.get(GOOGLE_TOKENINFO_URL, params={"id_token": id_token})
        if info_res.status_code != 200:
            raise ValueError("Invalid Google ID token.")
        claims = info_res.json()

        issuer = claims.get("iss")
        audience = claims.get("aud")
        nonce = claims.get("nonce")
        exp = int(claims.get("exp") or 0)
        email_verified = str(claims.get("email_verified", "")).lower() == "true"

        if issuer not in GOOGLE_VALID_ISSUERS:
            raise ValueError("Invalid token issuer.")
        if audience != settings.GOOGLE_CLIENT_ID:
            raise ValueError("Invalid token audience.")
        if exp <= int(time.time()):
            raise ValueError("Google ID token has expired.")
        if not nonce or not secrets.compare_digest(nonce, expected_nonce):
            raise ValueError("OAuth nonce mismatch.")
        if not email_verified:
            raise ValueError("Google email address is not verified.")

        sub = claims.get("sub")
        email = (claims.get("email") or "").strip().lower()
        name = claims.get("name")
        picture = claims.get("picture")

        # Fetch userinfo for most up-to-date display name and avatar if access_token present
        if access_token and (not name or not picture):
            ui_res = client.get(
                GOOGLE_USERINFO_URL,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if ui_res.status_code == 200:
                ui = ui_res.json()
                name = name or ui.get("name")
                picture = picture or ui.get("picture")

        if not sub or not email:
            raise ValueError("Incomplete Google identity profile.")

        return {
            "provider_account_id": str(sub),
            "email": email,
            "name": name,
            "avatar_url": picture,
            "email_verified": True,
        }

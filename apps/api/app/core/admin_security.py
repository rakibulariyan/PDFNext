import base64
import hashlib
import hmac
import json
import time
import pyotp
from typing import Optional, Dict, Any
from fastapi import Request, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_string
from app.core.auth_security import get_admin_user_and_session
from app.models.user import User
from app.models.admin_audit_log import AdminAuditLog

ADMIN_MFA_TOKEN_TTL_SECONDS = 300


def _mfa_signing_key() -> bytes:
    secret = settings.AUTH_SECRET or settings.SECRET_KEY
    return f"pdfnext-admin-mfa:{secret}".encode("utf-8")


def create_admin_mfa_token(user_id: str, ttl_seconds: int = ADMIN_MFA_TOKEN_TTL_SECONDS) -> str:
    """Creates a short-lived HMAC-SHA256 signed MFA challenge token (no session granted)."""
    payload = {
        "uid": str(user_id),
        "scope": "admin_mfa",
        "exp": int(time.time()) + ttl_seconds,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(_mfa_signing_key(), raw.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{raw}.{sig_b64}"


def verify_admin_mfa_token(token: str) -> Optional[str]:
    """Verifies signature, scope, and expiry of an admin MFA challenge token. Returns user_id or None."""
    if not token or "." not in token:
        return None
    parts = token.split(".", 1)
    if len(parts) != 2:
        return None
    raw, sig_b64 = parts
    expected = hmac.new(_mfa_signing_key(), raw.encode("ascii"), hashlib.sha256).digest()
    expected_b64 = base64.urlsafe_b64encode(expected).decode("ascii").rstrip("=")
    if not hmac.compare_digest(sig_b64, expected_b64):
        return None
    try:
        padded = raw + "=" * (-len(raw) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("scope") != "admin_mfa":
            return None
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        uid = payload.get("uid")
        return str(uid) if uid else None
    except Exception:
        return None


def generate_totp_secret() -> str:
    """Generates a random base32 TOTP secret."""
    return pyotp.random_base32()


def get_totp_uri(secret: str, user_email: str) -> str:
    """Returns the otpauth:// URI for QR code configuration."""
    return pyotp.totp.TOTP(secret).provisioning_uri(
        name=user_email,
        issuer_name="PDFNext Admin",
    )


def verify_totp_code(secret: str, code: str) -> bool:
    """Verifies a 6-digit TOTP token allowing a 1-step clock skew."""
    if not secret or not code:
        return False
    totp = pyotp.totp.TOTP(secret)
    return totp.verify(code.strip(), valid_window=1)


def require_admin(
    auth_data=Depends(get_admin_user_and_session),
) -> User:
    """
    Enforces server-side admin role check on isolated admin session boundary.
    Raises 403 Forbidden if current user is not an admin.
    """
    current_user, _ = auth_data
    if current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "FORBIDDEN", "message": "Admin access required."}},
        )
    return current_user


def log_admin_action(
    db: Session,
    admin_user: User,
    action: str,
    target_entity: str,
    target_id: str,
    changes: Optional[Dict[str, Any]] = None,
    request: Optional[Request] = None,
):
    """
    Records an immutable admin audit log entry for every privileged modification.
    """
    ip_hash = None
    if request:
        ip_header = request.headers.get("x-forwarded-for") or (
            request.client.host if request.client else "127.0.0.1"
        )
        ip_hash = hash_string(ip_header.split(",")[0].strip()) if ip_header else None

    audit_entry = AdminAuditLog(
        admin_user_id=admin_user.id,
        action=action,
        target_entity=target_entity,
        target_id=str(target_id),
        changes=changes,
        ip_hash=ip_hash,
    )
    db.add(audit_entry)
    db.commit()

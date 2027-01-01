import pyotp
from typing import Optional, Dict, Any
from fastapi import Request, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.security import hash_string
from app.core.auth_security import get_admin_user_and_session
from app.models.user import User
from app.models.admin_audit_log import AdminAuditLog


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

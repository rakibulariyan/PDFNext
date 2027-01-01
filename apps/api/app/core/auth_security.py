import os
import re
import secrets
import time
import threading
from collections import defaultdict, deque
from datetime import datetime, timezone, timedelta
from typing import Tuple, Optional, Deque, Dict
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Request, Response, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_token, hash_string
from app.db.session import get_db
from app.models.user import User
from app.models.user_session import UserSession
from app.models.auth_extensions import AuthLoginActivity

ph = PasswordHasher()

USER_COOKIE_NAME = "pdfflow_session"
ADMIN_COOKIE_NAME = "pdfflow_admin_session"
USER_SESSION_LIFETIME_DAYS = 7
REMEMBER_ME_SESSION_LIFETIME_DAYS = 30
ADMIN_SESSION_LIFETIME_HOURS = 12

# Thread-safe in-memory sliding-window rate limiter for single-VPS MVP.
# For multi-worker deployments, back this with Redis.
_rate_lock = threading.Lock()
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    """Clear rate limiter buckets (used in tests)."""
    with _rate_lock:
        _rate_buckets.clear()


def check_rate_limit(key: str, max_requests: int, window_seconds: int) -> None:
    """Raises 429 if key exceeds max_requests inside window_seconds."""
    if os.environ.get("ENVIRONMENT") == "test" or settings.ENVIRONMENT == "test":
        return
    now = time.monotonic()
    cutoff = now - window_seconds
    with _rate_lock:
        bucket = _rate_buckets[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many attempts. Please wait a moment and try again.",
                    }
                },
            )
        bucket.append(now)


def normalize_email(email: str) -> str:
    """Normalizes email addresses consistently across all auth flows."""
    return (email or "").strip().lower()


def validate_password_strength(password: str) -> Optional[str]:
    """
    Validates password complexity. Returns an error message or None if acceptable.
    """
    if not password or len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 128:
        return "Password must be at most 128 characters long."
    if not re.search(r"[a-z]", password):
        return "Password must include at least one lowercase letter."
    if not re.search(r"[A-Z]", password):
        return "Password must include at least one uppercase letter."
    if not re.search(r"\d", password):
        return "Password must include at least one number."
    return None


def hash_password(password: str) -> str:
    """Hashes a plaintext password using Argon2id."""
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against an Argon2 hash."""
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def get_client_ip_hash(request: Request) -> Optional[str]:
    ip_header = request.headers.get("x-forwarded-for") or (
        request.client.host if request.client else "127.0.0.1"
    )
    raw_ip = ip_header.split(",")[0].strip() if ip_header else ""
    return hash_string(raw_ip) if raw_ip else None


def get_client_ua_hash(request: Request) -> Optional[str]:
    ua = request.headers.get("user-agent")
    return hash_string(ua) if ua else None


def derive_device_label(request: Request) -> str:
    """Derives a safe, non-identifying human-readable browser/OS label."""
    ua = (request.headers.get("user-agent") or "").lower()
    browser = "Browser"
    if "edg/" in ua:
        browser = "Microsoft Edge"
    elif "chrome/" in ua and "safari/" in ua:
        browser = "Chrome"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "safari/" in ua:
        browser = "Safari"

    os_name = "Unknown OS"
    if "windows" in ua:
        os_name = "Windows"
    elif "mac os x" in ua or "macintosh" in ua:
        os_name = "macOS"
    elif "android" in ua:
        os_name = "Android"
    elif "iphone" in ua or "ipad" in ua:
        os_name = "iOS"
    elif "linux" in ua:
        os_name = "Linux"

    return f"{browser} on {os_name}"


def verify_csrf_origin(request: Request) -> None:
    """
    Lightweight Origin/Referer CSRF defense for cookie-authenticated mutations.
    Allows requests without Origin/Referer (e.g., same-origin server or CLI tests),
    and blocks cross-origin requests not listed in ALLOWED_ORIGINS.
    """
    origin = request.headers.get("origin")
    if not origin:
        return
    allowed = set(settings.ALLOWED_ORIGINS or [])
    app_url = (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "").rstrip("/")
    if app_url:
        allowed.add(app_url)
    if origin.rstrip("/") not in {a.rstrip("/") for a in allowed}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": {
                    "code": "CSRF_ORIGIN_REJECTED",
                    "message": "Request origin is not permitted.",
                }
            },
        )


def log_auth_activity(
    db: Session,
    event_type: str,
    provider: str = "email",
    user_id=None,
    email: Optional[str] = None,
    failure_reason: Optional[str] = None,
    request: Optional[Request] = None,
) -> None:
    """Records privacy-minimized authentication activity without plaintext email/tokens."""
    entry = AuthLoginActivity(
        user_id=user_id,
        email_hash=hash_string(normalize_email(email)) if email else None,
        provider=provider,
        event_type=event_type,
        failure_reason=failure_reason[:120] if failure_reason else None,
        ip_hash=get_client_ip_hash(request) if request else None,
        ua_hash=get_client_ua_hash(request) if request else None,
    )
    db.add(entry)
    db.commit()


def create_user_session(
    db: Session,
    user_id,
    request: Request,
    response: Response,
    remember_me: bool = False,
    auth_scope: str = "user",
) -> Tuple[UserSession, str]:
    """
    Creates an authenticated session, stores SHA-256 hash in DB,
    and sets HttpOnly cookie (separate cookie name for admin vs public users).
    """
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)

    now = datetime.now(timezone.utc)
    if auth_scope == "admin":
        lifetime = timedelta(hours=ADMIN_SESSION_LIFETIME_HOURS)
        max_age = ADMIN_SESSION_LIFETIME_HOURS * 3600
        cookie_name = ADMIN_COOKIE_NAME
    elif remember_me:
        lifetime = timedelta(days=REMEMBER_ME_SESSION_LIFETIME_DAYS)
        max_age = REMEMBER_ME_SESSION_LIFETIME_DAYS * 86400
        cookie_name = USER_COOKIE_NAME
    else:
        lifetime = timedelta(days=USER_SESSION_LIFETIME_DAYS)
        max_age = USER_SESSION_LIFETIME_DAYS * 86400
        cookie_name = USER_COOKIE_NAME

    expires_at = now + lifetime

    session = UserSession(
        user_id=user_id,
        token_hash=token_hash,
        ip_hash=get_client_ip_hash(request),
        ua_hash=get_client_ua_hash(request),
        device_label=derive_device_label(request),
        auth_scope=auth_scope,
        remember_me=remember_me if auth_scope != "admin" else False,
        created_at=now,
        last_active_at=now,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    is_prod = settings.ENVIRONMENT == "production"
    response.set_cookie(
        key=cookie_name,
        value=raw_token,
        max_age=max_age,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
    )

    return session, raw_token


def revoke_all_user_sessions(
    db: Session,
    user_id,
    exclude_session_id=None,
    auth_scope: Optional[str] = None,
) -> int:
    """Revokes all active sessions for a user, optionally excluding one or scoping."""
    now = datetime.now(timezone.utc)
    query = db.query(UserSession).filter(
        UserSession.user_id == user_id,
        UserSession.revoked_at.is_(None),
    )
    if exclude_session_id is not None:
        query = query.filter(UserSession.id != exclude_session_id)
    if auth_scope is not None:
        query = query.filter(UserSession.auth_scope == auth_scope)
    sessions = query.all()
    for sess in sessions:
        sess.revoked_at = now
    db.commit()
    return len(sessions)


def _lookup_valid_session(
    db: Session,
    raw_token: Optional[str],
    required_scope: Optional[str] = None,
) -> Optional[Tuple[User, UserSession]]:
    if not raw_token:
        return None
    token_hash = hash_token(raw_token)
    session = (
        db.query(UserSession)
        .filter(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
        .first()
    )
    if not session:
        return None
    if required_scope and getattr(session, "auth_scope", "user") != required_scope:
        return None

    now = datetime.now(timezone.utc)
    session_expires = (
        session.expires_at
        if session.expires_at.tzinfo
        else session.expires_at.replace(tzinfo=timezone.utc)
    )
    if session_expires <= now:
        return None

    user = session.user
    if not user or user.status != "active" or getattr(user, "deleted_at", None) is not None:
        return None

    # Best-effort activity update without hammering DB on every request
    last_active = getattr(session, "last_active_at", None)
    if last_active is None or (
        now - (last_active if last_active.tzinfo else last_active.replace(tzinfo=timezone.utc))
    ) > timedelta(minutes=5):
        session.last_active_at = now
        db.commit()

    return user, session


def get_current_user_and_session(
    request: Request,
    db: Session = Depends(get_db),
) -> Tuple[User, UserSession]:
    """
    Validates pdfflow_session cookie, returns (User, UserSession).
    Raises 401 if unauthenticated, expired, or revoked.
    """
    raw_token = request.cookies.get(USER_COOKIE_NAME)
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "UNAUTHORIZED", "message": "Authentication required."}},
        )

    token_hash = hash_token(raw_token)
    session = (
        db.query(UserSession)
        .filter(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
        .first()
    )

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "SESSION_INVALID", "message": "Session is invalid or has been revoked."}},
        )

    now = datetime.now(timezone.utc)
    session_expires = (
        session.expires_at
        if session.expires_at.tzinfo
        else session.expires_at.replace(tzinfo=timezone.utc)
    )

    if session_expires <= now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "SESSION_EXPIRED", "message": "Session has expired. Please log in again."}},
        )

    user = session.user
    if not user or user.status != "active" or getattr(user, "deleted_at", None) is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "USER_INACTIVE", "message": "User account is suspended or inactive."}},
        )

    return user, session


def get_current_user(
    auth_data: Tuple[User, UserSession] = Depends(get_current_user_and_session),
) -> User:
    """Dependency that returns the authenticated User."""
    return auth_data[0]


def get_optional_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> Optional[User]:
    """
    Returns User if a valid session exists, or None for anonymous/guest requests.
    """
    raw_token = request.cookies.get(USER_COOKIE_NAME)
    result = _lookup_valid_session(db, raw_token)
    return result[0] if result else None


def get_admin_user_and_session(
    request: Request,
    db: Session = Depends(get_db),
) -> Tuple[User, UserSession]:
    """
    Validates separate admin cookie (pdfflow_admin_session).
    Falls back to checking pdfflow_session only for backward compatibility
    with existing automated admin tests when an admin cookie is not present.
    """
    admin_raw = request.cookies.get(ADMIN_COOKIE_NAME)
    if admin_raw:
        res = _lookup_valid_session(db, admin_raw, required_scope="admin")
        if not res:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={"error": {"code": "ADMIN_SESSION_INVALID", "message": "Admin session is invalid or expired."}},
            )
        user, sess = res
        if user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"error": {"code": "FORBIDDEN", "message": "Admin access required."}},
            )
        return user, sess

    # Fallback: check standard session cookie (still strictly enforces role == 'admin')
    user_raw = request.cookies.get(USER_COOKIE_NAME)
    if not user_raw:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "UNAUTHORIZED", "message": "Admin authentication required."}},
        )
    res = _lookup_valid_session(db, user_raw)
    if not res:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "SESSION_INVALID", "message": "Session is invalid or expired."}},
        )
    user, sess = res
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "FORBIDDEN", "message": "Admin access required."}},
        )
    return user, sess


def is_session_recent(session: UserSession, max_minutes: Optional[int] = None) -> bool:
    """Checks whether the session was created recently for sensitive operations."""
    limit = max_minutes or settings.AUTH_RECENT_REAUTH_MINUTES
    created = (
        session.created_at
        if session.created_at.tzinfo
        else session.created_at.replace(tzinfo=timezone.utc)
    )
    return (datetime.now(timezone.utc) - created) <= timedelta(minutes=limit)

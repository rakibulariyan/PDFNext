import secrets
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Tuple, Optional
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from fastapi import Request, Response, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_token, hash_string
from app.db.session import get_db
from app.models.user import User
from app.models.user_session import UserSession

ph = PasswordHasher()

USER_COOKIE_NAME = "pdfflow_session"
USER_SESSION_LIFETIME_DAYS = 7

def hash_password(password: str) -> str:
    """Hashes a plaintext password using Argon2id."""
    return ph.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against an Argon2 hash."""
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False

def create_user_session(
    db: Session,
    user_id,
    request: Request,
    response: Response,
) -> Tuple[UserSession, str]:
    """
    Creates an authenticated user session, stores SHA-256 hash in DB,
    and sets HttpOnly pdfflow_session cookie.
    """
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=USER_SESSION_LIFETIME_DAYS)

    ip_header = request.headers.get("x-forwarded-for") or (request.client.host if request.client else "127.0.0.1")
    ip_hash = hash_string(ip_header.split(",")[0].strip()) if ip_header else None
    ua = request.headers.get("user-agent")
    ua_hash = hash_string(ua) if ua else None

    session = UserSession(
        user_id=user_id,
        token_hash=token_hash,
        ip_hash=ip_hash,
        ua_hash=ua_hash,
        created_at=now,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    is_prod = settings.ENVIRONMENT == "production"
    response.set_cookie(
        key=USER_COOKIE_NAME,
        value=raw_token,
        max_age=USER_SESSION_LIFETIME_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
    )

    return session, raw_token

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
    if not user or user.status != "active":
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

    now = datetime.now(timezone.utc)
    session_expires = (
        session.expires_at
        if session.expires_at.tzinfo
        else session.expires_at.replace(tzinfo=timezone.utc)
    )
    if session_expires <= now:
        return None

    user = session.user
    if not user or user.status != "active":
        return None

    return user

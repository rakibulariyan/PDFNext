import secrets
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Tuple, Optional
from fastapi import Request, Response, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.models.guest_session import GuestSession

GUEST_COOKIE_NAME = "pdfflow_guest"
GUEST_SESSION_LIFETIME_HOURS = 24

def hash_token(token: str) -> str:
    """Computes SHA-256 hash of a raw token."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

def hash_string(value: str) -> str:
    """Computes SHA-256 hash for IP or user-agent minimization."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()

def create_guest_session(db: Session, request: Request, response: Response) -> GuestSession:
    """
    Creates a new guest session.
    Generates high-entropy token, sets HttpOnly cookie, and stores only token hash.
    """
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_token(raw_token)

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(hours=GUEST_SESSION_LIFETIME_HOURS)

    ip_header = request.headers.get("x-forwarded-for") or (request.client.host if request.client else "127.0.0.1")
    ip_hash = hash_string(ip_header.split(",")[0].strip()) if ip_header else None
    ua = request.headers.get("user-agent")
    ua_hash = hash_string(ua) if ua else None

    session = GuestSession(
        token_hash=token_hash,
        ip_hash=ip_hash,
        ua_hash=ua_hash,
        first_seen=now,
        last_seen=now,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # Set secure cookie
    is_prod = settings.ENVIRONMENT == "production"
    response.set_cookie(
        key=GUEST_COOKIE_NAME,
        value=raw_token,
        max_age=GUEST_SESSION_LIFETIME_HOURS * 3600,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
    )

    return session

def get_current_guest_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> GuestSession:
    """
    Retrieves or creates a valid guest session from the cookie.
    """
    raw_token = request.cookies.get(GUEST_COOKIE_NAME)
    now = datetime.now(timezone.utc)

    if raw_token:
        token_hash = hash_token(raw_token)
        session = (
            db.query(GuestSession)
            .filter(GuestSession.token_hash == token_hash)
            .first()
        )
        if session:
            session_expires = (
                session.expires_at
                if session.expires_at.tzinfo
                else session.expires_at.replace(tzinfo=timezone.utc)
            )
            if session_expires > now:
                session.last_seen = now
                db.commit()
                return session

    # If missing or expired, issue a new session
    return create_guest_session(db, request, response)

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import User
from app.models.user_session import UserSession
from app.models.guest_session import GuestSession
from app.models.job import Job
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.core.auth_security import (
    USER_COOKIE_NAME,
    hash_password,
    verify_password,
    create_user_session,
    get_current_user,
    get_current_user_and_session,
)
from app.schemas.auth import (
    UserRegisterRequest,
    UserLoginRequest,
    UserResponse,
    LinkGuestResponse,
)

router = APIRouter()

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(
    req: UserRegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Registers a new user account with email and password,
    creates a session, sets pdfflow_session cookie, and returns user profile.
    """
    email_clean = req.email.strip().lower()
    existing = db.query(User).filter(User.email == email_clean).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": {"code": "EMAIL_ALREADY_EXISTS", "message": "An account with this email already exists."}},
        )

    pw_hash = hash_password(req.password)
    user = User(
        email=email_clean,
        name=req.name.strip() if req.name else None,
        password_hash=pw_hash,
        auth_provider="email",
        role="user",
        status="active",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Issue session
    create_user_session(db, user.id, request, response)

    return user

@router.post("/login", response_model=UserResponse)
def login(
    req: UserLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Authenticates user credentials, sets pdfflow_session cookie, and returns user profile.
    """
    email_clean = req.email.strip().lower()
    user = db.query(User).filter(User.email == email_clean).first()

    if not user or not user.password_hash:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."}},
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "ACCOUNT_INACTIVE", "message": "This account is inactive or suspended."}},
        )

    if not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."}},
        )

    # Rotate / issue new session
    create_user_session(db, user.id, request, response)

    return user

@router.post("/logout")
def logout(
    response: Response,
    auth_data = Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    """
    Revokes the current user session and deletes the session cookie.
    """
    _, session = auth_data
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()

    response.delete_cookie(key=USER_COOKIE_NAME, path="/")
    return {"message": "Logged out successfully"}

@router.get("/me", response_model=UserResponse)
def get_me(
    current_user: User = Depends(get_current_user),
):
    """
    Returns the authenticated user's profile.
    """
    return current_user

@router.post("/link-guest", response_model=LinkGuestResponse)
def link_guest_jobs(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Transfers any jobs belonging to the current guest session cookie
    to the authenticated user account.
    """
    raw_guest_token = request.cookies.get(GUEST_COOKIE_NAME)
    if not raw_guest_token:
        return LinkGuestResponse(linked_jobs_count=0, message="No guest session found to link.")

    token_hash = hash_token(raw_guest_token)
    guest_session = (
        db.query(GuestSession)
        .filter(GuestSession.token_hash == token_hash)
        .first()
    )
    if not guest_session:
        return LinkGuestResponse(linked_jobs_count=0, message="No matching guest session found.")

    jobs_to_transfer = db.query(Job).filter(Job.guest_session_id == guest_session.id).all()
    count = len(jobs_to_transfer)
    for job in jobs_to_transfer:
        job.user_id = current_user.id
        job.guest_session_id = None

    db.commit()

    return LinkGuestResponse(
        linked_jobs_count=count,
        message=f"Successfully linked {count} guest job{'s' if count != 1 else ''} to your account.",
    )

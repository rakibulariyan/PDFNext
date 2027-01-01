import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import List
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.core.auth_security import (
    USER_COOKIE_NAME,
    check_rate_limit,
    create_user_session,
    get_client_ip_hash,
    get_current_user,
    get_current_user_and_session,
    get_optional_current_user,
    hash_password,
    is_session_recent,
    log_auth_activity,
    normalize_email,
    revoke_all_user_sessions,
    validate_password_strength,
    verify_csrf_origin,
    verify_password,
)
from app.db.session import get_db
from app.models.auth_extensions import (
    AuthLoginActivity,
    EmailVerificationToken,
    OAuthState,
    PasswordResetToken,
    UserAuthAccount,
)
from app.models.guest_session import GuestSession
from app.models.job import Job
from app.models.user import User
from app.models.user_session import UserSession
from app.schemas.auth import (
    AuthProvidersStatusResponse,
    ChangePasswordRequest,
    DeleteAccountRequest,
    ForgotPasswordRequest,
    LinkGuestResponse,
    LoginActivityResponse,
    MessageResponse,
    ResendVerificationRequest,
    ResetPasswordRequest,
    SessionItemResponse,
    UpdateProfileRequest,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
    VerifyEmailRequest,
)
from app.services.auth_emails import (
    send_password_changed_email,
    send_password_reset_email,
    send_verification_email,
)
from app.services.email_service import resolve_effective_smtp_config
from app.services.oauth_google import (
    build_google_authorization_url,
    exchange_and_validate_google_code,
    generate_pkce_pair,
    is_google_oauth_configured,
    sanitize_return_to,
)

router = APIRouter()


def _serialize_user(user: User, db: Session) -> UserResponse:
    linked = (
        db.query(UserAuthAccount.provider)
        .filter(UserAuthAccount.user_id == user.id)
        .all()
    )
    providers = sorted({p[0] for p in linked})
    return UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        avatar_url=getattr(user, "avatar_url", None),
        auth_provider=user.auth_provider,
        email_verified=user.email_verified_at is not None,
        email_verified_at=user.email_verified_at,
        role=user.role,
        status=user.status,
        totp_enabled=bool(user.totp_enabled),
        has_password=bool(user.password_hash),
        connected_providers=providers,
        preferences=getattr(user, "preferences", None) or {},
        created_at=user.created_at,
        last_login_at=getattr(user, "last_login_at", None),
    )


def _link_guest_jobs_internal(db: Session, request: Request, user_id) -> int:
    raw_guest_token = request.cookies.get(GUEST_COOKIE_NAME)
    if not raw_guest_token:
        return 0
    token_hash = hash_token(raw_guest_token)
    guest_session = (
        db.query(GuestSession)
        .filter(GuestSession.token_hash == token_hash)
        .first()
    )
    if not guest_session:
        return 0
    jobs_to_transfer = db.query(Job).filter(Job.guest_session_id == guest_session.id).all()
    for job in jobs_to_transfer:
        job.user_id = user_id
        job.guest_session_id = None
    if jobs_to_transfer:
        db.commit()
    # Preserve consumed guest quota and claimed promotional coupons on sign-in
    try:
        from app.services.quota_service import migrate_guest_usage_to_user
        from app.services.coupon_service import migrate_guest_claims_to_user
        migrate_guest_usage_to_user(db, guest_session.id, user_id)
        migrate_guest_claims_to_user(db, guest_session.id, user_id)
    except Exception:
        pass
    return len(jobs_to_transfer)


def _issue_verification_token(db: Session, user: User) -> str:
    # Invalidate older unused tokens for this user
    now = datetime.now(timezone.utc)
    old_tokens = (
        db.query(EmailVerificationToken)
        .filter(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
        .all()
    )
    for t in old_tokens:
        t.used_at = now

    raw_token = secrets.token_urlsafe(32)
    expires_at = now + timedelta(hours=settings.AUTH_VERIFY_EMAIL_TTL_HOURS)
    db.add(
        EmailVerificationToken(
            user_id=user.id,
            email=user.email,
            token_hash=hash_token(raw_token),
            expires_at=expires_at,
            created_at=now,
        )
    )
    db.commit()
    return raw_token


@router.get("/providers/status", response_model=AuthProvidersStatusResponse)
def get_providers_status(db: Session = Depends(get_db)):
    """Returns which external auth providers and email delivery are configured."""
    smtp_cfg = resolve_effective_smtp_config(db)
    smtp_configured = bool(smtp_cfg.get("host") and smtp_cfg.get("sender_email"))
    return AuthProvidersStatusResponse(
        google_enabled=is_google_oauth_configured(),
        smtp_configured=smtp_configured,
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(
    req: UserRegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Registers a new public user account (never grants admin privileges),
    creates a session, sends a verification email, and links any guest jobs.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"register:{ip_key}", max_requests=10, window_seconds=300)

    if not req.accept_terms:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "TERMS_NOT_ACCEPTED",
                    "message": "You must accept the Terms of Service and Privacy Policy.",
                }
            },
        )

    email_clean = normalize_email(str(req.email))
    existing = db.query(User).filter(User.email == email_clean).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": {
                    "code": "EMAIL_ALREADY_EXISTS",
                    "message": "An account with this email already exists.",
                }
            },
        )

    now = datetime.now(timezone.utc)
    user = User(
        email=email_clean,
        name=req.name.strip() if req.name else None,
        password_hash=hash_password(req.password),
        auth_provider="email",
        role="user",
        status="active",
        last_login_at=now,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    # Issue verification token and queue welcome/verification emails (never blocks registration)
    try:
        raw_verify_token = _issue_verification_token(db, user)
        send_verification_email(db, user.email, user.name, raw_verify_token)
    except Exception:
        pass
    try:
        from app.services.email_hub import queue_welcome_email
        queue_welcome_email(db, user, provider="email")
    except Exception:
        pass

    create_user_session(db, user.id, request, response, remember_me=False, auth_scope="user")
    log_auth_activity(db, event_type="register", provider="email", user_id=user.id, email=email_clean, request=request)

    return _serialize_user(user, db)


@router.post("/login", response_model=UserResponse)
def login(
    req: UserLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Authenticates public user credentials, sets pdfflow_session cookie, and returns profile.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    email_clean = normalize_email(str(req.email))
    check_rate_limit(f"login:{ip_key}:{email_clean}", max_requests=12, window_seconds=300)

    user = db.query(User).filter(User.email == email_clean).first()

    if not user or not user.password_hash or getattr(user, "deleted_at", None) is not None:
        log_auth_activity(
            db,
            event_type="login_failed",
            provider="email",
            email=email_clean,
            failure_reason="invalid_credentials",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."}},
        )

    if user.status != "active":
        log_auth_activity(
            db,
            event_type="login_failed",
            provider="email",
            user_id=user.id,
            email=email_clean,
            failure_reason="account_inactive",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "ACCOUNT_INACTIVE", "message": "This account is inactive or suspended."}},
        )

    if not verify_password(req.password, user.password_hash):
        log_auth_activity(
            db,
            event_type="login_failed",
            provider="email",
            user_id=user.id,
            email=email_clean,
            failure_reason="wrong_password",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."}},
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()

    create_user_session(
        db,
        user.id,
        request,
        response,
        remember_me=req.remember_me,
        auth_scope="user",
    )
    log_auth_activity(
        db,
        event_type="login_success",
        provider="email",
        user_id=user.id,
        email=email_clean,
        request=request,
    )

    return _serialize_user(user, db)


@router.post("/logout", response_model=MessageResponse)
def logout(
    request: Request,
    response: Response,
    auth_data=Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    """Revokes the current user session and deletes the session cookie."""
    verify_csrf_origin(request)
    user, session = auth_data
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    log_auth_activity(db, event_type="logout", provider="email", user_id=user.id, request=request)

    response.delete_cookie(key=USER_COOKIE_NAME, path="/")
    return MessageResponse(message="Logged out successfully")


@router.get("/me", response_model=UserResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns the authenticated user's profile and connected providers."""
    return _serialize_user(current_user, db)


@router.post("/link-guest", response_model=LinkGuestResponse)
def link_guest_jobs(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Transfers any jobs belonging to the current guest session cookie to the user."""
    count = _link_guest_jobs_internal(db, request, current_user.id)
    if count == 0:
        return LinkGuestResponse(linked_jobs_count=0, message="No guest jobs found to link.")
    return LinkGuestResponse(
        linked_jobs_count=count,
        message=f"Successfully linked {count} guest job{'s' if count != 1 else ''} to your account.",
    )


@router.post("/verify-email", response_model=MessageResponse)
def verify_email(
    req: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Consumes a single-use verification token and marks email verified."""
    token_hash = hash_token(req.token.strip())
    record = (
        db.query(EmailVerificationToken)
        .filter(EmailVerificationToken.token_hash == token_hash)
        .first()
    )
    if not record or record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_VERIFICATION_TOKEN",
                    "message": "This verification link is invalid or has already been used.",
                }
            },
        )

    now = datetime.now(timezone.utc)
    expires_at = (
        record.expires_at
        if record.expires_at.tzinfo
        else record.expires_at.replace(tzinfo=timezone.utc)
    )
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "VERIFICATION_TOKEN_EXPIRED",
                    "message": "This verification link has expired. Please request a new one.",
                }
            },
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or getattr(user, "deleted_at", None) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_VERIFICATION_TOKEN",
                    "message": "Account associated with this token was not found.",
                }
            },
        )

    record.used_at = now
    user.email_verified_at = now
    db.commit()
    log_auth_activity(db, event_type="email_verified", provider="email", user_id=user.id, request=request)

    return MessageResponse(message="Your email address has been verified.", status="verified")


@router.post("/resend-verification", response_model=MessageResponse)
def resend_verification(
    req: ResendVerificationRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    """
    Resends an email verification link with cooldown and rate limiting.
    Uses generic messaging when unauthenticated to prevent email enumeration.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"resend_verify:{ip_key}", max_requests=5, window_seconds=300)

    target_user = current_user
    if not target_user and req.email:
        target_user = db.query(User).filter(User.email == normalize_email(str(req.email))).first()

    generic_msg = "If an unverified account matches that email, a new verification link has been sent."
    if not target_user or target_user.email_verified_at is not None or getattr(target_user, "deleted_at", None) is not None:
        return MessageResponse(message=generic_msg, status="sent")

    # Enforce per-user cooldown
    latest = (
        db.query(EmailVerificationToken)
        .filter(EmailVerificationToken.user_id == target_user.id)
        .order_by(EmailVerificationToken.created_at.desc())
        .first()
    )
    if latest and settings.ENVIRONMENT != "test":
        created = (
            latest.created_at
            if latest.created_at.tzinfo
            else latest.created_at.replace(tzinfo=timezone.utc)
        )
        elapsed = (datetime.now(timezone.utc) - created).total_seconds()
        if elapsed < settings.AUTH_RESEND_COOLDOWN_SECONDS:
            wait = int(settings.AUTH_RESEND_COOLDOWN_SECONDS - elapsed)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "error": {
                        "code": "RESEND_COOLDOWN",
                        "message": f"Please wait {wait} seconds before requesting another email.",
                    }
                },
            )

    raw_token = _issue_verification_token(db, target_user)
    sent, delivery_status, _ = send_verification_email(db, target_user.email, target_user.name, raw_token)
    if not sent and delivery_status == "skipped_unconfigured":
        return MessageResponse(
            message="Email delivery is not configured yet. Please configure SMTP in the admin panel.",
            status="skipped_unconfigured",
        )
    return MessageResponse(message=generic_msg, status="sent" if sent else delivery_status)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    req: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Initiates password recovery. Always returns a generic success message
    to protect against email enumeration.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"forgot:{ip_key}", max_requests=6, window_seconds=300)

    generic_msg = "If an account exists for that email address, we have sent a password reset link."
    email_clean = normalize_email(str(req.email))
    user = db.query(User).filter(User.email == email_clean).first()
    if not user or user.status != "active" or getattr(user, "deleted_at", None) is not None:
        return MessageResponse(message=generic_msg, status="ok")

    now = datetime.now(timezone.utc)
    # Invalidate older unused reset tokens
    old_tokens = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .all()
    )
    for t in old_tokens:
        t.used_at = now

    raw_token = secrets.token_urlsafe(32)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(minutes=settings.AUTH_RESET_TOKEN_TTL_MINUTES),
            created_at=now,
        )
    )
    db.commit()

    try:
        send_password_reset_email(db, user.email, user.name, raw_token)
    except Exception:
        pass

    return MessageResponse(message=generic_msg, status="ok")


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    req: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Validates a single-use password reset token, updates the Argon2id hash,
    and revokes ALL existing sessions for the user.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"reset:{ip_key}", max_requests=10, window_seconds=300)

    pw_err = validate_password_strength(req.new_password)
    if pw_err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "WEAK_PASSWORD", "message": pw_err}},
        )

    token_hash = hash_token(req.token.strip())
    record = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash)
        .first()
    )
    if not record or record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_RESET_TOKEN",
                    "message": "This password reset link is invalid or has already been used.",
                }
            },
        )

    now = datetime.now(timezone.utc)
    expires_at = (
        record.expires_at
        if record.expires_at.tzinfo
        else record.expires_at.replace(tzinfo=timezone.utc)
    )
    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "RESET_TOKEN_EXPIRED",
                    "message": "This password reset link has expired. Please request a new one.",
                }
            },
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user or getattr(user, "deleted_at", None) is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_RESET_TOKEN",
                    "message": "Account not found.",
                }
            },
        )

    record.used_at = now
    user.password_hash = hash_password(req.new_password)
    db.commit()

    # Invalidate every active session after password reset
    revoke_all_user_sessions(db, user.id)
    log_auth_activity(db, event_type="password_reset", provider="email", user_id=user.id, request=request)

    try:
        send_password_changed_email(db, user.email, user.name)
    except Exception:
        pass

    return MessageResponse(message="Password updated successfully. Please sign in with your new password.")


# ---------------------------------------------------------------------------
# Google OAuth 2.0 / OpenID Connect (PKCE + State + Nonce, NO Drive scopes)
# ---------------------------------------------------------------------------

@router.get("/google/start")
def google_oauth_start(
    request: Request,
    return_to: str = Query(default="/account"),
    mode: str = Query(default="login"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    """Starts Google OAuth 2.0 PKCE flow. Only requests openid email profile."""
    if not is_google_oauth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": {
                    "code": "GOOGLE_OAUTH_NOT_CONFIGURED",
                    "message": "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
                }
            },
        )

    safe_return = sanitize_return_to(return_to)
    link_mode = "link" if mode == "link" and current_user else "login"

    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(24)
    code_verifier, code_challenge = generate_pkce_pair()

    now = datetime.now(timezone.utc)
    db.add(
        OAuthState(
            state_hash=hash_token(state),
            code_verifier=code_verifier,
            nonce=nonce,
            provider="google",
            mode=link_mode,
            user_id=current_user.id if link_mode == "link" and current_user else None,
            return_to=safe_return,
            expires_at=now + timedelta(minutes=10),
            created_at=now,
        )
    )
    db.commit()

    auth_url = build_google_authorization_url(state=state, nonce=nonce, code_challenge=code_challenge)
    return RedirectResponse(url=auth_url, status_code=status.HTTP_302_FOUND)


@router.get("/google/callback")
def google_oauth_callback(
    request: Request,
    state: str | None = Query(default=None),
    code: str | None = Query(default=None),
    error: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    """Handles Google OAuth 2.0 callback, validates state/nonce/PKCE/claims, and issues session."""
    app_base = (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "http://localhost:3000").rstrip("/")

    def _error_redirect(reason: str, target: str = "/"):
        sep = "&" if "?" in target else "?"
        return RedirectResponse(
            url=f"{app_base}{target}{sep}{urlencode({'auth_error': reason})}",
            status_code=status.HTTP_302_FOUND,
        )

    if error:
        return _error_redirect("google_cancelled")

    if not state or not code:
        return _error_redirect("google_invalid_callback")

    state_hash = hash_token(state)
    oauth_state = (
        db.query(OAuthState)
        .filter(OAuthState.state_hash == state_hash, OAuthState.used_at.is_(None))
        .first()
    )
    if not oauth_state:
        return _error_redirect("google_state_invalid")

    now = datetime.now(timezone.utc)
    expires_at = (
        oauth_state.expires_at
        if oauth_state.expires_at.tzinfo
        else oauth_state.expires_at.replace(tzinfo=timezone.utc)
    )
    oauth_state.used_at = now
    db.commit()

    if expires_at <= now:
        return _error_redirect("google_state_expired", oauth_state.return_to)

    try:
        profile = exchange_and_validate_google_code(
            code=code,
            code_verifier=oauth_state.code_verifier,
            expected_nonce=oauth_state.nonce,
        )
    except Exception:
        log_auth_activity(
            db,
            event_type="login_failed",
            provider="google",
            failure_reason="oauth_validation_failed",
            request=request,
        )
        return _error_redirect("google_verification_failed", oauth_state.return_to)

    provider_account_id = profile["provider_account_id"]
    email_clean = normalize_email(profile["email"])

    # 1. Explicit link mode for an already authenticated user
    if oauth_state.mode == "link" and oauth_state.user_id:
        user = db.query(User).filter(User.id == oauth_state.user_id).first()
        if not user or user.status != "active":
            return _error_redirect("account_inactive", oauth_state.return_to)

        existing_link = (
            db.query(UserAuthAccount)
            .filter(
                UserAuthAccount.provider == "google",
                UserAuthAccount.provider_account_id == provider_account_id,
            )
            .first()
        )
        if existing_link and existing_link.user_id != user.id:
            return _error_redirect("google_already_linked", oauth_state.return_to)

        if not existing_link:
            db.add(
                UserAuthAccount(
                    user_id=user.id,
                    provider="google",
                    provider_account_id=provider_account_id,
                    email=email_clean,
                    avatar_url=profile.get("avatar_url"),
                )
            )
        if not user.avatar_url and profile.get("avatar_url"):
            user.avatar_url = profile["avatar_url"]
        if not user.email_verified_at and user.email == email_clean:
            user.email_verified_at = now
        db.commit()
        log_auth_activity(db, event_type="oauth_link", provider="google", user_id=user.id, email=email_clean, request=request)
        sep = "&" if "?" in oauth_state.return_to else "?"
        return RedirectResponse(url=f"{app_base}{oauth_state.return_to}{sep}linked=google", status_code=status.HTTP_302_FOUND)

    # 2. Normal login / registration flow
    existing_account = (
        db.query(UserAuthAccount)
        .filter(
            UserAuthAccount.provider == "google",
            UserAuthAccount.provider_account_id == provider_account_id,
        )
        .first()
    )

    if existing_account:
        user = existing_account.user
        if not user or user.status != "active" or getattr(user, "deleted_at", None) is not None:
            return _error_redirect("account_inactive", oauth_state.return_to)
        if profile.get("avatar_url"):
            existing_account.avatar_url = profile["avatar_url"]
            if not user.avatar_url:
                user.avatar_url = profile["avatar_url"]
        user.last_login_at = now
        db.commit()
        event_type = "oauth_login"
    else:
        user = db.query(User).filter(User.email == email_clean).first()
        if user:
            if user.status != "active" or getattr(user, "deleted_at", None) is not None:
                return _error_redirect("account_inactive", oauth_state.return_to)
            # Safe link by verified Google email
            db.add(
                UserAuthAccount(
                    user_id=user.id,
                    provider="google",
                    provider_account_id=provider_account_id,
                    email=email_clean,
                    avatar_url=profile.get("avatar_url"),
                )
            )
            if not user.email_verified_at:
                user.email_verified_at = now
            if not user.avatar_url and profile.get("avatar_url"):
                user.avatar_url = profile["avatar_url"]
            user.last_login_at = now
            db.commit()
            event_type = "oauth_link"
        else:
            user = User(
                email=email_clean,
                name=profile.get("name"),
                avatar_url=profile.get("avatar_url"),
                password_hash=None,
                auth_provider="google",
                email_verified_at=now,
                role="user",
                status="active",
                last_login_at=now,
            )
            db.add(user)
            db.flush()
            db.add(
                UserAuthAccount(
                    user_id=user.id,
                    provider="google",
                    provider_account_id=provider_account_id,
                    email=email_clean,
                    avatar_url=profile.get("avatar_url"),
                )
            )
            db.commit()
            db.refresh(user)
            event_type = "register"
            try:
                from app.services.email_hub import queue_welcome_email
                queue_welcome_email(db, user, provider="google")
            except Exception:
                pass

    target_url = f"{app_base}{sanitize_return_to(oauth_state.return_to)}"
    redirect_res = RedirectResponse(url=target_url, status_code=status.HTTP_302_FOUND)
    create_user_session(db, user.id, request, redirect_res, remember_me=True, auth_scope="user")
    _link_guest_jobs_internal(db, request, user.id)
    log_auth_activity(db, event_type=event_type, provider="google", user_id=user.id, email=email_clean, request=request)
    return redirect_res


# ---------------------------------------------------------------------------
# Account Settings, Sessions & Security
# ---------------------------------------------------------------------------

@router.patch("/profile", response_model=UserResponse)
def update_profile(
    req: UpdateProfileRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    if req.name is not None:
        current_user.name = req.name.strip() or None
    if req.preferences is not None:
        merged = dict(getattr(current_user, "preferences", None) or {})
        merged.update(req.preferences)
        current_user.preferences = merged
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user, db)


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    req: ChangePasswordRequest,
    request: Request,
    auth_data=Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    user, current_session = auth_data

    pw_err = validate_password_strength(req.new_password)
    if pw_err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "WEAK_PASSWORD", "message": pw_err}},
        )

    if user.password_hash:
        if not req.current_password or not verify_password(req.current_password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "error": {
                        "code": "INVALID_CURRENT_PASSWORD",
                        "message": "Your current password is incorrect.",
                    }
                },
            )
    elif not is_session_recent(current_session):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": {
                    "code": "REAUTH_REQUIRED",
                    "message": "Please sign in again before setting a password.",
                }
            },
        )

    user.password_hash = hash_password(req.new_password)
    db.commit()

    # Revoke all other sessions
    revoke_all_user_sessions(db, user.id, exclude_session_id=current_session.id)
    log_auth_activity(db, event_type="password_changed", provider="email", user_id=user.id, request=request)
    try:
        send_password_changed_email(db, user.email, user.name)
    except Exception:
        pass
    return MessageResponse(message="Password updated successfully. Other devices have been signed out.")


@router.get("/sessions", response_model=List[SessionItemResponse])
def list_sessions(
    auth_data=Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    user, current_session = auth_data
    now = datetime.now(timezone.utc)
    sessions = (
        db.query(UserSession)
        .filter(
            UserSession.user_id == user.id,
            UserSession.revoked_at.is_(None),
            UserSession.expires_at > now,
            UserSession.auth_scope == "user",
        )
        .order_by(UserSession.created_at.desc())
        .all()
    )
    return [
        SessionItemResponse(
            id=s.id,
            device_label=getattr(s, "device_label", None) or "Unknown device",
            auth_scope=getattr(s, "auth_scope", "user"),
            remember_me=bool(getattr(s, "remember_me", False)),
            is_current=s.id == current_session.id,
            created_at=s.created_at,
            last_active_at=getattr(s, "last_active_at", None),
            expires_at=s.expires_at,
        )
        for s in sessions
    ]


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
def revoke_session(
    session_id: uuid.UUID,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    sess = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == current_user.id)
        .first()
    )
    if not sess:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "SESSION_NOT_FOUND", "message": "Session not found."}},
        )
    sess.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return MessageResponse(message="Session revoked.")


@router.post("/logout-all", response_model=MessageResponse)
def logout_all_devices(
    request: Request,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    count = revoke_all_user_sessions(db, current_user.id, auth_scope="user")
    response.delete_cookie(key=USER_COOKIE_NAME, path="/")
    log_auth_activity(db, event_type="logout_all", provider="email", user_id=current_user.id, request=request)
    return MessageResponse(message=f"Signed out from {count} active session{'s' if count != 1 else ''}.")


@router.delete("/providers/{provider}", response_model=MessageResponse)
def unlink_provider(
    provider: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    provider_clean = provider.strip().lower()
    accounts = (
        db.query(UserAuthAccount)
        .filter(UserAuthAccount.user_id == current_user.id)
        .all()
    )
    target = next((a for a in accounts if a.provider == provider_clean), None)
    if not target:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "PROVIDER_NOT_LINKED", "message": "This provider is not connected."}},
        )

    other_providers = [a for a in accounts if a.provider != provider_clean]
    if not current_user.password_hash and not other_providers:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "LAST_AUTH_METHOD",
                    "message": "Set a password before disconnecting your only sign-in method.",
                }
            },
        )

    db.delete(target)
    db.commit()
    return MessageResponse(message=f"{provider_clean.title()} account disconnected.")


@router.get("/login-activity", response_model=List[LoginActivityResponse])
def get_login_activity(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entries = (
        db.query(AuthLoginActivity)
        .filter(AuthLoginActivity.user_id == current_user.id)
        .order_by(AuthLoginActivity.created_at.desc())
        .limit(20)
        .all()
    )
    return [
        LoginActivityResponse(
            id=e.id,
            provider=e.provider,
            event_type=e.event_type,
            failure_reason=e.failure_reason,
            created_at=e.created_at,
        )
        for e in entries
    ]


@router.delete("/account", response_model=MessageResponse)
def delete_account(
    req: DeleteAccountRequest,
    request: Request,
    response: Response,
    auth_data=Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    verify_csrf_origin(request)
    user, current_session = auth_data

    if req.confirmation.strip().upper() != "DELETE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "CONFIRMATION_REQUIRED",
                    "message": "Type DELETE to confirm account deletion.",
                }
            },
        )

    if user.password_hash:
        if not req.password or not verify_password(req.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "error": {
                        "code": "INVALID_PASSWORD",
                        "message": "Please enter your current password to delete your account.",
                    }
                },
            )
    elif not is_session_recent(current_session):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "error": {
                    "code": "REAUTH_REQUIRED",
                    "message": "Please sign in again before deleting your account.",
                }
            },
        )

    now = datetime.now(timezone.utc)
    orig_email = user.email
    orig_name = user.name
    anonymized_email = f"deleted-{user.id.hex}@deleted.pdfnext.invalid"
    user.email = anonymized_email
    user.name = "Deleted User"
    user.avatar_url = None
    user.password_hash = None
    user.status = "deleted"
    user.deleted_at = now
    user.preferences = {}

    db.query(UserAuthAccount).filter(UserAuthAccount.user_id == user.id).delete()
    db.commit()

    revoke_all_user_sessions(db, user.id)
    log_auth_activity(db, event_type="account_deleted", provider="email", user_id=user.id, request=request)
    try:
        from app.services.email_hub import queue_account_deleted_email
        queue_account_deleted_email(db, orig_email, orig_name, user.id)
    except Exception:
        pass
    response.delete_cookie(key=USER_COOKIE_NAME, path="/")
    return MessageResponse(message="Your account has been permanently deleted.")

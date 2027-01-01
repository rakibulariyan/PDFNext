import os
import secrets
import shutil
import uuid
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from app.core.config import settings
from app.core.security import hash_token
from app.core.auth_security import (
    ADMIN_COOKIE_NAME,
    check_rate_limit,
    create_user_session,
    get_admin_user_and_session,
    get_client_ip_hash,
    hash_password,
    log_auth_activity,
    normalize_email,
    revoke_all_user_sessions,
    validate_password_strength,
    verify_csrf_origin,
    verify_password,
)
from app.db.session import get_db
from app.models.user import User
from app.models.auth_extensions import AuthLoginActivity, PasswordResetToken, UserAuthAccount
from app.models.job import Job
from app.models.tool import Tool
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.models.admin_audit_log import AdminAuditLog
from app.services.auth_emails import (
    send_admin_password_changed_email,
    send_admin_password_reset_email,
)
from app.services.storage import delete_storage_file
from app.core.admin_security import (
    require_admin,
    create_admin_mfa_token,
    verify_admin_mfa_token,
    generate_totp_secret,
    get_totp_uri,
    verify_totp_code,
    log_admin_action,
)
from app.schemas.auth import UserLoginRequest, UserResponse, MessageResponse
from app.schemas.billing import SubscriptionResponse, PaymentResponse
from app.schemas.admin import (
    AdminDashboardStats,
    AdminAuthStatsResponse,
    AdminForgotPasswordRequest,
    AdminMfaChallengeRequest,
    AdminResetPasswordRequest,
    AdminResetTokenValidateRequest,
    AdminResetTokenValidateResponse,
    AdminUserDetailItem,
    UpdateUserRequest,
    UpdateToolRequest,
    ToolResponse,
    TotpSetupResponse,
    TotpVerifyRequest,
    AdminAuditLogResponse,
    DailyMetricPoint,
    ToolUsagePoint,
    AdminAnalyticsResponse,
    AdminSubscriptionItem,
    AdminPaymentItem,
    AdminSystemHealthResponse,
)

router = APIRouter()


@router.post("/auth/login", response_model=UserResponse)
def admin_login(
    req: UserLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Dedicated admin authentication endpoint.
    Issues isolated pdfflow_admin_session cookie with auth_scope='admin',
    or returns an MFA challenge when TOTP 2FA is enabled.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    email_clean = normalize_email(str(req.email))
    check_rate_limit(f"admin_login:{ip_key}", max_requests=8, window_seconds=300)

    user = db.query(User).filter(User.email == email_clean).first()
    if not user or not user.password_hash or getattr(user, "deleted_at", None) is not None:
        log_auth_activity(
            db,
            event_type="admin_login_failed",
            provider="email",
            email=email_clean,
            failure_reason="invalid_credentials",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid administrator credentials."}},
        )

    if user.role != "admin":
        log_auth_activity(
            db,
            event_type="admin_login_failed",
            provider="email",
            user_id=user.id,
            email=email_clean,
            failure_reason="not_admin",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "FORBIDDEN", "message": "Administrative privileges are required to access this portal."}},
        )

    if user.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": {"code": "ACCOUNT_INACTIVE", "message": "This administrator account is suspended."}},
        )

    if not verify_password(req.password, user.password_hash):
        log_auth_activity(
            db,
            event_type="admin_login_failed",
            provider="email",
            user_id=user.id,
            email=email_clean,
            failure_reason="wrong_password",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "INVALID_CREDENTIALS", "message": "Invalid administrator credentials."}},
        )

    # Require TOTP 2FA challenge before granting admin session if enabled
    if bool(user.totp_enabled) and user.totp_secret:
        mfa_token = create_admin_mfa_token(str(user.id))
        log_auth_activity(
            db,
            event_type="admin_2fa_challenge",
            provider="email",
            user_id=user.id,
            email=email_clean,
            request=request,
        )
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={
                "mfa_required": True,
                "mfa_token": mfa_token,
                "message": "Enter the 6-digit verification code from your authenticator app.",
            },
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    create_user_session(db, user.id, request, response, remember_me=False, auth_scope="admin")
    log_auth_activity(
        db,
        event_type="admin_login_success",
        provider="email",
        user_id=user.id,
        email=email_clean,
        request=request,
    )
    return user


@router.post("/auth/2fa/challenge", response_model=UserResponse)
def admin_2fa_challenge(
    req: AdminMfaChallengeRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Completes administrator login by verifying the 6-digit TOTP code against
    a short-lived HMAC-signed MFA challenge token.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"admin_2fa:{ip_key}", max_requests=10, window_seconds=300)

    user_id_str = verify_admin_mfa_token(req.mfa_token)
    if not user_id_str:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": {
                    "code": "MFA_TOKEN_EXPIRED",
                    "message": "Your verification session has expired. Please sign in again.",
                }
            },
        )

    try:
        uid = uuid.UUID(user_id_str)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "MFA_TOKEN_INVALID", "message": "Invalid verification session."}},
        )

    user = db.query(User).filter(User.id == uid).first()
    if (
        not user
        or user.role != "admin"
        or user.status != "active"
        or getattr(user, "deleted_at", None) is not None
        or not user.totp_enabled
        or not user.totp_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "MFA_TOKEN_INVALID", "message": "Invalid verification session."}},
        )

    code_clean = (req.code or "").replace(" ", "").replace("-", "").strip()
    if not verify_totp_code(user.totp_secret, code_clean):
        log_auth_activity(
            db,
            event_type="admin_login_failed",
            provider="totp",
            user_id=user.id,
            email=user.email,
            failure_reason="invalid_2fa_code",
            request=request,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": {
                    "code": "INVALID_2FA_CODE",
                    "message": "Invalid or expired 6-digit verification code.",
                }
            },
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    create_user_session(db, user.id, request, response, remember_me=False, auth_scope="admin")
    log_auth_activity(
        db,
        event_type="admin_login_success",
        provider="totp",
        user_id=user.id,
        email=user.email,
        request=request,
    )
    log_admin_action(
        db=db,
        admin_user=user,
        action="admin_2fa_verified",
        target_entity="user",
        target_id=str(user.id),
        changes={"auth_scope": "admin"},
        request=request,
    )
    return user


@router.post("/auth/forgot-password", response_model=MessageResponse)
def admin_forgot_password(
    req: AdminForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Initiates administrator password recovery.
    Always returns a generic response to prevent administrator account enumeration.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    email_clean = normalize_email(str(req.email))
    check_rate_limit(f"admin_forgot_ip:{ip_key}", max_requests=5, window_seconds=300)
    check_rate_limit(f"admin_forgot_email:{hash_token(email_clean)}", max_requests=3, window_seconds=600)

    generic_msg = (
        "If an active administrator account matches that email address, "
        "a password reset link has been sent."
    )

    user = db.query(User).filter(User.email == email_clean).first()
    if (
        user
        and user.role == "admin"
        and user.status == "active"
        and getattr(user, "deleted_at", None) is None
    ):
        now = datetime.now(timezone.utc)
        # Invalidate any previously issued unused reset tokens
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

        ttl_minutes = min(max(int(getattr(settings, "AUTH_RESET_TOKEN_TTL_MINUTES", 30)), 10), 30)
        raw_token = secrets.token_urlsafe(32)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(minutes=ttl_minutes),
                created_at=now,
            )
        )
        db.commit()

        try:
            send_admin_password_reset_email(db, user.email, user.name, raw_token, ttl_minutes=ttl_minutes)
        except Exception:
            pass

        log_auth_activity(
            db,
            event_type="admin_password_reset_requested",
            provider="email",
            user_id=user.id,
            email=email_clean,
            request=request,
        )
        log_admin_action(
            db=db,
            admin_user=user,
            action="admin_password_reset_requested",
            target_entity="user",
            target_id=str(user.id),
            changes={"expires_in_minutes": ttl_minutes},
            request=request,
        )
    else:
        log_auth_activity(
            db,
            event_type="admin_password_reset_requested",
            provider="email",
            email=email_clean,
            failure_reason="account_not_eligible",
            request=request,
        )

    return MessageResponse(message=generic_msg, status="sent")


@router.post("/auth/reset-password/validate", response_model=AdminResetTokenValidateResponse)
def admin_validate_reset_token(
    req: AdminResetTokenValidateRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Checks whether an administrator reset token is unused, unexpired, and valid."""
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"admin_reset_validate:{ip_key}", max_requests=20, window_seconds=300)

    token_hash = hash_token(req.token.strip())
    record = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )
    if not record:
        return AdminResetTokenValidateResponse(
            valid=False,
            message="This password reset link is invalid or has already been used.",
        )

    now = datetime.now(timezone.utc)
    expires_at = (
        record.expires_at
        if record.expires_at.tzinfo
        else record.expires_at.replace(tzinfo=timezone.utc)
    )
    if expires_at <= now:
        return AdminResetTokenValidateResponse(
            valid=False,
            message="This password reset link has expired. Please request a new one.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if (
        not user
        or user.role != "admin"
        or user.status != "active"
        or getattr(user, "deleted_at", None) is not None
    ):
        return AdminResetTokenValidateResponse(
            valid=False,
            message="This password reset link is no longer valid.",
        )

    return AdminResetTokenValidateResponse(valid=True, message="Reset link is valid.")


@router.post("/auth/reset-password", response_model=MessageResponse)
def admin_reset_password(
    req: AdminResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Completes administrator password recovery.
    Invalidates the reset token, revokes all active sessions, and preserves TOTP 2FA.
    """
    verify_csrf_origin(request)
    ip_key = get_client_ip_hash(request) or "anon"
    check_rate_limit(f"admin_reset_submit:{ip_key}", max_requests=8, window_seconds=300)

    strength_error = validate_password_strength(req.new_password)
    if strength_error:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "WEAK_PASSWORD", "message": strength_error}},
        )

    token_hash = hash_token(req.token.strip())
    record = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )
    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "RESET_TOKEN_INVALID",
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
    if (
        not user
        or user.role != "admin"
        or user.status != "active"
        or getattr(user, "deleted_at", None) is not None
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "RESET_TOKEN_INVALID",
                    "message": "This password reset link is invalid.",
                }
            },
        )

    # Consume token and update password (TOTP secret/enabled are explicitly preserved)
    record.used_at = now
    user.password_hash = hash_password(req.new_password)
    db.commit()

    # Invalidate every active session across all devices and scopes
    revoked_count = revoke_all_user_sessions(db, user.id)

    try:
        send_admin_password_changed_email(db, user.email, user.name)
    except Exception:
        pass

    log_auth_activity(
        db,
        event_type="admin_password_reset_completed",
        provider="email",
        user_id=user.id,
        email=user.email,
        request=request,
    )
    log_admin_action(
        db=db,
        admin_user=user,
        action="admin_password_reset_completed",
        target_entity="user",
        target_id=str(user.id),
        changes={"sessions_revoked": revoked_count, "totp_preserved": bool(user.totp_enabled)},
        request=request,
    )

    return MessageResponse(
        message="Your administrator password has been reset. All previous sessions have been signed out.",
        status="success",
    )


@router.post("/auth/logout", response_model=MessageResponse)
def admin_logout(
    request: Request,
    response: Response,
    auth_data=Depends(get_admin_user_and_session),
    db: Session = Depends(get_db),
):
    """Revokes the isolated admin session cookie."""
    verify_csrf_origin(request)
    _, session = auth_data
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    response.delete_cookie(key=ADMIN_COOKIE_NAME, path="/")
    return MessageResponse(message="Admin signed out successfully")


@router.get("/auth/me", response_model=UserResponse)
def admin_me(admin: User = Depends(require_admin)):
    """Returns the currently authenticated administrator."""
    return admin


@router.get("/users/stats", response_model=AdminAuthStatsResponse)
def get_user_auth_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns aggregated registration, verification, and authentication failure statistics."""
    base_q = db.query(User).filter(User.deleted_at.is_(None))
    total_users = base_q.count()
    email_registrations = base_q.filter(User.auth_provider == "email").count()
    google_registrations = base_q.filter(User.auth_provider == "google").count()
    verified_users = base_q.filter(User.email_verified_at.is_not(None)).count()
    unverified_users = max(0, total_users - verified_users)
    active_users = base_q.filter(User.status == "active").count()
    suspended_users = base_q.filter(User.status == "suspended").count()

    since_24h = datetime.now(timezone.utc) - timedelta(hours=24)
    failed_events = ("login_failed", "admin_login_failed")
    failed_logins_total = (
        db.query(AuthLoginActivity)
        .filter(AuthLoginActivity.event_type.in_(failed_events))
        .count()
    )
    failed_logins_24h = (
        db.query(AuthLoginActivity)
        .filter(
            AuthLoginActivity.event_type.in_(failed_events),
            AuthLoginActivity.created_at >= since_24h,
        )
        .count()
    )

    return AdminAuthStatsResponse(
        total_users=total_users,
        email_registrations=email_registrations,
        google_registrations=google_registrations,
        verified_users=verified_users,
        unverified_users=unverified_users,
        active_users=active_users,
        suspended_users=suspended_users,
        failed_logins_24h=failed_logins_24h,
        failed_logins_total=failed_logins_total,
    )


@router.get("/users/details", response_model=List[AdminUserDetailItem])
def list_users_detailed(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns enriched user directory for administrators without exposing secrets or tokens."""
    users = (
        db.query(User)
        .filter(User.deleted_at.is_(None))
        .order_by(User.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    if not users:
        return []

    user_ids = [u.id for u in users]
    job_counts = dict(
        db.query(Job.user_id, func.count(Job.id))
        .filter(Job.user_id.in_(user_ids))
        .group_by(Job.user_id)
        .all()
    )
    active_subs = {
        s.user_id: s.status
        for s in db.query(Subscription)
        .filter(Subscription.user_id.in_(user_ids), Subscription.status == "active")
        .all()
    }

    return [
        AdminUserDetailItem(
            id=u.id,
            email=u.email,
            name=u.name,
            avatar_url=getattr(u, "avatar_url", None),
            auth_provider=u.auth_provider,
            email_verified=u.email_verified_at is not None,
            role=u.role,
            status=u.status,
            totp_enabled=bool(u.totp_enabled),
            subscription_status=active_subs.get(u.id, "free"),
            jobs_count=int(job_counts.get(u.id, 0)),
            last_login_at=getattr(u, "last_login_at", None),
            created_at=u.created_at,
        )
        for u in users
    ]


@router.post("/users/{user_id}/revoke-sessions", response_model=MessageResponse)
def admin_revoke_user_sessions(
    user_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Revokes all active sessions for the specified user and logs the admin action."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "USER_NOT_FOUND", "message": "User not found."}},
        )
    revoked_count = revoke_all_user_sessions(db, user.id)
    log_admin_action(
        db=db,
        admin_user=admin,
        action="revoke_user_sessions",
        target_entity="user",
        target_id=str(user.id),
        changes={"revoked_sessions": revoked_count},
        request=request,
    )
    return MessageResponse(
        message=f"Revoked {revoked_count} active session{'s' if revoked_count != 1 else ''} for {user.email}."
    )

@router.get("/dashboard", response_model=AdminDashboardStats)
def get_dashboard_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Returns high-level system dashboard analytics. Enforces server-side admin check.
    """
    total_users = db.query(User).count()
    active_subs = db.query(Subscription).filter(Subscription.status == "active").count()
    total_jobs = db.query(Job).count()
    completed_jobs = db.query(Job).filter(Job.status == "completed").count()
    failed_jobs = db.query(Job).filter(Job.status == "failed").count()

    rev_result = db.query(func.coalesce(func.sum(Payment.amount_minor), 0)).filter(Payment.status == "captured").scalar()
    total_revenue_minor = int(rev_result or 0)

    return AdminDashboardStats(
        total_users=total_users,
        active_subscriptions=active_subs,
        total_jobs=total_jobs,
        completed_jobs=completed_jobs,
        failed_jobs=failed_jobs,
        total_revenue_minor=total_revenue_minor,
        currency="INR",
    )

@router.post("/2fa/setup", response_model=TotpSetupResponse)
def setup_2fa(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Generates a new TOTP secret for the admin and returns the provisioning URI.
    """
    secret = generate_totp_secret()
    admin.totp_secret = secret
    db.commit()

    return TotpSetupResponse(
        secret=secret,
        provisioning_uri=get_totp_uri(secret, admin.email),
    )

@router.post("/2fa/verify")
def verify_2fa(
    req: TotpVerifyRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Verifies code and activates TOTP 2FA on the admin account.
    """
    if not admin.totp_secret:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "2FA_NOT_INITIALIZED", "message": "2FA setup has not been initialized."}},
        )

    if not verify_totp_code(admin.totp_secret, req.code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_2FA_CODE", "message": "Invalid authentication code."}},
        )

    admin.totp_enabled = True
    db.commit()

    log_admin_action(
        db=db,
        admin_user=admin,
        action="enable_2fa",
        target_entity="user",
        target_id=str(admin.id),
        changes={"totp_enabled": True},
        request=request,
    )

    return {"status": "success", "message": "Two-factor authentication successfully enabled."}

@router.get("/users", response_model=List[UserResponse])
def list_users(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Lists users in the system.
    """
    return db.query(User).order_by(User.created_at.desc()).offset(skip).limit(limit).all()

@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: uuid.UUID,
    req: UpdateUserRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Updates user status or role and creates an immutable audit log entry.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "USER_NOT_FOUND", "message": "User not found."}},
        )

    changes = {}
    if req.role and req.role in ("user", "admin"):
        changes["role"] = {"old": user.role, "new": req.role}
        user.role = req.role

    if req.status and req.status in ("active", "suspended"):
        changes["status"] = {"old": user.status, "new": req.status}
        user.status = req.status
        if req.status == "suspended":
            revoke_all_user_sessions(db, user.id)
        try:
            from app.services.email_hub import queue_account_status_email
            queue_account_status_email(db, user, req.status)
        except Exception:
            pass

    db.commit()
    db.refresh(user)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="update_user",
        target_entity="user",
        target_id=str(user.id),
        changes=changes,
        request=request,
    )

    return user

@router.get("/jobs")
def list_jobs(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Lists recent processing jobs across all users and guests.
    """
    jobs = db.query(Job).order_by(Job.created_at.desc()).offset(skip).limit(limit).all()
    return [
        {
            "id": str(j.id),
            "tool_slug": j.tool.slug if j.tool else "unknown",
            "user_id": str(j.user_id) if j.user_id else None,
            "guest_session_id": str(j.guest_session_id) if j.guest_session_id else None,
            "status": j.status,
            "progress": j.progress,
            "input_bytes": j.input_bytes,
            "created_at": j.created_at.isoformat(),
        }
        for j in jobs
    ]

@router.post("/jobs/{job_id}/cancel")
def admin_cancel_job(
    job_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Admin-forced job cancellation and immediate file deletion.
    """
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "JOB_NOT_FOUND", "message": "Job not found."}},
        )

    now = datetime.now(timezone.utc)
    for f in job.files:
        if not f.deleted_at:
            delete_storage_file(f.storage_path)
            f.deleted_at = now

    old_status = job.status
    job.status = "cancelled"
    db.commit()

    log_admin_action(
        db=db,
        admin_user=admin,
        action="cancel_job",
        target_entity="job",
        target_id=str(job.id),
        changes={"old_status": old_status, "new_status": "cancelled"},
        request=request,
    )

    return {"status": "success", "message": f"Job {job_id} cancelled and files deleted."}

def ensure_default_tools(db: Session):
    default_tools = [
        Tool(slug="merge-pdf", name="Merge PDF", category="Organize", processing_mode="browser", enabled=True, max_file_mb=100, max_files=20, timeout_seconds=60),
        Tool(slug="split-pdf", name="Split PDF", category="Organize", processing_mode="browser", enabled=True, max_file_mb=100, max_files=1, timeout_seconds=60),
        Tool(slug="png-to-pdf", name="PNG to PDF", category="Convert", processing_mode="browser", enabled=True, max_file_mb=30, max_files=30, timeout_seconds=60),
        Tool(slug="jpg-to-pdf", name="JPG to PDF", category="Convert", processing_mode="browser", enabled=True, max_file_mb=30, max_files=30, timeout_seconds=60),
        Tool(slug="word-to-pdf", name="Word to PDF", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="powerpoint-to-pdf", name="PowerPoint to PDF", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="excel-to-pdf", name="Excel to PDF", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="html-to-pdf", name="HTML to PDF", category="Convert", processing_mode="server", enabled=True, max_file_mb=20, max_files=1, timeout_seconds=120),
        Tool(slug="pdf-to-jpg", name="PDF to JPG", category="Convert", processing_mode="browser", enabled=True, max_file_mb=50, max_files=1, timeout_seconds=60),
        Tool(slug="pdf-to-png", name="PDF to PNG", category="Convert", processing_mode="browser", enabled=True, max_file_mb=50, max_files=1, timeout_seconds=60),
        Tool(slug="pdf-to-word", name="PDF to Word", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="pdf-to-powerpoint", name="PDF to PowerPoint", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="pdf-to-excel", name="PDF to Excel", category="Convert", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="compress-pdf", name="Compress PDF", category="Optimize", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="repair-pdf", name="Repair PDF", category="Optimize", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="ocr-pdf", name="OCR PDF", category="Optimize", processing_mode="browser", enabled=True, max_file_mb=50, max_files=1, timeout_seconds=120),
        Tool(slug="protect-pdf", name="Protect PDF", category="Security", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
        Tool(slug="unlock-pdf", name="Unlock PDF", category="Security", processing_mode="server", enabled=True, max_file_mb=40, max_files=1, timeout_seconds=120),
    ]
    existing_slugs = {row[0] for row in db.query(Tool.slug).all()}
    missing = [t for t in default_tools if t.slug not in existing_slugs]
    if missing:
        db.add_all(missing)
        db.commit()

@router.get("/tools", response_model=List[ToolResponse])
def list_tools(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Lists all tools and current configurations.
    """
    ensure_default_tools(db)
    return db.query(Tool).order_by(Tool.name.asc()).all()

@router.patch("/tools/{tool_id}", response_model=ToolResponse)
def update_tool(
    tool_id: uuid.UUID,
    req: UpdateToolRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Updates tool limits or operational status with audit logging.
    """
    tool = db.query(Tool).filter(Tool.id == tool_id).first()
    if not tool:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "TOOL_NOT_FOUND", "message": "Tool not found."}},
        )

    changes = {}
    if req.enabled is not None:
        changes["enabled"] = {"old": tool.enabled, "new": req.enabled}
        tool.enabled = req.enabled
    if req.max_file_mb is not None:
        changes["max_file_mb"] = {"old": tool.max_file_mb, "new": req.max_file_mb}
        tool.max_file_mb = req.max_file_mb
    if req.timeout_seconds is not None:
        changes["timeout_seconds"] = {"old": tool.timeout_seconds, "new": req.timeout_seconds}
        tool.timeout_seconds = req.timeout_seconds

    db.commit()
    db.refresh(tool)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="update_tool",
        target_entity="tool",
        target_id=str(tool.id),
        changes=changes,
        request=request,
    )

    return tool

@router.get("/audit-logs", response_model=List[AdminAuditLogResponse])
def get_audit_logs(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Returns immutable audit logs of all admin actions.
    """
    return (
        db.query(AdminAuditLog)
        .order_by(AdminAuditLog.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@router.get("/analytics", response_model=AdminAnalyticsResponse)
def get_admin_analytics(
    days: int = 14,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Returns real-time PostgreSQL aggregations for jobs, tools, and revenue over the last N days.
    """
    safe_days = max(7, min(days, 90))
    now = datetime.now(timezone.utc)
    start_dt = (now - timedelta(days=safe_days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)

    daily_map: dict[str, DailyMetricPoint] = {}
    for i in range(safe_days):
        d = (start_dt + timedelta(days=i)).strftime("%Y-%m-%d")
        daily_map[d] = DailyMetricPoint(date=d)

    recent_jobs = db.query(Job).filter(Job.created_at >= start_dt).all()
    for job in recent_jobs:
        if job.created_at:
            key = job.created_at.strftime("%Y-%m-%d")
            if key in daily_map:
                daily_map[key].total_jobs += 1
                if job.status == "completed":
                    daily_map[key].completed_jobs += 1
                elif job.status == "failed":
                    daily_map[key].failed_jobs += 1

    recent_payments = (
        db.query(Payment)
        .filter(Payment.created_at >= start_dt, Payment.status == "captured")
        .all()
    )
    for p in recent_payments:
        if p.created_at:
            key = p.created_at.strftime("%Y-%m-%d")
            if key in daily_map:
                daily_map[key].revenue_minor += int(p.amount_minor or 0)

    status_rows = db.query(Job.status, func.count(Job.id)).group_by(Job.status).all()
    status_breakdown = {row[0]: int(row[1]) for row in status_rows}

    tool_rows = (
        db.query(Tool.slug, Tool.name, func.count(Job.id))
        .join(Job, Job.tool_id == Tool.id)
        .group_by(Tool.slug, Tool.name)
        .order_by(func.count(Job.id).desc())
        .limit(8)
        .all()
    )
    top_tools = [
        ToolUsagePoint(tool_slug=row[0], tool_name=row[1], count=int(row[2]))
        for row in tool_rows
    ]

    return AdminAnalyticsResponse(
        daily_metrics=list(daily_map.values()),
        top_tools=top_tools,
        status_breakdown=status_breakdown,
    )


@router.get("/subscriptions", response_model=List[AdminSubscriptionItem])
def list_admin_subscriptions(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Lists subscriptions with user email and plan metadata from PostgreSQL.
    """
    rows = (
        db.query(Subscription, User.email, Plan)
        .join(User, Subscription.user_id == User.id)
        .join(Plan, Subscription.plan_id == Plan.id)
        .order_by(Subscription.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [
        AdminSubscriptionItem(
            id=sub.id,
            user_id=sub.user_id,
            user_email=email,
            plan_code=plan.code,
            plan_name=plan.name,
            amount_minor=plan.amount_minor,
            currency=plan.currency,
            provider=sub.provider,
            provider_subscription_id=sub.provider_subscription_id,
            status=sub.status,
            cancel_at_period_end=sub.cancel_at_period_end,
            current_period_end=sub.current_period_end,
            created_at=sub.created_at,
        )
        for sub, email, plan in rows
    ]


@router.get("/payments", response_model=List[AdminPaymentItem])
def list_admin_payments(
    skip: int = 0,
    limit: int = 50,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Lists payment transactions with user email from PostgreSQL.
    """
    rows = (
        db.query(Payment, User.email)
        .join(User, Payment.user_id == User.id)
        .order_by(Payment.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return [
        AdminPaymentItem(
            id=p.id,
            user_id=p.user_id,
            user_email=email,
            provider=p.provider,
            provider_payment_id=p.provider_payment_id,
            amount_minor=p.amount_minor,
            currency=p.currency,
            status=p.status,
            invoice_number=p.invoice_number,
            created_at=p.created_at,
        )
        for p, email in rows
    ]


@router.get("/system-health", response_model=AdminSystemHealthResponse)
def get_admin_system_health(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """
    Checks live database, Redis queue, and temporary storage health without exposing secrets or paths.
    """
    db_status = "healthy"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unhealthy"

    redis_status = "unavailable"
    try:
        from app.queue.redis import redis_conn
        if redis_conn.ping():
            redis_status = "healthy"
    except Exception:
        redis_status = "unavailable"

    storage_status = "healthy"
    storage_free_mb = None
    storage_total_mb = None
    try:
        storage_dir = getattr(settings, "STORAGE_TMP_DIR", None) or os.path.join(os.getcwd(), "storage", "tmp")
        os.makedirs(storage_dir, exist_ok=True)
        usage = shutil.disk_usage(storage_dir)
        storage_free_mb = int(usage.free // (1024 * 1024))
        storage_total_mb = int(usage.total // (1024 * 1024))
        if not os.access(storage_dir, os.W_OK):
            storage_status = "read_only"
    except Exception:
        storage_status = "unhealthy"

    return AdminSystemHealthResponse(
        api_status="healthy",
        database_status=db_status,
        redis_status=redis_status,
        storage_status=storage_status,
        storage_free_mb=storage_free_mb,
        storage_total_mb=storage_total_mb,
        environment=settings.ENVIRONMENT,
        version=settings.VERSION,
        checked_at=datetime.now(timezone.utc),
    )

import uuid
from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.db.session import get_db
from app.models.user import User
from app.models.job import Job
from app.models.tool import Tool
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.models.admin_audit_log import AdminAuditLog
from app.services.storage import delete_storage_file
from app.core.admin_security import (
    require_admin,
    generate_totp_secret,
    get_totp_uri,
    verify_totp_code,
    log_admin_action,
)
from app.schemas.auth import UserResponse
from app.schemas.billing import SubscriptionResponse, PaymentResponse
from app.schemas.admin import (
    AdminDashboardStats,
    UpdateUserRequest,
    UpdateToolRequest,
    ToolResponse,
    TotpSetupResponse,
    TotpVerifyRequest,
    AdminAuditLogResponse,
)

router = APIRouter()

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

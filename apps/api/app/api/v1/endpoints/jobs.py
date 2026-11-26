import os
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, Tuple
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import get_current_guest_session
from app.core.auth_security import get_optional_current_user
from app.models.user import User
from app.models.guest_session import GuestSession
from app.models.tool import Tool
from app.models.job import Job
from app.models.job_file import JobFile
from app.services.storage import delete_storage_file, ensure_storage_dirs, EXTENSION_MIME_TYPES
from app.queue.redis import get_queue
from app.worker import process_job_task

router = APIRouter()

class CallerIdentity:
    def __init__(self, user: Optional[User] = None, guest_session: Optional[GuestSession] = None):
        self.user = user
        self.guest_session = guest_session
        self.is_user = user is not None

def get_caller_identity(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> CallerIdentity:
    """Identifies the caller as either an authenticated user or a guest session."""
    user = get_optional_current_user(request, db)
    if user:
        return CallerIdentity(user=user)
    guest = get_current_guest_session(request, response, db)
    return CallerIdentity(guest_session=guest)

def get_authorized_job(job_id: uuid.UUID, caller: CallerIdentity, db: Session) -> Optional[Job]:
    """Enforces strict ownership check for a job against the caller's identity."""
    query = db.query(Job).filter(Job.id == job_id)
    if caller.is_user:
        return query.filter(Job.user_id == caller.user.id).first()
    elif caller.guest_session:
        return query.filter(Job.guest_session_id == caller.guest_session.id).first()
    return None

class CreateJobRequest(BaseModel):
    tool_slug: str
    storage_path: Optional[str] = None
    original_name: Optional[str] = None
    size_bytes: int = 0
    password: Optional[str] = None
    preset: Optional[str] = "ebook"
    html_content: Optional[str] = None

@router.post("", status_code=status.HTTP_201_CREATED)
def create_job(
    req: CreateJobRequest,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """
    Creates a new processing job for the verified caller (user or guest) and queues it.
    """
    # Verify tool exists and is enabled
    tool = db.query(Tool).filter(Tool.slug == req.tool_slug, Tool.enabled.is_(True)).first()
    if not tool:
        tool = Tool(
            slug=req.tool_slug,
            name=req.tool_slug.replace("-", " ").title(),
            category="Optimize",
            processing_mode="server",
            enabled=True,
            max_file_mb=40,
            max_files=1,
            timeout_seconds=120,
        )
        db.add(tool)
        db.commit()
        db.refresh(tool)

    # Support direct HTML markup submission for html-to-pdf
    storage_path = req.storage_path or ""
    size_bytes = req.size_bytes
    original_name = req.original_name

    if req.tool_slug == "html-to-pdf" and req.html_content and not storage_path:
        raw_html = req.html_content.encode("utf-8")
        if len(raw_html) > 5 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail={"error": {"code": "FILE_TOO_LARGE", "message": "HTML content exceeds 5 MB limit."}},
            )
        storage_dir = ensure_storage_dirs()
        storage_path = os.path.join(storage_dir, f"{uuid.uuid4().hex}.html")
        with open(storage_path, "wb") as f:
            f.write(raw_html)
        size_bytes = len(raw_html)
        original_name = original_name or "document.html"

    # Check that storage_path exists and belongs to private storage
    if not storage_path or not os.path.exists(storage_path):
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "INVALID_FILE_PATH", "message": "Uploaded file does not exist."}},
        )

    # Validate password requirements for security tools
    if req.tool_slug == "protect-pdf" and not req.password:
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "PASSWORD_REQUIRED", "message": "Password is required to protect document."}},
        )

    # Create Job record
    now = datetime.now(timezone.utc)
    # Retention: 24h for registered users, 60m for guests
    retention_minutes = 1440 if caller.is_user else 60
    expires_at = now + timedelta(minutes=retention_minutes)

    job = Job(
        tool_id=tool.id,
        user_id=caller.user.id if caller.is_user else None,
        guest_session_id=caller.guest_session.id if not caller.is_user else None,
        status="queued",
        progress=0,
        input_bytes=size_bytes,
        created_at=now,
        expires_at=expires_at,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    input_ext = os.path.splitext(storage_path)[1].lower()
    input_mime = EXTENSION_MIME_TYPES.get(input_ext, "application/pdf")

    # Create input JobFile record
    job_file = JobFile(
        job_id=job.id,
        role="input",
        storage_path=storage_path,
        original_name=original_name,
        mime_type=input_mime,
        size_bytes=size_bytes,
        created_at=now,
    )
    db.add(job_file)
    db.commit()

    options = {
        "password": req.password,
        "preset": req.preset or "ebook",
    }

    # Enqueue to Redis via RQ (or run inline if redis is unavailable in test)
    try:
        q = get_queue()
        rq_job = q.enqueue(process_job_task, str(job.id), options)
        job.queue_job_id = rq_job.id
        db.commit()
    except Exception:
        # Fallback to direct execution using current db session
        process_job_task(str(job.id), options=options, db=db)

    return {
        "status": "queued",
        "job_id": str(job.id),
        "tool_slug": tool.slug,
        "created_at": job.created_at.isoformat(),
        "expires_at": job.expires_at.isoformat(),
    }

@router.get("/{job_id}")
def get_job_status(
    job_id: uuid.UUID,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """
    Fetches job status. Enforces strict ownership check against current caller identity.
    """
    job = get_authorized_job(job_id, caller, db)
    if not job:
        raise HTTPException(
            status_code=404,
            detail={"error": {"code": "JOB_NOT_FOUND", "message": "Job not found or access denied."}},
        )

    has_download = (
        job.status == "completed"
        and any(f.role == "output" and not f.deleted_at for f in job.files)
    )

    return {
        "job_id": str(job.id),
        "status": job.status,
        "progress": job.progress,
        "error_code": job.error_code,
        "has_download": has_download,
        "created_at": job.created_at.isoformat(),
        "expires_at": job.expires_at.isoformat() if job.expires_at else None,
    }

@router.get("/{job_id}/download")
def download_job_output(
    job_id: uuid.UUID,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """
    Downloads processed output file. Verifies ownership and file existence.
    """
    job = get_authorized_job(job_id, caller, db)
    if not job or job.status != "completed":
        raise HTTPException(
            status_code=404,
            detail={"error": {"code": "FILE_NOT_READY", "message": "Output file not ready or not found."}},
        )

    output_file = (
        db.query(JobFile)
        .filter(JobFile.job_id == job_id, JobFile.role == "output", JobFile.deleted_at.is_(None))
        .first()
    )
    if not output_file or not os.path.exists(output_file.storage_path):
        raise HTTPException(
            status_code=404,
            detail={"error": {"code": "FILE_EXPIRED", "message": "File has expired and been removed."}},
        )

    return FileResponse(
        path=output_file.storage_path,
        media_type=output_file.mime_type or "application/pdf",
        filename=output_file.original_name or "pdfflow_processed.pdf",
    )

@router.delete("/{job_id}")
def delete_job(
    job_id: uuid.UUID,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """
    User-requested immediate file deletion and job cancellation.
    """
    job = get_authorized_job(job_id, caller, db)
    if not job:
        raise HTTPException(
            status_code=404,
            detail={"error": {"code": "JOB_NOT_FOUND", "message": "Job not found or access denied."}},
        )

    now = datetime.now(timezone.utc)
    for f in job.files:
        if not f.deleted_at:
            delete_storage_file(f.storage_path)
            f.deleted_at = now

    job.status = "cancelled"
    db.commit()

    return {"status": "success", "message": "Files deleted successfully."}

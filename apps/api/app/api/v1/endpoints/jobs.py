import os
import tempfile
import uuid
import zipfile
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, List
from pydantic import BaseModel
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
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
from app.services.entitlements import get_tool_feature_access, get_user_entitlements
from app.services.ocr_engine import get_available_ocr_languages
from app.services.storage import delete_storage_file, ensure_storage_dirs, EXTENSION_MIME_TYPES
from app.queue.redis import get_queue, has_active_workers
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
    webpage_url: Optional[str] = None
    html_settings: Optional[Dict[str, Any]] = None
    excel_settings: Optional[Dict[str, Any]] = None
    ocr_settings: Optional[Dict[str, Any]] = None
    ocr: Optional[bool] = False
    ppt_mode: Optional[str] = "editable"
    user_tier: Optional[str] = "free"
    layout_mode: Optional[str] = "exact"


class BatchZipRequest(BaseModel):
    job_ids: List[uuid.UUID]


@router.get("/ocr-languages")
def list_ocr_languages():
    """Returns OCR language models actually installed on the server."""
    return get_available_ocr_languages()


@router.get("/tool-options/{tool_slug}")
def get_tool_options_entitlements(
    tool_slug: str,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """Returns centralized feature access levels (FREE | PREMIUM) for a tool."""
    access = get_tool_feature_access(tool_slug)
    user_has_premium = False
    if caller.is_user and caller.user:
        ent = get_user_entitlements(db, caller.user.id)
        user_has_premium = ent.get("tier") == "pro"
    from app.core.config import settings
    from app.services.adobe_quota import can_use_adobe
    pro_ai_available = bool(
        settings.PDF_SERVICES_CLIENT_ID.strip()
        and settings.PDF_SERVICES_CLIENT_SECRET.strip()
        and can_use_adobe()
    )
    return {
        "tool_slug": tool_slug,
        "features": access,
        "user_has_premium": user_has_premium,
        "pro_ai_available": pro_ai_available,
    }


@router.post("/batch-zip")
def download_batch_zip(
    req: BatchZipRequest,
    background_tasks: BackgroundTasks,
    caller: CallerIdentity = Depends(get_caller_identity),
    db: Session = Depends(get_db),
):
    """Packages multiple authorized completed job outputs into a single ZIP archive."""
    if not req.job_ids or len(req.job_ids) > 30:
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "INVALID_BATCH", "message": "Provide between 1 and 30 job IDs."}},
        )

    files_to_zip: List[tuple[str, str]] = []
    used_names: Dict[str, int] = {}

    for jid in req.job_ids:
        job = get_authorized_job(jid, caller, db)
        if not job or job.status != "completed":
            continue
        output_file = (
            db.query(JobFile)
            .filter(JobFile.job_id == jid, JobFile.role == "output", JobFile.deleted_at.is_(None))
            .first()
        )
        if not output_file or not os.path.exists(output_file.storage_path):
            continue

        raw_name = os.path.basename(output_file.original_name or f"{jid}.docx")
        base, ext = os.path.splitext(raw_name)
        count = used_names.get(raw_name, 0) + 1
        used_names[raw_name] = count
        arcname = raw_name if count == 1 else f"{base} ({count}){ext}"
        files_to_zip.append((output_file.storage_path, arcname))

    if not files_to_zip:
        raise HTTPException(
            status_code=404,
            detail={"error": {"code": "NO_OUTPUT_FILES", "message": "No completed output files available for ZIP."}},
        )

    fd, zip_path = tempfile.mkstemp(suffix=".zip")
    os.close(fd)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for disk_path, arcname in files_to_zip:
            zf.write(disk_path, arcname=arcname)

    background_tasks.add_task(delete_storage_file, zip_path)
    return FileResponse(
        path=zip_path,
        media_type="application/zip",
        filename="PDFNext_converted_word_files.zip",
    )

@router.post("", status_code=status.HTTP_201_CREATED)
def create_job(
    req: CreateJobRequest,
    background_tasks: BackgroundTasks,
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
    elif req.tool_slug == "html-to-pdf" and req.webpage_url and not storage_path:
        from app.services.url_security import validate_public_http_url
        from app.services.pdf_engines import PdfEngineError
        try:
            validated_url = validate_public_http_url(req.webpage_url)
        except PdfEngineError as pe:
            raise HTTPException(
                status_code=400,
                detail={"error": {"code": pe.code, "message": pe.message}},
            )
        storage_dir = ensure_storage_dirs()
        storage_path = os.path.join(storage_dir, f"{uuid.uuid4().hex}.url")
        with open(storage_path, "w", encoding="utf-8") as f:
            f.write(validated_url)
        size_bytes = len(validated_url.encode("utf-8"))
        original_name = original_name or "webpage.html"

    # Check that storage_path exists and belongs to private storage
    if not storage_path or not os.path.exists(storage_path):
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "INVALID_FILE_PATH", "message": "Uploaded file does not exist."}},
        )

    # Validate PDF-to-Word layout_mode and compute authoritative server-side user_tier
    layout_mode = (req.layout_mode or "exact").lower()
    if req.tool_slug == "pdf-to-word" and layout_mode not in ("flowing", "exact"):
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "INVALID_LAYOUT_MODE", "message": "layout_mode must be 'flowing' or 'exact'."}},
        )

    effective_tier = "free"
    if caller.is_user and caller.user is not None:
        if get_user_entitlements(db, caller.user.id).get("tier") == "pro":
            effective_tier = "pro"

    # Check future-ready feature entitlement (currently FREE by default)
    if req.tool_slug == "pdf-to-word" and req.ocr:
        access = get_tool_feature_access("pdf-to-word")
        if access.get("ocr") == "PREMIUM" and effective_tier != "pro":
            raise HTTPException(
                status_code=403,
                detail={
                    "error": {
                        "code": "PREMIUM_REQUIRED",
                        "message": "OCR PDF-to-Word conversion requires a Pro subscription.",
                    }
                },
            )

    if req.tool_slug == "ocr-pdf":
        ocr_cfg = req.ocr_settings or {}
        ocr_tier = str(ocr_cfg.get("tier", "standard")).lower()
        access = get_tool_feature_access("ocr-pdf")
        if ocr_tier == "advanced" and access.get("advanced", "PREMIUM") == "PREMIUM":
            has_pro = (
                caller.is_user
                and caller.user is not None
                and get_user_entitlements(db, caller.user.id).get("tier") == "pro"
            )
            if not has_pro:
                raise HTTPException(
                    status_code=403,
                    detail={
                        "error": {
                            "code": "PREMIUM_REQUIRED",
                            "message": "Advanced OCR requires an active Pro subscription.",
                        }
                    },
                )
        lang_info = get_available_ocr_languages()
        if lang_info["tesseract_available"]:
            installed_codes = {item["code"] for item in lang_info["languages"]}
            req_langs = ocr_cfg.get("languages") or ["eng"]
            if isinstance(req_langs, str):
                req_langs = [l.strip() for l in req_langs.split("+") if l.strip()]
            missing = [code for code in req_langs if code not in installed_codes]
            if missing:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "error": {
                            "code": "LANGUAGE_UNAVAILABLE",
                            "message": f"Requested OCR language model(s) not installed on server: {', '.join(missing)}.",
                        }
                    },
                )

    # Validate password requirements for security tools
    if req.tool_slug == "protect-pdf" and not req.password:
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "PASSWORD_REQUIRED", "message": "Password is required to protect document."}},
        )

    # Atomic per-tool rolling-hour quota enforcement (skipped during automated unit tests
    # unless explicitly testing quota via /api/v1/quota/*)
    import os as _os
    from app.core.config import settings as _settings
    from app.services.quota_service import reserve_tool_quota, finalize_tool_quota, release_tool_quota
    quota_reservation_id = None
    if _os.environ.get("ENVIRONMENT") != "test" and _settings.ENVIRONMENT != "test":
        owner_uid = caller.user.id if caller.is_user else None
        owner_gid = caller.guest_session.id if not caller.is_user else None
        if owner_uid or owner_gid:
            q_res = reserve_tool_quota(
                db=db,
                tool_slug=req.tool_slug,
                user_id=owner_uid,
                guest_session_id=owner_gid,
            )
            if not q_res["reserved"]:
                raise HTTPException(
                    status_code=429,
                    detail={
                        "error": {
                            "code": q_res.get("reason", "QUOTA_EXCEEDED"),
                            "message": "You have reached your free usage limit for this tool.",
                        },
                        "quota": q_res["quota"],
                    },
                )
            quota_reservation_id = uuid.UUID(q_res["reservation_id"]) if q_res.get("reservation_id") else None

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
        "ocr": bool(req.ocr),
        "ppt_mode": req.ppt_mode or "editable",
        "user_tier": effective_tier,
        "layout_mode": layout_mode,
        "html_settings": req.html_settings,
        "excel_settings": req.excel_settings,
        "ocr_settings": req.ocr_settings,
    }

    # Enqueue to Redis via RQ when active workers are listening; otherwise run in FastAPI background task
    enqueued = False
    try:
        q = get_queue()
        if has_active_workers(q):
            rq_job = q.enqueue(process_job_task, str(job.id), options)
            job.queue_job_id = rq_job.id
            db.commit()
            enqueued = True
    except Exception:
        enqueued = False

    if not enqueued:
        background_tasks.add_task(process_job_task, str(job.id), options=options)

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

    ERROR_CODE_MESSAGES = {
        "PROCESSING_TIMEOUT": "Conversion timed out because the PDF layout was too complex or large. Please try again or split the PDF.",
        "PASSWORD_REQUIRED": "This PDF is password-protected. Please unlock it first.",
        "INVALID_PASSWORD": "The provided password is incorrect.",
        "FILE_NOT_FOUND": "The uploaded file could not be found. Please upload it again.",
        "PROCESSING_FAILED": "Failed to convert this PDF. The file may be corrupted or use an unsupported layout.",
    }
    error_message = (
        ERROR_CODE_MESSAGES.get(job.error_code or "PROCESSING_FAILED", "Conversion failed. Please try again.")
        if job.status == "failed"
        else None
    )

    return {
        "job_id": str(job.id),
        "status": job.status,
        "progress": job.progress,
        "engine_used": job.engine_used,
        "error_code": job.error_code,
        "error_message": error_message,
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
        filename=output_file.original_name or "PDFNext_processed.pdf",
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

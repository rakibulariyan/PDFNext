import os
import uuid
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Tuple, Optional, Set
from fastapi import UploadFile, HTTPException
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.job import Job
from app.models.job_file import JobFile

PDF_MAGIC_BYTES = b"%PDF-"
ZIP_MAGIC_PREFIXES = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")
OLE2_MAGIC_BYTES = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"

EXTENSION_MIME_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".ppt": "application/vnd.ms-powerpoint",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xls": "application/vnd.ms-excel",
    ".csv": "text/csv",
    ".html": "text/html",
    ".htm": "text/html",
    ".zip": "application/zip",
}

def ensure_storage_dirs() -> str:
    """Ensures private temporary storage directory exists with proper permissions."""
    base_dir = os.path.abspath(settings.STORAGE_ROOT)
    os.makedirs(base_dir, exist_ok=True)
    return base_dir

def validate_pdf_magic_bytes(header: bytes, allow_offset: bool = False) -> bool:
    """Verifies that the file starts with %PDF- (or contains it near the start when repairing)."""
    if header.startswith(PDF_MAGIC_BYTES):
        return True
    if allow_offset:
        return PDF_MAGIC_BYTES in header[:4096]
    return False

def validate_file_magic_bytes(header: bytes, extension: str, allow_offset_pdf: bool = False) -> bool:
    """Validates file signature/magic bytes against the expected extension."""
    ext = extension.lower()
    if ext == ".pdf":
        return validate_pdf_magic_bytes(header, allow_offset=allow_offset_pdf)
    if ext in (".docx", ".pptx", ".xlsx", ".zip"):
        return header.startswith(ZIP_MAGIC_PREFIXES)
    if ext in (".doc", ".ppt", ".xls"):
        return header.startswith(OLE2_MAGIC_BYTES) or (ext == ".doc" and header.lstrip().startswith(b"{\\rtf"))
    if ext in (".html", ".htm", ".csv"):
        if b"\x00" in header:
            return False
        try:
            header.decode("utf-8", errors="strict")
            return True
        except UnicodeDecodeError:
            # Allow partial multi-byte UTF-8 sequence at chunk boundary or CP1252 CSV
            try:
                header[:-4].decode("utf-8", errors="strict")
                return True
            except UnicodeDecodeError:
                if ext == ".csv":
                    try:
                        header.decode("cp1252", errors="strict")
                        return True
                    except UnicodeDecodeError:
                        return False
                return False
    return False

async def save_upload_stream(
    upload_file: UploadFile,
    max_bytes: int = 50 * 1024 * 1024,
    allowed_extensions: Optional[Set[str]] = None,
    allow_offset_pdf: bool = False,
) -> Tuple[str, int, str]:
    """
    Streams an incoming uploaded file to private storage outside the web root.
    Validates magic bytes and enforces size limits.
    Returns: (absolute_storage_path, size_bytes, sha256_hash)
    """
    allowed = allowed_extensions or {".pdf"}
    ext = os.path.splitext(upload_file.filename or "")[1].lower()
    if ext not in allowed:
        ext = next(iter(allowed))

    storage_dir = ensure_storage_dirs()
    file_uuid = uuid.uuid4().hex
    target_path = os.path.join(storage_dir, f"{file_uuid}{ext}")

    hasher = hashlib.sha256()
    total_bytes = 0
    header_checked = False

    try:
        with open(target_path, "wb") as f:
            while chunk := await upload_file.read(64 * 1024): # 64KB chunks
                if not header_checked:
                    if not validate_file_magic_bytes(chunk, ext, allow_offset_pdf=allow_offset_pdf):
                        raise HTTPException(
                            status_code=400,
                            detail={
                                "error": {
                                    "code": "INVALID_FILE_SIGNATURE",
                                    "message": f"File signature does not match expected {ext} format.",
                                }
                            },
                        )
                    header_checked = True

                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail={
                            "error": {
                                "code": "FILE_TOO_LARGE",
                                "message": f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
                            }
                        },
                    )

                hasher.update(chunk)
                f.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=400,
                detail={"error": {"code": "EMPTY_FILE", "message": "Uploaded file is empty."}},
            )

        return target_path, total_bytes, hasher.hexdigest()

    except Exception:
        # Clean up partial file on failure
        if os.path.exists(target_path):
            try:
                os.remove(target_path)
            except OSError:
                pass
        raise

def delete_storage_file(storage_path: str) -> bool:
    """Deletes a file from private storage safely."""
    if storage_path and os.path.exists(storage_path):
        try:
            os.remove(storage_path)
            return True
        except OSError:
            return False
    return False

def clean_expired_jobs_and_files(db: Session, retention_minutes: int = 60) -> int:
    """
    Scans for expired jobs, deletes associated files from disk,
    and updates database records idempotently.
    """
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=retention_minutes)
    all_jobs = db.query(Job).filter(Job.status != "expired").all()

    cleaned_count = 0
    now = datetime.now(timezone.utc)

    for job in all_jobs:
        job_created = (
            job.created_at
            if job.created_at.tzinfo
            else job.created_at.replace(tzinfo=timezone.utc)
        )
        if job_created < cutoff:
            job.status = "expired"
            for job_file in job.files:
                if not job_file.deleted_at:
                    delete_storage_file(job_file.storage_path)
                    job_file.deleted_at = now
                    cleaned_count += 1

    db.commit()
    return cleaned_count

import os
import uuid
import hashlib
from datetime import datetime, timezone, timedelta
from typing import Tuple, BinaryIO
from fastapi import UploadFile, HTTPException
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.job import Job
from app.models.job_file import JobFile

PDF_MAGIC_BYTES = b"%PDF-"

def ensure_storage_dirs() -> str:
    """Ensures private temporary storage directory exists with proper permissions."""
    base_dir = os.path.abspath(settings.STORAGE_ROOT)
    os.makedirs(base_dir, exist_ok=True)
    return base_dir

def validate_pdf_magic_bytes(header: bytes) -> bool:
    """Verifies that the file starts with %PDF-."""
    return header.startswith(PDF_MAGIC_BYTES)

async def save_upload_stream(
    upload_file: UploadFile,
    max_bytes: int = 50 * 1024 * 1024,
) -> Tuple[str, int, str]:
    """
    Streams an incoming uploaded file to private storage outside the web root.
    Validates magic bytes and enforces size limits.
    Returns: (absolute_storage_path, size_bytes, sha256_hash)
    """
    storage_dir = ensure_storage_dirs()
    file_uuid = uuid.uuid4().hex
    target_path = os.path.join(storage_dir, f"{file_uuid}.pdf")

    hasher = hashlib.sha256()
    total_bytes = 0
    header_checked = False

    try:
        with open(target_path, "wb") as f:
            while chunk := await upload_file.read(64 * 1024): # 64KB chunks
                if not header_checked:
                    if not validate_pdf_magic_bytes(chunk):
                        raise HTTPException(
                            status_code=400,
                            detail={
                                "error": {
                                    "code": "INVALID_FILE_SIGNATURE",
                                    "message": "File does not start with standard PDF magic bytes (%PDF-).",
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

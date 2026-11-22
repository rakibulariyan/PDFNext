import os
import uuid
import shutil
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.job import Job
from app.models.job_file import JobFile
from app.services.pdf_engines import (
    compress_pdf,
    protect_pdf,
    unlock_pdf,
    PdfEngineError,
)

def process_job_task(
    job_id_str: str,
    options: Optional[Dict[str, Any]] = None,
    db: Session | None = None,
) -> bool:
    """
    Background worker task executed by RQ worker.
    Executes tool-specific processing engines (compress, protect, unlock).
    """
    options = options or {}
    owns_session = False
    if db is None:
        db = SessionLocal()
        owns_session = True

    try:
        job_id = uuid.UUID(job_id_str)
        job = db.query(Job).filter(Job.id == job_id).first()
        if not job or job.status in ("cancelled", "completed", "expired"):
            return False

        # Mark processing started
        job.status = "processing"
        job.started_at = datetime.now(timezone.utc)
        job.progress = 15
        db.commit()

        # Input file
        input_file = (
            db.query(JobFile)
            .filter(JobFile.job_id == job_id, JobFile.role == "input", JobFile.deleted_at.is_(None))
            .first()
        )
        if not input_file or not os.path.exists(input_file.storage_path):
            job.status = "failed"
            job.error_code = "FILE_NOT_FOUND"
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
            return False

        storage_dir = os.path.dirname(input_file.storage_path)
        output_uuid = uuid.uuid4().hex
        output_path = os.path.join(storage_dir, f"{output_uuid}_processed.pdf")

        job.progress = 40
        db.commit()

        # Execute Engine based on tool slug
        tool_slug = job.tool.slug if job.tool else "compress-pdf"
        output_size = 0

        try:
            if tool_slug == "compress-pdf":
                preset = options.get("preset", "ebook")
                output_size = compress_pdf(input_file.storage_path, output_path, preset=preset)
            elif tool_slug == "protect-pdf":
                password = options.get("password", "")
                output_size = protect_pdf(input_file.storage_path, output_path, password=password)
            elif tool_slug == "unlock-pdf":
                password = options.get("password", "")
                output_size = unlock_pdf(input_file.storage_path, output_path, password=password)
            else:
                shutil.copyfile(input_file.storage_path, output_path)
                output_size = os.path.getsize(output_path)

        except PdfEngineError as pe:
            job.status = "failed"
            job.error_code = pe.code
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
            return False

        # Create output JobFile record
        output_job_file = JobFile(
            job_id=job.id,
            role="output",
            storage_path=output_path,
            original_name=f"{tool_slug}_{input_file.original_name or 'output.pdf'}",
            mime_type="application/pdf",
            size_bytes=output_size,
        )
        db.add(output_job_file)

        # Mark completed
        job.output_bytes = output_size
        job.progress = 100
        job.status = "completed"
        job.finished_at = datetime.now(timezone.utc)
        db.commit()
        return True

    except Exception:
        db.rollback()
        try:
            job = db.query(Job).filter(Job.id == uuid.UUID(job_id_str)).first()
            if job:
                job.status = "failed"
                job.error_code = "PROCESSING_FAILED"
                job.finished_at = datetime.now(timezone.utc)
                db.commit()
        except Exception:
            pass
        return False
    finally:
        if owns_session:
            db.close()

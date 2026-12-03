import logging
import os
import uuid
import shutil
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session
import app.db.session as db_session
from app.models.job import Job
from app.models.job_file import JobFile
from app.services.pdf_engines import (
    compress_pdf,
    protect_pdf,
    unlock_pdf,
    PdfEngineError,
)
from app.services.conversion_engines import (
    word_to_pdf,
    powerpoint_to_pdf,
    excel_to_pdf,
    html_to_pdf,
    url_to_pdf,
    pdf_to_word,
    pdf_to_powerpoint,
    pdf_to_excel,
    repair_pdf,
)
from app.services.ocr_engine import ocr_pdf

logger = logging.getLogger(__name__)

OUTPUT_FORMAT_MAP = {
    "pdf-to-word": (".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    "pdf-to-powerpoint": (".pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    "pdf-to-excel": (".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
}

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
        db = db_session.SessionLocal()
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

        tool_slug = job.tool.slug if job.tool else "compress-pdf"
        out_ext, out_mime = OUTPUT_FORMAT_MAP.get(tool_slug, (".pdf", "application/pdf"))

        storage_dir = os.path.dirname(input_file.storage_path)
        output_uuid = uuid.uuid4().hex
        output_path = os.path.join(storage_dir, f"{output_uuid}_processed{out_ext}")

        job.progress = 20
        db.commit()

        # Execute Engine based on tool slug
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
            elif tool_slug == "word-to-pdf":
                output_size = word_to_pdf(input_file.storage_path, output_path)
            elif tool_slug == "powerpoint-to-pdf":
                output_size = powerpoint_to_pdf(input_file.storage_path, output_path)
            elif tool_slug == "excel-to-pdf":
                output_size = excel_to_pdf(
                    input_file.storage_path,
                    output_path,
                    excel_settings=options.get("excel_settings"),
                )
            elif tool_slug == "html-to-pdf":
                html_settings = options.get("html_settings")
                if input_file.storage_path.lower().endswith(".url"):
                    with open(input_file.storage_path, "r", encoding="utf-8") as uf:
                        target_url = uf.read().strip()
                    output_size = url_to_pdf(target_url, output_path, html_settings=html_settings)
                else:
                    output_size = html_to_pdf(input_file.storage_path, output_path, html_settings=html_settings)
            elif tool_slug == "pdf-to-word":
                use_ocr = bool(options.get("ocr", False))
                user_tier = str(options.get("user_tier", "free"))
                layout_mode = str(options.get("layout_mode", "flowing"))
                timeout_seconds = (
                    int(job.tool.timeout_seconds)
                    if job.tool and job.tool.timeout_seconds
                    else 120
                )
                progress_state = {"pct": 25, "engine": None}
                cancel_event = threading.Event()

                def _on_progress(pct: int) -> None:
                    if pct > progress_state["pct"]:
                        progress_state["pct"] = pct

                def _on_engine(engine_name: str) -> None:
                    progress_state["engine"] = engine_name

                job.progress = 25
                db.commit()

                deadline = time.monotonic() + timeout_seconds
                last_committed_pct = 25
                executor = ThreadPoolExecutor(max_workers=1)
                future = executor.submit(
                    pdf_to_word,
                    input_file.storage_path,
                    output_path,
                    timeout_seconds=timeout_seconds,
                    ocr=use_ocr,
                    user_tier=user_tier,
                    layout_mode=layout_mode,
                    progress_callback=_on_progress,
                    cancel_event=cancel_event,
                    engine_callback=_on_engine,
                )
                try:
                    while True:
                        try:
                            output_size = future.result(timeout=0.5)
                            break
                        except FuturesTimeoutError:
                            current_pct = progress_state["pct"]
                            if current_pct > last_committed_pct:
                                job.progress = min(95, current_pct)
                                db.commit()
                                last_committed_pct = current_pct
                            if time.monotonic() > deadline:
                                cancel_event.set()
                                raise PdfEngineError(
                                    "PROCESSING_TIMEOUT",
                                    f"PDF to Word conversion timed out after {timeout_seconds}s.",
                                )
                finally:
                    executor.shutdown(wait=False, cancel_futures=True)

                if progress_state["engine"]:
                    job.engine_used = str(progress_state["engine"])
                job.progress = 95
                db.commit()
            elif tool_slug == "pdf-to-powerpoint":
                ppt_mode = options.get("ppt_mode", "editable")
                output_size = pdf_to_powerpoint(input_file.storage_path, output_path, mode=ppt_mode)
            elif tool_slug == "pdf-to-excel":
                output_size = pdf_to_excel(
                    input_file.storage_path,
                    output_path,
                    excel_settings=options.get("excel_settings"),
                )
            elif tool_slug == "ocr-pdf":
                ocr_res = ocr_pdf(
                    input_file.storage_path,
                    output_path,
                    ocr_settings=options.get("ocr_settings"),
                )
                output_size = ocr_res["output_size"]
            elif tool_slug == "repair-pdf":
                repair_info = repair_pdf(input_file.storage_path, output_path)
                output_size = repair_info["output_size"]
                if repair_info["repair_status"] == "repaired_partial":
                    job.error_code = "REPAIRED_PARTIAL"
            else:
                shutil.copyfile(input_file.storage_path, output_path)
                output_size = os.path.getsize(output_path)

        except PdfEngineError as pe:
            logger.warning("Job %s (%s) failed with engine error %s: %s", job_id_str, tool_slug, pe.code, pe.message)
            job.status = "failed"
            job.error_code = pe.code
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
            return False

        # Build clean output filename with target extension
        base_orig = os.path.splitext(input_file.original_name or "output")[0]
        output_orig_name = f"{base_orig}{out_ext}"

        # Create output JobFile record
        output_job_file = JobFile(
            job_id=job.id,
            role="output",
            storage_path=output_path,
            original_name=output_orig_name,
            mime_type=out_mime,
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
        logger.exception("Job %s failed with unhandled exception", job_id_str)
        traceback.print_exc()
        db.rollback()
        try:
            job = db.query(Job).filter(Job.id == uuid.UUID(job_id_str)).first()
            if job:
                job.status = "failed"
                job.error_code = "PROCESSING_FAILED"
                job.finished_at = datetime.now(timezone.utc)
                db.commit()
        except Exception:
            logger.exception("Failed to mark job %s as failed after exception", job_id_str)
        return False
    finally:
        if owns_session:
            db.close()

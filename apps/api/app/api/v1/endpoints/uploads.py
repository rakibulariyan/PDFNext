import os
from typing import Optional
from fastapi import APIRouter, UploadFile, File, Form, Depends, HTTPException
from app.core.security import get_current_guest_session
from app.models.guest_session import GuestSession
from app.services.storage import save_upload_stream, EXTENSION_MIME_TYPES

router = APIRouter()

TOOL_ALLOWED_EXTENSIONS = {
    "word-to-pdf": {".docx", ".doc"},
    "powerpoint-to-pdf": {".pptx", ".ppt"},
    "excel-to-pdf": {".xlsx", ".xls", ".csv"},
    "html-to-pdf": {".html", ".htm", ".zip"},
}


@router.post("")
async def upload_file(
    file: UploadFile = File(...),
    tool_slug: Optional[str] = Form(None),
    guest_session: GuestSession = Depends(get_current_guest_session),
):
    """
    Streams file upload to private temporary storage outside the web root.
    Validates extension, magic bytes, and size limits.
    """
    allowed_extensions = TOOL_ALLOWED_EXTENSIONS.get(tool_slug or "", {".pdf"})
    ext = os.path.splitext(file.filename or "")[1].lower()

    if not file.filename or ext not in allowed_extensions:
        allowed_label = ", ".join(sorted(allowed_extensions))
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "INVALID_EXTENSION",
                    "message": f"Only {allowed_label} files are allowed for this tool.",
                }
            },
        )

    storage_path, size_bytes, sha256_hash = await save_upload_stream(
        file,
        allowed_extensions=allowed_extensions,
        allow_offset_pdf=(tool_slug == "repair-pdf"),
    )

    return {
        "status": "success",
        "storage_path": storage_path,
        "original_name": file.filename,
        "mime_type": EXTENSION_MIME_TYPES.get(ext, "application/octet-stream"),
        "size_bytes": size_bytes,
        "sha256": sha256_hash,
    }

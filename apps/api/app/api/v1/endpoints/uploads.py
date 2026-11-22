from fastapi import APIRouter, UploadFile, File, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import get_current_guest_session
from app.models.guest_session import GuestSession
from app.services.storage import save_upload_stream

router = APIRouter()

@router.post("")
async def upload_file(
    file: UploadFile = File(...),
    guest_session: GuestSession = Depends(get_current_guest_session),
):
    """
    Streams file upload to private temporary storage outside the web root.
    Validates magic bytes (%PDF-) and size limits.
    """
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "INVALID_EXTENSION",
                    "message": "Only PDF files (.pdf) are allowed.",
                }
            },
        )

    storage_path, size_bytes, sha256_hash = await save_upload_stream(file)

    return {
        "status": "success",
        "storage_path": storage_path,
        "original_name": file.filename,
        "size_bytes": size_bytes,
        "sha256": sha256_hash,
    }

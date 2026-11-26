import os
import re
import uuid
from typing import Tuple
from fastapi import UploadFile, HTTPException
from app.core.config import settings

MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".txt"}


def ensure_support_attachment_dir() -> str:
    base_dir = os.path.abspath(os.path.join(settings.STORAGE_ROOT, "support_attachments"))
    os.makedirs(base_dir, exist_ok=True)
    return base_dir


def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename or "attachment")
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", base)
    return cleaned[:200] or "attachment"


def _validate_magic_bytes(ext: str, content: bytes) -> bool:
    if ext == ".pdf":
        return content.startswith(b"%PDF-")
    if ext == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if ext == ".txt":
        if b"\x00" in content[:4096]:
            return False
        try:
            content[:4096].decode("utf-8")
            return True
        except UnicodeDecodeError:
            return False
    return False


async def save_contact_attachment(upload_file: UploadFile) -> Tuple[str, str, int]:
    """
    Validates and saves a contact form attachment outside the web root.
    Returns: (absolute_storage_path, sanitized_original_name, size_bytes)
    """
    original_name = sanitize_filename(upload_file.filename or "attachment")
    _, ext = os.path.splitext(original_name.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "INVALID_ATTACHMENT_TYPE",
                    "message": "Allowed attachment formats: PDF, PNG, JPG, JPEG, or TXT.",
                }
            },
        )

    content = await upload_file.read(MAX_ATTACHMENT_BYTES + 1)
    if len(content) == 0:
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "EMPTY_ATTACHMENT",
                    "message": "Attachment file is empty.",
                }
            },
        )
    if len(content) > MAX_ATTACHMENT_BYTES:
        raise HTTPException(
            status_code=413,
            detail={
                "error": {
                    "code": "ATTACHMENT_TOO_LARGE",
                    "message": "Attachment exceeds the 5 MB maximum size limit.",
                }
            },
        )
    if not _validate_magic_bytes(ext, content):
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "INVALID_ATTACHMENT_SIGNATURE",
                    "message": "Attachment file content does not match its file extension.",
                }
            },
        )

    target_dir = ensure_support_attachment_dir()
    target_path = os.path.join(target_dir, f"{uuid.uuid4().hex}{ext}")
    with open(target_path, "wb") as f:
        f.write(content)

    return target_path, original_name, len(content)

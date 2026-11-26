import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Dict, Deque, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.security import hash_string
from app.db.session import get_db
from app.models.contact_message import ContactMessage
from app.schemas.support import ContactSubmitResponse, INQUIRY_TYPES
from app.services.contact_storage import save_contact_attachment
from app.services.email_service import (
    resolve_effective_smtp_config,
    send_templated_notification,
)

router = APIRouter()

_email_adapter = TypeAdapter(EmailStr)

# Simple in-memory sliding window rate limiter: max 5 submissions / 15 min per IP hash
RATE_LIMIT_MAX = 5
RATE_LIMIT_WINDOW_SECONDS = 15 * 60
_submission_timestamps: Dict[str, Deque[float]] = defaultdict(deque)


def _check_rate_limit(ip_hash: str) -> None:
    if settings.ENVIRONMENT == "test":
        return
    now = time.monotonic()
    dq = _submission_timestamps[ip_hash]
    while dq and (now - dq[0]) > RATE_LIMIT_WINDOW_SECONDS:
        dq.popleft()
    if len(dq) >= RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "error": {
                    "code": "RATE_LIMIT_EXCEEDED",
                    "message": "Too many support requests. Please wait a few minutes before trying again.",
                }
            },
        )
    dq.append(now)


def _generate_ticket_number() -> str:
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    rand_part = uuid.uuid4().hex[:6].upper()
    return f"PDF-{date_part}-{rand_part}"


@router.post("", response_model=ContactSubmitResponse, status_code=status.HTTP_201_CREATED)
async def submit_contact_message(
    request: Request,
    full_name: str = Form(...),
    email: str = Form(...),
    subject: str = Form(...),
    inquiry_type: str = Form(...),
    message: str = Form(...),
    related_tool: Optional[str] = Form(default=None),
    website: Optional[str] = Form(default=None),  # Honeypot spam trap
    attachment: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
):
    """
    Public endpoint for submitting a contact / support message.
    Validates inputs, enforces rate limit and spam check, persists to DB,
    and dispatches admin + user email notifications.
    """
    # 1. Honeypot check
    if website and website.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "SPAM_DETECTED", "message": "Invalid submission."}},
        )

    # 2. Rate limiting
    ip_header = request.headers.get("x-forwarded-for") or (
        request.client.host if request.client else "127.0.0.1"
    )
    ip_hash = hash_string(ip_header.split(",")[0].strip())
    _check_rate_limit(ip_hash)

    # 3. Validate fields
    clean_name = full_name.strip()
    clean_email = email.strip().lower()
    clean_subject = subject.strip()
    clean_inquiry = inquiry_type.strip()
    clean_message = message.strip()
    clean_tool = related_tool.strip() if related_tool and related_tool.strip() else None

    if not (2 <= len(clean_name) <= 150):
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INVALID_NAME", "message": "Full name must be between 2 and 150 characters."}},
        )
    try:
        _email_adapter.validate_python(clean_email)
    except ValidationError:
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INVALID_EMAIL", "message": "Please provide a valid email address."}},
        )
    if not (2 <= len(clean_subject) <= 200):
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INVALID_SUBJECT", "message": "Subject must be between 2 and 200 characters."}},
        )
    if clean_inquiry not in INQUIRY_TYPES:
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INVALID_INQUIRY_TYPE", "message": "Invalid inquiry type selected."}},
        )
    if not (10 <= len(clean_message) <= 5000):
        raise HTTPException(
            status_code=422,
            detail={"error": {"code": "INVALID_MESSAGE", "message": "Message must be between 10 and 5,000 characters."}},
        )
    if clean_tool and len(clean_tool) > 80:
        clean_tool = clean_tool[:80]

    # 4. Optional attachment validation & storage
    attachment_path = None
    attachment_original_name = None
    attachment_size_bytes = None
    if attachment and attachment.filename:
        attachment_path, attachment_original_name, attachment_size_bytes = (
            await save_contact_attachment(attachment)
        )

    # 5. Save contact message with unique ticket number
    ticket_number = _generate_ticket_number()
    contact_msg = ContactMessage(
        ticket_number=ticket_number,
        full_name=clean_name,
        email=clean_email,
        subject=clean_subject,
        inquiry_type=clean_inquiry,
        related_tool=clean_tool,
        message=clean_message,
        attachment_path=attachment_path,
        attachment_original_name=attachment_original_name,
        attachment_size_bytes=attachment_size_bytes,
        status="New",
        priority="Normal",
        ip_hash=ip_hash,
    )
    db.add(contact_msg)
    db.commit()
    db.refresh(contact_msg)

    # 6. Dispatch notifications (failure must never invalidate saved message)
    smtp_cfg = resolve_effective_smtp_config(db)
    submission_date = contact_msg.created_at.strftime("%Y-%m-%d %H:%M UTC")
    variables = {
        "customer_name": contact_msg.full_name,
        "customer_email": contact_msg.email,
        "ticket_number": contact_msg.ticket_number,
        "subject": contact_msg.subject,
        "inquiry_type": contact_msg.inquiry_type,
        "message": contact_msg.message,
        "related_tool": contact_msg.related_tool or "Not specified",
        "submission_date": submission_date,
        "ticket_status": contact_msg.status,
        "support_email": str(smtp_cfg.get("sender_email") or ""),
        "site_name": settings.SITE_NAME,
        "site_url": settings.SITE_URL.rstrip("/"),
    }

    try:
        admin_email = str(smtp_cfg.get("admin_email") or "").strip()
        if admin_email:
            send_templated_notification(
                db=db,
                template_identifier="contact_admin_notification",
                recipient_email=admin_email,
                variables=variables,
                message_id=contact_msg.id,
            )
        send_templated_notification(
            db=db,
            template_identifier="contact_user_confirmation",
            recipient_email=contact_msg.email,
            variables=variables,
            message_id=contact_msg.id,
        )
    except Exception:
        # Never fail or delete a saved contact message due to notification dispatch errors
        pass

    return ContactSubmitResponse(
        ticket_number=contact_msg.ticket_number,
        status=contact_msg.status,
        message="Your message has been received and saved.",
        created_at=contact_msg.created_at,
    )

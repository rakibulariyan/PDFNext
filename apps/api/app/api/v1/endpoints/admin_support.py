import csv
import io
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from app.core.admin_security import log_admin_action, require_admin
from app.core.config import settings
from app.db.session import get_db
from app.models.contact_message import ContactMessage
from app.models.contact_reply import ContactReply
from app.models.email_template import EmailTemplate
from app.models.notification_log import NotificationLog
from app.models.user import User
from app.schemas.support import (
    ContactMessageDetail,
    ContactMessageListResponse,
    ContactMessageSummary,
    ContactReplyResponse,
    ContactStatsResponse,
    CreateContactReplyRequest,
    CreateEmailTemplateRequest,
    EmailSettingsResponse,
    EmailTemplateResponse,
    NotificationLogListResponse,
    NotificationLogResponse,
    PreviewEmailTemplateRequest,
    PreviewEmailTemplateResponse,
    TestEmailRequest,
    UpdateContactMessageRequest,
    UpdateEmailSettingsRequest,
    UpdateEmailTemplateRequest,
)
from app.services.email_service import (
    dispatch_smtp_email,
    encrypt_smtp_password,
    get_or_init_email_settings,
    resolve_effective_smtp_config,
    send_templated_notification,
)
from app.services.email_templates import (
    ALLOWED_TEMPLATE_VARIABLES,
    ensure_default_email_templates,
    find_unknown_variables,
    render_safe_template,
)
from app.services.storage import delete_storage_file

router = APIRouter()


def _apply_message_filters(
    query,
    search: Optional[str],
    status_filter: Optional[str],
    inquiry_type: Optional[str],
    priority: Optional[str],
    date_from: Optional[str],
    date_to: Optional[str],
):
    if search and search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(
                ContactMessage.ticket_number.ilike(q),
                ContactMessage.full_name.ilike(q),
                ContactMessage.email.ilike(q),
                ContactMessage.subject.ilike(q),
            )
        )
    if status_filter and status_filter != "All":
        query = query.filter(ContactMessage.status == status_filter)
    if inquiry_type and inquiry_type != "All":
        query = query.filter(ContactMessage.inquiry_type == inquiry_type)
    if priority and priority != "All":
        query = query.filter(ContactMessage.priority == priority)
    if date_from:
        try:
            dt_from = datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc)
            query = query.filter(ContactMessage.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.fromisoformat(date_to).replace(
                hour=23, minute=59, second=59, tzinfo=timezone.utc
            )
            query = query.filter(ContactMessage.created_at <= dt_to)
        except ValueError:
            pass
    return query


# ---------------------------------------------------------------------------
# 1. Contact Messages Management
# ---------------------------------------------------------------------------

@router.get("/messages/stats", response_model=ContactStatsResponse)
def get_contact_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ContactMessage.status, func.count(ContactMessage.id))
        .group_by(ContactMessage.status)
        .all()
    )
    counts = {row[0]: row[1] for row in rows}
    return ContactStatsResponse(
        total=sum(counts.values()),
        new=counts.get("New", 0),
        open=counts.get("Open", 0),
        in_progress=counts.get("In Progress", 0),
        waiting_for_user=counts.get("Waiting for User", 0),
        resolved=counts.get("Resolved", 0),
        closed=counts.get("Closed", 0),
    )


@router.get("/messages", response_model=ContactMessageListResponse)
def list_contact_messages(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    inquiry_type: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    base_q = _apply_message_filters(
        db.query(ContactMessage),
        search,
        status_filter,
        inquiry_type,
        priority,
        date_from,
        date_to,
    )
    total = base_q.count()
    items = (
        base_q.order_by(ContactMessage.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ContactMessageListResponse(
        items=[
            ContactMessageSummary(
                id=m.id,
                ticket_number=m.ticket_number,
                full_name=m.full_name,
                email=m.email,
                subject=m.subject,
                inquiry_type=m.inquiry_type,
                related_tool=m.related_tool,
                status=m.status,
                priority=m.priority,
                assigned_admin_id=m.assigned_admin_id,
                has_attachment=bool(m.attachment_path),
                created_at=m.created_at,
                updated_at=m.updated_at,
                resolved_at=m.resolved_at,
            )
            for m in items
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/messages/export")
def export_contact_messages_csv(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    inquiry_type: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = (
        _apply_message_filters(
            db.query(ContactMessage),
            search,
            status_filter,
            inquiry_type,
            priority,
            date_from,
            date_to,
        )
        .order_by(ContactMessage.created_at.desc())
        .limit(2000)
        .all()
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Ticket Number",
            "Full Name",
            "Email",
            "Subject",
            "Inquiry Type",
            "Related Tool",
            "Priority",
            "Status",
            "Created At",
            "Resolved At",
        ]
    )
    for m in rows:
        writer.writerow(
            [
                m.ticket_number,
                m.full_name,
                m.email,
                m.subject,
                m.inquiry_type,
                m.related_tool or "",
                m.priority,
                m.status,
                m.created_at.isoformat() if m.created_at else "",
                m.resolved_at.isoformat() if m.resolved_at else "",
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=PDFNext_support_messages.csv"},
    )


@router.get("/messages/{message_id}", response_model=ContactMessageDetail)
def get_contact_message_detail(
    message_id: uuid.UUID,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    msg = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Message not found."}})

    logs = (
        db.query(NotificationLog)
        .filter(NotificationLog.message_id == msg.id)
        .order_by(NotificationLog.created_at.desc())
        .all()
    )
    return ContactMessageDetail(
        id=msg.id,
        ticket_number=msg.ticket_number,
        full_name=msg.full_name,
        email=msg.email,
        subject=msg.subject,
        inquiry_type=msg.inquiry_type,
        related_tool=msg.related_tool,
        message=msg.message,
        attachment_original_name=msg.attachment_original_name,
        attachment_size_bytes=msg.attachment_size_bytes,
        has_attachment=bool(msg.attachment_path),
        status=msg.status,
        priority=msg.priority,
        assigned_admin_id=msg.assigned_admin_id,
        admin_notes=msg.admin_notes,
        created_at=msg.created_at,
        updated_at=msg.updated_at,
        resolved_at=msg.resolved_at,
        replies=[ContactReplyResponse.model_validate(r) for r in msg.replies],
        notification_logs=[NotificationLogResponse.model_validate(l) for l in logs],
    )


@router.get("/messages/{message_id}/attachment")
def download_message_attachment(
    message_id: uuid.UUID,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    msg = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if not msg or not msg.attachment_path or not os.path.exists(msg.attachment_path):
        raise HTTPException(status_code=404, detail={"error": {"code": "ATTACHMENT_NOT_FOUND", "message": "Attachment not found."}})

    return FileResponse(
        path=msg.attachment_path,
        filename=msg.attachment_original_name or "attachment",
        media_type="application/octet-stream",
    )


@router.patch("/messages/{message_id}", response_model=ContactMessageDetail)
def update_contact_message(
    message_id: uuid.UUID,
    req: UpdateContactMessageRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    msg = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Message not found."}})

    changes = {}
    previous_status = msg.status

    if req.status is not None and req.status != msg.status:
        changes["status"] = {"before": msg.status, "after": req.status}
        msg.status = req.status
        if req.status == "Resolved" and not msg.resolved_at:
            msg.resolved_at = datetime.now(timezone.utc)
        elif req.status not in ("Resolved", "Closed"):
            msg.resolved_at = None

    if req.priority is not None and req.priority != msg.priority:
        changes["priority"] = {"before": msg.priority, "after": req.priority}
        msg.priority = req.priority

    if req.clear_assignee:
        changes["assigned_admin_id"] = {"before": str(msg.assigned_admin_id), "after": None}
        msg.assigned_admin_id = None
    elif req.assigned_admin_id is not None:
        assignee = db.query(User).filter(User.id == req.assigned_admin_id, User.role == "admin").first()
        if not assignee:
            raise HTTPException(status_code=400, detail={"error": {"code": "INVALID_ADMIN", "message": "Assignee must be an admin user."}})
        changes["assigned_admin_id"] = {"before": str(msg.assigned_admin_id), "after": str(req.assigned_admin_id)}
        msg.assigned_admin_id = req.assigned_admin_id

    if req.admin_notes is not None:
        msg.admin_notes = req.admin_notes
        changes["admin_notes_updated"] = True

    msg.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(msg)

    if changes:
        log_admin_action(
            db=db,
            admin_user=admin,
            action="update_contact_message",
            target_entity="contact_message",
            target_id=str(msg.id),
            changes=changes,
            request=request,
        )

    if req.notify_user_on_status_change and req.status and req.status != previous_status:
        smtp_cfg = resolve_effective_smtp_config(db)
        tpl_id = "ticket_resolved" if req.status == "Resolved" else "ticket_status_updated"
        try:
            send_templated_notification(
                db=db,
                template_identifier=tpl_id,
                recipient_email=msg.email,
                variables={
                    "customer_name": msg.full_name,
                    "customer_email": msg.email,
                    "ticket_number": msg.ticket_number,
                    "subject": msg.subject,
                    "inquiry_type": msg.inquiry_type,
                    "message": msg.message,
                    "related_tool": msg.related_tool or "Not specified",
                    "submission_date": msg.created_at.strftime("%Y-%m-%d %H:%M UTC"),
                    "admin_name": admin.name or admin.email,
                    "ticket_status": msg.status,
                    "support_email": str(smtp_cfg.get("sender_email") or ""),
                    "site_name": settings.SITE_NAME,
                    "site_url": settings.SITE_URL.rstrip("/"),
                },
                message_id=msg.id,
            )
        except Exception:
            pass

    return get_contact_message_detail(message_id=msg.id, admin=admin, db=db)


@router.post("/messages/{message_id}/reply", response_model=ContactReplyResponse, status_code=status.HTTP_201_CREATED)
def reply_to_contact_message(
    message_id: uuid.UUID,
    req: CreateContactReplyRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    msg = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Message not found."}})

    if req.update_status:
        msg.status = req.update_status
        if req.update_status == "Resolved" and not msg.resolved_at:
            msg.resolved_at = datetime.now(timezone.utc)
    elif msg.status == "New":
        msg.status = "In Progress"

    msg.updated_at = datetime.now(timezone.utc)

    reply = ContactReply(
        message_id=msg.id,
        sender_type="admin",
        sender_user_id=admin.id,
        sender_name=admin.name or "PDFNext Support",
        body=req.body.strip(),
        email_sent=False,
    )
    db.add(reply)
    db.commit()
    db.refresh(reply)

    smtp_cfg = resolve_effective_smtp_config(db)
    sent, _, _ = send_templated_notification(
        db=db,
        template_identifier="support_reply_user",
        recipient_email=msg.email,
        variables={
            "customer_name": msg.full_name,
            "customer_email": msg.email,
            "ticket_number": msg.ticket_number,
            "subject": msg.subject,
            "inquiry_type": msg.inquiry_type,
            "message": msg.message,
            "related_tool": msg.related_tool or "Not specified",
            "submission_date": msg.created_at.strftime("%Y-%m-%d %H:%M UTC"),
            "admin_name": admin.name or "PDFNext Support",
            "reply_message": reply.body,
            "ticket_status": msg.status,
            "support_email": str(smtp_cfg.get("sender_email") or ""),
            "site_name": settings.SITE_NAME,
            "site_url": settings.SITE_URL.rstrip("/"),
        },
        message_id=msg.id,
    )
    if sent:
        reply.email_sent = True
        db.commit()
        db.refresh(reply)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="reply_contact_message",
        target_entity="contact_message",
        target_id=str(msg.id),
        changes={"reply_id": str(reply.id), "email_sent": sent, "status": msg.status},
        request=request,
    )

    return ContactReplyResponse.model_validate(reply)


@router.delete("/messages/{message_id}", status_code=status.HTTP_200_OK)
def delete_contact_message(
    message_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    msg = db.query(ContactMessage).filter(ContactMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Message not found."}})

    ticket = msg.ticket_number
    if msg.attachment_path:
        delete_storage_file(msg.attachment_path)

    db.delete(msg)
    db.commit()

    log_admin_action(
        db=db,
        admin_user=admin,
        action="delete_contact_message",
        target_entity="contact_message",
        target_id=str(message_id),
        changes={"ticket_number": ticket},
        request=request,
    )
    return {"deleted": True, "ticket_number": ticket}


# ---------------------------------------------------------------------------
# 2. Dynamic Email Templates Management
# ---------------------------------------------------------------------------

@router.get("/templates/variables")
def list_allowed_template_variables(admin: User = Depends(require_admin)):
    return {"variables": sorted(ALLOWED_TEMPLATE_VARIABLES)}


@router.get("/templates", response_model=List[EmailTemplateResponse])
def list_email_templates(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_default_email_templates(db)
    return db.query(EmailTemplate).order_by(EmailTemplate.name.asc()).all()


@router.post("/templates", response_model=EmailTemplateResponse, status_code=status.HTTP_201_CREATED)
def create_email_template(
    req: CreateEmailTemplateRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    unknown = find_unknown_variables(req.subject, req.html_body, req.text_body)
    if unknown:
        raise HTTPException(
            status_code=422,
            detail={
                "error": {
                    "code": "UNKNOWN_TEMPLATE_VARIABLES",
                    "message": f"Unsupported template variables: {', '.join(unknown)}",
                }
            },
        )
    existing = db.query(EmailTemplate).filter(
        or_(EmailTemplate.identifier == req.identifier, EmailTemplate.name == req.name)
    ).first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail={"error": {"code": "TEMPLATE_EXISTS", "message": "Template name or identifier already exists."}},
        )

    tpl = EmailTemplate(
        name=req.name.strip(),
        identifier=req.identifier.strip(),
        subject=req.subject.strip(),
        html_body=req.html_body,
        text_body=req.text_body,
        is_active=req.is_active,
    )
    db.add(tpl)
    db.commit()
    db.refresh(tpl)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="create_email_template",
        target_entity="email_template",
        target_id=str(tpl.id),
        changes={"identifier": tpl.identifier},
        request=request,
    )
    return tpl


@router.patch("/templates/{template_id}", response_model=EmailTemplateResponse)
def update_email_template(
    template_id: uuid.UUID,
    req: UpdateEmailTemplateRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    tpl = db.query(EmailTemplate).filter(EmailTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Template not found."}})

    next_subject = req.subject if req.subject is not None else tpl.subject
    next_html = req.html_body if req.html_body is not None else tpl.html_body
    next_text = req.text_body if req.text_body is not None else tpl.text_body

    unknown = find_unknown_variables(next_subject, next_html, next_text)
    if unknown:
        raise HTTPException(
            status_code=422,
            detail={
                "error": {
                    "code": "UNKNOWN_TEMPLATE_VARIABLES",
                    "message": f"Unsupported template variables: {', '.join(unknown)}",
                }
            },
        )

    if req.name is not None:
        tpl.name = req.name.strip()
    tpl.subject = next_subject
    tpl.html_body = next_html
    tpl.text_body = next_text
    if req.is_active is not None:
        tpl.is_active = req.is_active

    tpl.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(tpl)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="update_email_template",
        target_entity="email_template",
        target_id=str(tpl.id),
        changes={"identifier": tpl.identifier, "is_active": tpl.is_active},
        request=request,
    )
    return tpl


@router.post("/templates/{template_id}/preview", response_model=PreviewEmailTemplateResponse)
def preview_email_template(
    template_id: uuid.UUID,
    req: PreviewEmailTemplateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    tpl = db.query(EmailTemplate).filter(EmailTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Template not found."}})

    subj = req.subject if req.subject is not None else tpl.subject
    html_b = req.html_body if req.html_body is not None else tpl.html_body
    text_b = req.text_body if req.text_body is not None else tpl.text_body
    unknown = find_unknown_variables(subj, html_b, text_b)

    sample_vars = {
        "customer_name": "Alex Rivera",
        "customer_email": "alex@example.com",
        "ticket_number": "PDF-20261126-A1B2C3",
        "subject": "Question about Compress PDF",
        "inquiry_type": "Technical Support",
        "message": "Hello, I noticed my 35 MB PDF took a few seconds to compress.\nIs that expected?",
        "related_tool": "Compress PDF",
        "submission_date": "2026-11-26 17:00 UTC",
        "admin_name": admin.name or "PDFNext Support",
        "reply_message": "Hi Alex, yes â€” server compression runs asynchronously in our worker queue.",
        "ticket_status": "In Progress",
        "support_email": "support@example.com",
        "site_name": settings.SITE_NAME,
        "site_url": settings.SITE_URL.rstrip("/"),
    }
    r_subj, r_html, r_text = render_safe_template(subj, html_b, text_b, sample_vars)
    return PreviewEmailTemplateResponse(
        subject=r_subj,
        html_body=r_html,
        text_body=r_text,
        unknown_variables=unknown,
    )


@router.post("/templates/{template_id}/test")
def send_test_template_email(
    template_id: uuid.UUID,
    req: TestEmailRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    tpl = db.query(EmailTemplate).filter(EmailTemplate.id == template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Template not found."}})

    sample_vars = {
        "customer_name": "Test Recipient",
        "customer_email": str(req.recipient_email),
        "ticket_number": "PDF-TEST-000001",
        "subject": "Test Template Delivery",
        "inquiry_type": "General Inquiry",
        "message": "This is a test email generated from the PDFNext Admin Template Editor.",
        "related_tool": "Merge PDF",
        "submission_date": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "admin_name": admin.name or "PDFNext Admin",
        "reply_message": "Sample support reply message.",
        "ticket_status": "Open",
        "support_email": "",
        "site_name": settings.SITE_NAME,
        "site_url": settings.SITE_URL.rstrip("/"),
    }
    r_subj, r_html, r_text = render_safe_template(
        tpl.subject, tpl.html_body, tpl.text_body, sample_vars
    )
    sent, delivery_status, error_message = dispatch_smtp_email(
        db=db,
        recipient_email=str(req.recipient_email),
        subject=f"[TEST] {r_subj}",
        html_body=r_html,
        text_body=r_text,
        template_identifier=tpl.identifier,
    )
    return {"sent": sent, "status": delivery_status, "error": error_message}


# ---------------------------------------------------------------------------
# 3. Email Settings & Notification Logs
# ---------------------------------------------------------------------------

@router.get("/email-settings", response_model=EmailSettingsResponse)
def get_email_settings(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = get_or_init_email_settings(db)
    cfg = resolve_effective_smtp_config(db)
    return EmailSettingsResponse(
        smtp_host=str(cfg["host"]),
        smtp_port=int(cfg["port"]),
        encryption_mode=str(cfg["encryption"]),
        smtp_username=str(cfg["username"]),
        has_password=bool(cfg["password"]),
        sender_name=str(cfg["sender_name"]),
        sender_email=str(cfg["sender_email"]),
        admin_notification_email=str(cfg["admin_email"]),
        is_configured=bool(cfg["host"] and cfg["sender_email"]),
        updated_at=row.updated_at,
    )


@router.put("/email-settings", response_model=EmailSettingsResponse)
def update_email_settings(
    req: UpdateEmailSettingsRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = get_or_init_email_settings(db)
    row.smtp_host = req.smtp_host.strip() or None
    row.smtp_port = req.smtp_port
    row.encryption_mode = req.encryption_mode
    row.smtp_username = req.smtp_username.strip() or None
    if req.clear_password:
        row.smtp_password_encrypted = None
    elif req.smtp_password:
        row.smtp_password_encrypted = encrypt_smtp_password(req.smtp_password)
    row.sender_name = req.sender_name.strip()
    row.sender_email = req.sender_email.strip() or None
    row.admin_notification_email = req.admin_notification_email.strip() or None
    row.updated_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(row)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="update_email_settings",
        target_entity="email_setting",
        target_id=str(row.id),
        changes={"smtp_host": row.smtp_host, "smtp_port": row.smtp_port, "encryption_mode": row.encryption_mode},
        request=request,
    )
    return get_email_settings(admin=admin, db=db)


@router.post("/email-settings/test")
def test_email_settings(
    req: TestEmailRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sent, delivery_status, error_message = dispatch_smtp_email(
        db=db,
        recipient_email=str(req.recipient_email),
        subject="PDFNext SMTP Configuration Test",
        html_body="<p>Your PDFNext SMTP configuration is working correctly.</p>",
        text_body="Your PDFNext SMTP configuration is working correctly.",
        template_identifier="smtp_test",
    )
    return {"sent": sent, "status": delivery_status, "error": error_message}


@router.get("/notification-logs", response_model=NotificationLogListResponse)
def list_notification_logs(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(NotificationLog)
    if status_filter and status_filter != "All":
        q = q.filter(NotificationLog.status == status_filter)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                NotificationLog.recipient_email.ilike(like),
                NotificationLog.subject.ilike(like),
                NotificationLog.template_identifier.ilike(like),
            )
        )
    total = q.count()
    items = (
        q.order_by(NotificationLog.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return NotificationLogListResponse(
        items=[NotificationLogResponse.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )

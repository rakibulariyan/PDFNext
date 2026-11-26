import base64
import hashlib
import smtplib
import uuid
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
from typing import Dict, Optional, Tuple
from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.email_setting import EmailSetting
from app.models.email_template import EmailTemplate
from app.models.notification_log import NotificationLog
from app.services.email_templates import (
    DEFAULT_TEMPLATES,
    ensure_default_email_templates,
    render_safe_template,
)


def _get_fernet() -> Fernet:
    digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_smtp_password(plain_password: str) -> str:
    return _get_fernet().encrypt(plain_password.encode("utf-8")).decode("utf-8")


def decrypt_smtp_password(encrypted_password: Optional[str]) -> str:
    if not encrypted_password:
        return ""
    try:
        return _get_fernet().decrypt(encrypted_password.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        return ""


def get_or_init_email_settings(db: Session) -> EmailSetting:
    row = db.query(EmailSetting).first()
    if not row:
        row = EmailSetting(
            smtp_host=settings.SMTP_HOST or None,
            smtp_port=settings.SMTP_PORT,
            encryption_mode=settings.SMTP_ENCRYPTION or "starttls",
            smtp_username=settings.SMTP_USERNAME or None,
            smtp_password_encrypted=(
                encrypt_smtp_password(settings.SMTP_PASSWORD)
                if settings.SMTP_PASSWORD
                else None
            ),
            sender_name=settings.SMTP_FROM_NAME or "PDFFlow Support",
            sender_email=settings.SMTP_FROM_EMAIL or None,
            admin_notification_email=settings.SUPPORT_ADMIN_EMAIL or None,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def resolve_effective_smtp_config(db: Session) -> Dict[str, str | int]:
    row = get_or_init_email_settings(db)
    host = (row.smtp_host or settings.SMTP_HOST or "").strip()
    port = int(row.smtp_port or settings.SMTP_PORT or 587)
    encryption = (row.encryption_mode or settings.SMTP_ENCRYPTION or "starttls").lower()
    username = (row.smtp_username or settings.SMTP_USERNAME or "").strip()
    password = decrypt_smtp_password(row.smtp_password_encrypted) or settings.SMTP_PASSWORD or ""
    sender_name = (row.sender_name or settings.SMTP_FROM_NAME or "PDFFlow Support").strip()
    sender_email = (row.sender_email or settings.SMTP_FROM_EMAIL or "").strip()
    admin_email = (row.admin_notification_email or settings.SUPPORT_ADMIN_EMAIL or "").strip()

    return {
        "host": host,
        "port": port,
        "encryption": encryption,
        "username": username,
        "password": password,
        "sender_name": sender_name,
        "sender_email": sender_email,
        "admin_email": admin_email,
    }


def dispatch_smtp_email(
    db: Session,
    recipient_email: str,
    subject: str,
    html_body: str,
    text_body: str,
    template_identifier: Optional[str] = None,
    message_id: Optional[uuid.UUID] = None,
) -> Tuple[bool, str, Optional[str]]:
    """
    Dispatches an email via configured SMTP and records the outcome in notification_logs.
    Never simulates delivery: if SMTP is not configured, logs 'skipped_unconfigured'.
    Returns: (sent_bool, status_str, error_message_or_none)
    """
    cfg = resolve_effective_smtp_config(db)
    host = str(cfg["host"])
    port = int(cfg["port"])
    encryption = str(cfg["encryption"])
    username = str(cfg["username"])
    password = str(cfg["password"])
    sender_name = str(cfg["sender_name"])
    sender_email = str(cfg["sender_email"])

    if not host or not sender_email:
        err = "SMTP is not configured (missing SMTP host or sender email)."
        log_entry = NotificationLog(
            message_id=message_id,
            template_identifier=template_identifier,
            recipient_email=recipient_email,
            subject=subject[:255],
            status="skipped_unconfigured",
            error_message=err,
        )
        db.add(log_entry)
        db.commit()
        return False, "skipped_unconfigured", err

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = formataddr((sender_name, sender_email))
    msg["To"] = recipient_email
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if encryption == "ssl":
            with smtplib.SMTP_SSL(host, port, timeout=10) as server:
                if username and password:
                    server.login(username, password)
                server.sendmail(sender_email, [recipient_email], msg.as_string())
        else:
            with smtplib.SMTP(host, port, timeout=10) as server:
                server.ehlo()
                if encryption == "starttls":
                    server.starttls()
                    server.ehlo()
                if username and password:
                    server.login(username, password)
                server.sendmail(sender_email, [recipient_email], msg.as_string())

        log_entry = NotificationLog(
            message_id=message_id,
            template_identifier=template_identifier,
            recipient_email=recipient_email,
            subject=subject[:255],
            status="sent",
            error_message=None,
        )
        db.add(log_entry)
        db.commit()
        return True, "sent", None

    except Exception as exc:
        safe_err = f"{type(exc).__name__}: {str(exc)[:400]}"
        log_entry = NotificationLog(
            message_id=message_id,
            template_identifier=template_identifier,
            recipient_email=recipient_email,
            subject=subject[:255],
            status="failed",
            error_message=safe_err,
        )
        db.add(log_entry)
        db.commit()
        return False, "failed", safe_err


def send_templated_notification(
    db: Session,
    template_identifier: str,
    recipient_email: str,
    variables: Dict[str, str],
    message_id: Optional[uuid.UUID] = None,
) -> Tuple[bool, str, Optional[str]]:
    """
    Loads an active EmailTemplate from DB (falling back to default template definition
    if missing or inactive), renders safely, and dispatches via SMTP.
    """
    ensure_default_email_templates(db)
    tpl = (
        db.query(EmailTemplate)
        .filter(EmailTemplate.identifier == template_identifier)
        .first()
    )

    if tpl and tpl.is_active:
        subject_tpl, html_tpl, text_tpl = tpl.subject, tpl.html_body, tpl.text_body
    elif tpl and not tpl.is_active:
        # Respect admin deactivation: do not send deactivated template
        err = f"Template '{template_identifier}' is currently inactive."
        db.add(
            NotificationLog(
                message_id=message_id,
                template_identifier=template_identifier,
                recipient_email=recipient_email,
                subject=tpl.subject[:255],
                status="skipped_inactive",
                error_message=err,
            )
        )
        db.commit()
        return False, "skipped_inactive", err
    else:
        fallback = next(
            (t for t in DEFAULT_TEMPLATES if t["identifier"] == template_identifier),
            None,
        )
        if not fallback:
            return False, "failed", f"Unknown template identifier: {template_identifier}"
        subject_tpl = fallback["subject"]
        html_tpl = fallback["html_body"]
        text_tpl = fallback["text_body"]

    subject, html_body, text_body = render_safe_template(
        subject_tpl, html_tpl, text_tpl, variables
    )
    return dispatch_smtp_email(
        db=db,
        recipient_email=recipient_email,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        template_identifier=template_identifier,
        message_id=message_id,
    )

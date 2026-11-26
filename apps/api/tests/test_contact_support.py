import io
import os
import uuid
from unittest.mock import patch
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.core.security import hash_token
from app.core.auth_security import USER_COOKIE_NAME
from app.models.user import User
from app.models.user_session import UserSession
from app.models.contact_message import ContactMessage
from app.models.notification_log import NotificationLog
from app.services.email_templates import render_safe_template
from datetime import datetime, timezone, timedelta


def _create_user_with_session(db: Session, email: str, role: str = "user") -> str:
    user = User(
        name="Test Admin" if role == "admin" else "Standard User",
        email=email,
        password_hash="not-used",
        role=role,
        status="active",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    raw_token = f"token-{email}"
    sess = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=4),
    )
    db.add(sess)
    db.commit()
    return raw_token


def test_public_contact_submission_persists_and_logs_unconfigured_smtp(client: TestClient, db: Session):
    resp = client.post(
        "/api/v1/contact",
        data={
            "full_name": "Jane Doe",
            "email": "jane@example.com",
            "subject": "Merge PDF issue",
            "inquiry_type": "Technical Support",
            "related_tool": "Merge PDF",
            "message": "I tried merging 3 files and need help with ordering.",
        },
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["ticket_number"].startswith("PDF-")
    assert body["status"] == "New"

    saved = db.query(ContactMessage).filter(ContactMessage.ticket_number == body["ticket_number"]).first()
    assert saved is not None
    assert saved.email == "jane@example.com"

    # Without SMTP configured, notification log records skipped_unconfigured (never fake 'sent')
    logs = db.query(NotificationLog).filter(NotificationLog.message_id == saved.id).all()
    assert len(logs) >= 1
    assert all(l.status == "skipped_unconfigured" for l in logs)


def test_public_contact_honeypot_and_validation(client: TestClient):
    # Honeypot triggered
    spam_resp = client.post(
        "/api/v1/contact",
        data={
            "full_name": "Bot User",
            "email": "bot@example.com",
            "subject": "Spam",
            "inquiry_type": "Other",
            "message": "Buy something now please.",
            "website": "https://spam.example.com",
        },
    )
    assert spam_resp.status_code == 400

    # Invalid inquiry type
    bad_type = client.post(
        "/api/v1/contact",
        data={
            "full_name": "Jane",
            "email": "jane@example.com",
            "subject": "Hello",
            "inquiry_type": "InvalidCategory",
            "message": "Valid length message here.",
        },
    )
    assert bad_type.status_code == 422

    # Invalid attachment magic bytes
    fake_pdf = io.BytesIO(b"NOT_A_REAL_PDF_CONTENT")
    bad_file = client.post(
        "/api/v1/contact",
        data={
            "full_name": "Jane",
            "email": "jane@example.com",
            "subject": "Hello",
            "inquiry_type": "Bug Report",
            "message": "Attaching a fake pdf file here.",
        },
        files={"attachment": ("evil.pdf", fake_pdf, "application/pdf")},
    )
    assert bad_file.status_code == 400


def test_smtp_failure_does_not_invalidate_saved_message(client: TestClient, db: Session):
    with patch("app.api.v1.endpoints.contact.send_templated_notification", side_effect=RuntimeError("SMTP down")):
        resp = client.post(
            "/api/v1/contact",
            data={
                "full_name": "Resilient User",
                "email": "resilient@example.com",
                "subject": "Still saves",
                "inquiry_type": "General Inquiry",
                "message": "This message must persist even if email sending fails.",
            },
        )
    assert resp.status_code == 201
    ticket = resp.json()["ticket_number"]
    assert db.query(ContactMessage).filter(ContactMessage.ticket_number == ticket).first() is not None


def test_admin_support_authorization_and_full_workflow(client: TestClient, db: Session):
    user_token = _create_user_with_session(db, "user@example.com", role="user")
    admin_token = _create_user_with_session(db, "admin@example.com", role="admin")

    # Non-admin denied
    client.cookies.set(USER_COOKIE_NAME, user_token)
    assert client.get("/api/v1/admin/support/messages").status_code == 403
    assert client.get("/api/v1/admin/support/email-settings").status_code == 403

    # Create a message with valid PDF attachment
    pdf_bytes = io.BytesIO(b"%PDF-1.4\n%test\n")
    sub = client.post(
        "/api/v1/contact",
        data={
            "full_name": "Customer One",
            "email": "cust1@example.com",
            "subject": "Compress PDF help",
            "inquiry_type": "Technical Support",
            "related_tool": "Compress PDF",
            "message": "Attached a sample PDF for inspection.",
        },
        files={"attachment": ("sample.pdf", pdf_bytes, "application/pdf")},
    )
    assert sub.status_code == 201
    ticket_number = sub.json()["ticket_number"]

    # Switch to admin
    client.cookies.set(USER_COOKIE_NAME, admin_token)

    stats = client.get("/api/v1/admin/support/messages/stats")
    assert stats.status_code == 200
    assert stats.json()["total"] >= 1
    assert stats.json()["new"] >= 1

    listing = client.get("/api/v1/admin/support/messages?status=New")
    assert listing.status_code == 200
    items = listing.json()["items"]
    msg_item = next(i for i in items if i["ticket_number"] == ticket_number)
    msg_id = msg_item["id"]
    assert msg_item["has_attachment"] is True

    # Download attachment
    dl = client.get(f"/api/v1/admin/support/messages/{msg_id}/attachment")
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-1.4")

    # Reply to customer
    reply_resp = client.post(
        f"/api/v1/admin/support/messages/{msg_id}/reply",
        json={"body": "Thanks for reaching out, we are looking into this.", "update_status": "In Progress"},
    )
    assert reply_resp.status_code == 201
    assert reply_resp.json()["sender_type"] == "admin"

    # Update private admin notes & resolve
    patch_resp = client.patch(
        f"/api/v1/admin/support/messages/{msg_id}",
        json={"status": "Resolved", "priority": "High", "admin_notes": "Internal note: verified."},
    )
    assert patch_resp.status_code == 200
    detail = patch_resp.json()
    assert detail["status"] == "Resolved"
    assert detail["priority"] == "High"
    assert detail["admin_notes"] == "Internal note: verified."
    assert len(detail["replies"]) == 1

    # CSV export
    csv_resp = client.get("/api/v1/admin/support/messages/export")
    assert csv_resp.status_code == 200
    assert ticket_number in csv_resp.text
    assert "Internal note: verified." not in csv_resp.text

    # Delete message & verify attachment cleaned up
    saved_row = db.query(ContactMessage).filter(ContactMessage.id == uuid.UUID(msg_item["id"])).first()
    att_path = saved_row.attachment_path if saved_row else None
    del_resp = client.delete(f"/api/v1/admin/support/messages/{msg_id}")
    assert del_resp.status_code == 200
    if att_path:
        assert not os.path.exists(att_path)


def test_template_engine_escaping_and_validation(client: TestClient, db: Session):
    # Direct HTML injection escaping test
    subj, html_body, _ = render_safe_template(
        "Hello {{customer_name}}",
        "<p>{{customer_name}}</p><div>{{message}}</div>",
        "{{customer_name}}: {{message}}",
        {"customer_name": "<script>alert(1)</script>", "message": "Line 1\n<b>Line 2</b>"},
    )
    assert "<script>" not in html_body
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html_body
    assert "Line 1<br />&lt;b&gt;Line 2&lt;/b&gt;" in html_body

    admin_token = _create_user_with_session(db, "tpl-admin@example.com", role="admin")
    client.cookies.set(USER_COOKIE_NAME, admin_token)

    templates = client.get("/api/v1/admin/support/templates")
    assert templates.status_code == 200
    assert len(templates.json()) >= 5
    first_id = templates.json()[0]["id"]

    # Reject unknown variables
    bad_update = client.patch(
        f"/api/v1/admin/support/templates/{first_id}",
        json={"subject": "Hi {{unknown_evil_var}}"},
    )
    assert bad_update.status_code == 422

    # Preview works
    prev = client.post(
        f"/api/v1/admin/support/templates/{first_id}/preview",
        json={},
    )
    assert prev.status_code == 200
    assert "PDF-20261126-A1B2C3" in prev.json()["html_body"]

    # Email settings mask password
    put_cfg = client.put(
        "/api/v1/admin/support/email-settings",
        json={
            "smtp_host": "smtp.example.com",
            "smtp_port": 587,
            "encryption_mode": "starttls",
            "smtp_username": "mailer@example.com",
            "smtp_password": "super-secret-smtp-password",
            "sender_name": "PDFFlow Support",
            "sender_email": "support@example.com",
            "admin_notification_email": "admin@example.com",
        },
    )
    assert put_cfg.status_code == 200
    cfg_json = put_cfg.json()
    assert cfg_json["has_password"] is True
    assert "super-secret-smtp-password" not in str(cfg_json)

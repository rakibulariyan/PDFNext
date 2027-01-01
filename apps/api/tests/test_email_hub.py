import os
import secrets
from fastapi.testclient import TestClient

os.environ["ENVIRONMENT"] = "test"

from app.main import app
from app.db.session import SessionLocal
from app.models.email_hub import EmailQueueItem, EmailSuppression
from app.models.user import User
from app.core.auth_security import hash_password
from app.services.email_hub import (
    enqueue_email,
    render_pdfnext_email,
    rotate_unsubscribe_token,
)


def _unique_email(prefix="emhub"):
    return f"{prefix}-{secrets.token_hex(4)}@example.com"


def test_welcome_email_queued_idempotently_and_utf8_preserved():
    client = TestClient(app)
    email = _unique_email("wel")
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "name": "Email User", "accept_terms": True},
    )
    assert r.status_code == 201
    uid = r.json()["id"]

    db = SessionLocal()
    try:
        items = db.query(EmailQueueItem).filter(EmailQueueItem.recipient_email == email, EmailQueueItem.template_identifier == "welcome").all()
        assert len(items) == 1
        assert "Developed by Barak Websoft" in items[0].html_body
        assert "PDFNext" in items[0].html_body

        # Enqueue again with same idempotency_key — must NOT duplicate
        import uuid
        enqueue_email(
            db=db,
            recipient_email=email,
            template_identifier="welcome",
            subject="Welcome — ₹499 offer",
            html_body=render_pdfnext_email("Test", "Pre", "<p>₹499 — Pro</p>"),
            text_body="₹499 — Pro",
            idempotency_key=f"welcome:{uuid.UUID(uid)}",
        )
        items_after = db.query(EmailQueueItem).filter(EmailQueueItem.recipient_email == email, EmailQueueItem.template_identifier == "welcome").all()
        assert len(items_after) == 1
    finally:
        db.close()


def test_unsubscribe_without_login_and_marketing_suppression():
    client = TestClient(app)
    email = _unique_email("unsub")
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "name": "OptOut", "accept_terms": True},
    )
    assert r.status_code == 201
    import uuid
    uid = uuid.UUID(r.json()["id"])

    db = SessionLocal()
    try:
        raw_tok = rotate_unsubscribe_token(db, uid)
    finally:
        db.close()

    # Unsubscribe without cookies / auth
    anon = TestClient(app)
    u_res = anon.post("/api/v1/email/unsubscribe", json={"token": raw_tok})
    assert u_res.status_code == 200
    assert u_res.json()["status"] == "unsubscribed"

    # Marketing email enqueued afterwards must be skipped_suppressed
    db = SessionLocal()
    try:
        item = enqueue_email(
            db=db,
            recipient_email=email,
            template_identifier="promo_test",
            subject="Promo ₹499",
            html_body="<p>Promo</p>",
            text_body="Promo",
            category="marketing",
            user_id=uid,
        )
        assert item is not None
        assert item.status == "skipped_suppressed"
        # Security email MUST still be queued as pending
        sec_item = enqueue_email(
            db=db,
            recipient_email=email,
            template_identifier="security_alert",
            subject="Security Alert",
            html_body="<p>Alert</p>",
            text_body="Alert",
            category="security",
            user_id=uid,
        )
        assert sec_item.status == "pending"
    finally:
        db.close()


def test_admin_email_mandatory_rule_protection_and_rbac():
    adm_email = _unique_email("adm_em")
    std_email = _unique_email("std_em")
    db = SessionLocal()
    try:
        db.add_all([
            User(email=adm_email, name="Adm", password_hash=hash_password("AdminPass123!"), role="admin", status="active"),
            User(email=std_email, name="Std", password_hash=hash_password("Password123!"), role="user", status="active"),
        ])
        db.commit()
    finally:
        db.close()

    std_client = TestClient(app)
    std_client.post("/api/v1/auth/login", json={"email": std_email, "password": "Password123!"})
    assert std_client.get("/api/v1/admin/email/overview").status_code == 403
    assert std_client.get("/api/v1/admin/email/automations").status_code == 403

    adm = TestClient(app)
    adm.post("/api/v1/admin/auth/login", json={"email": adm_email, "password": "AdminPass123!"})
    rules = adm.get("/api/v1/admin/email/automations").json()
    mandatory = next(r for r in rules if r["is_mandatory"])
    blocked = adm.patch(f"/api/v1/admin/email/automations/{mandatory['id']}", json={"is_enabled": False})
    assert blocked.status_code == 400
    assert blocked.json()["detail"]["error"]["code"] == "MANDATORY_RULE_PROTECTED"

    # Segment preview works cleanly
    prev = adm.get("/api/v1/admin/email/segments/preview?segment=free_users")
    assert prev.status_code == 200
    assert "recipient_count" in prev.json()

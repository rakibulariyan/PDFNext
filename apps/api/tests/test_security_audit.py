import io
import uuid
import hmac
import hashlib
import json
import pytest
from app.models.user import User
from app.models.guest_session import GuestSession
from app.models.job import Job
from app.models.job_file import JobFile
from app.core.config import settings

def test_cross_user_job_isolation(client, db):
    """Ensure User B cannot inspect, download, or delete User A's job."""
    # Register and login User A
    res_a = client.post("/api/v1/auth/register", json={
        "email": "user_a@example.com",
        "password": "Password123!",
        "name": "User A"
    })
    assert res_a.status_code == 201

    # Upload PDF and create Job A under User A
    upload_res = client.post("/api/v1/uploads", files={
        "file": ("test.pdf", io.BytesIO(b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>%%EOF"), "application/pdf")
    })
    upload_data = upload_res.json()

    job_a_res = client.post("/api/v1/jobs", json={
        "tool_slug": "compress-pdf",
        "storage_path": upload_data["storage_path"],
        "original_name": upload_data["original_name"],
        "size_bytes": upload_data["size_bytes"],
    })
    assert job_a_res.status_code == 201
    job_a_id = job_a_res.json()["job_id"]

    # Logout User A
    client.post("/api/v1/auth/logout")

    # Register and login User B
    res_b = client.post("/api/v1/auth/register", json={
        "email": "user_b@example.com",
        "password": "Password123!",
        "name": "User B"
    })
    assert res_b.status_code == 201

    # User B attempts to access Job A (resource enumeration defense returns 404 or 403)
    status_res = client.get(f"/api/v1/jobs/{job_a_id}")
    assert status_res.status_code in (403, 404)

    download_res = client.get(f"/api/v1/jobs/{job_a_id}/download")
    assert download_res.status_code in (403, 404)

    delete_res = client.delete(f"/api/v1/jobs/{job_a_id}")
    assert delete_res.status_code in (403, 404)

def test_cross_guest_job_isolation(client):
    """Ensure Guest 2 cannot access Guest 1's job."""
    # Guest 1 creates session and job
    g1_sess = client.post("/api/v1/guest/session")
    assert g1_sess.status_code == 200

    upload_res = client.post("/api/v1/uploads", files={
        "file": ("g1.pdf", io.BytesIO(b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>%%EOF"), "application/pdf")
    })
    upload_data = upload_res.json()

    job_res = client.post("/api/v1/jobs", json={
        "tool_slug": "compress-pdf",
        "storage_path": upload_data["storage_path"],
        "original_name": upload_data["original_name"],
        "size_bytes": upload_data["size_bytes"],
    })
    assert job_res.status_code == 201
    job_id = job_res.json()["job_id"]

    # Switch cookie to Guest 2
    client.cookies.clear()
    g2_sess = client.post("/api/v1/guest/session")
    assert g2_sess.status_code == 200

    # Guest 2 attempts to read Guest 1's job (anti-enumeration returns 404 or 403)
    status_res = client.get(f"/api/v1/jobs/{job_id}")
    assert status_res.status_code in (403, 404)

def test_webhook_tampered_signature_rejected(client):
    """Ensure forged Razorpay webhook signatures are strictly rejected with HTTP 400."""
    payload = {"event": "subscription.activated", "payload": {}}
    body = json.dumps(payload).encode("utf-8")
    forged_signature = "bad_signature_00000000000000000000000000000000000000000000000000000000"

    res = client.post(
        "/api/v1/webhooks/razorpay",
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Razorpay-Signature": forged_signature,
        },
    )
    assert res.status_code == 400
    assert res.json()["detail"]["error"]["code"] == "INVALID_SIGNATURE"

def test_webhook_replay_idempotency(client):
    """Ensure duplicate webhook events are recognized as idempotent and do not duplicate state."""
    secret = settings.RAZORPAY_WEBHOOK_SECRET
    event_id = f"evt_replay_{uuid.uuid4().hex[:12]}"
    payload = {
        "event": "payment.captured",
        "entity": "event",
        "event_id": event_id,
        "payload": {
            "payment": {
                "entity": {
                    "id": f"pay_{uuid.uuid4().hex[:10]}",
                    "amount": 999,
                    "currency": "USD",
                    "status": "captured",
                }
            }
        },
    }
    body = json.dumps(payload).encode("utf-8")
    signature = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    headers = {
        "Content-Type": "application/json",
        "X-Razorpay-Signature": signature,
    }

    # First delivery
    res1 = client.post("/api/v1/webhooks/razorpay", content=body, headers=headers)
    assert res1.status_code == 200
    assert res1.json()["status"] == "success"

    # Second delivery (replay attack simulation)
    res2 = client.post("/api/v1/webhooks/razorpay", content=body, headers=headers)
    assert res2.status_code == 200
    assert res2.json()["status"] == "duplicate"

def test_privilege_escalation_blocked(client):
    """Ensure regular users cannot access administrative endpoints."""
    # Register standard user
    client.post("/api/v1/auth/register", json={
        "email": "regular_user@example.com",
        "password": "Password123!",
        "name": "Regular User"
    })

    # Attempt to access admin dashboard
    dash_res = client.get("/api/v1/admin/dashboard")
    assert dash_res.status_code == 403
    assert dash_res.json()["detail"]["error"]["code"] == "FORBIDDEN"

    # Attempt to access audit logs
    audit_res = client.get("/api/v1/admin/audit-logs")
    assert audit_res.status_code == 403

def test_safe_error_messages_no_stack_traces(client):
    """Ensure application error responses are safe and do not expose stack traces or internal paths."""
    fake_job_id = str(uuid.uuid4())
    res = client.get(f"/api/v1/jobs/{fake_job_id}")
    assert res.status_code in (403, 404)
    data = res.json()
    assert "detail" in data
    assert "error" in data["detail"]
    assert "code" in data["detail"]["error"]
    assert "message" in data["detail"]["error"]
    # Check that traceback is never exposed in output
    assert "Traceback" not in res.text
    assert "site-packages" not in res.text

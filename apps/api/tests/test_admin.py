import pytest
import pyotp
from fastapi.testclient import TestClient
from app.models.user import User
from app.models.job import Job
from app.models.tool import Tool
from app.models.admin_audit_log import AdminAuditLog

def create_admin_user(client: TestClient, db, email: str = "admin@example.com") -> User:
    """Helper to register and promote a user to admin."""
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "AdminPassword123!"},
    )
    user = db.query(User).filter(User.email == email).first()
    user.role = "admin"
    db.commit()
    db.refresh(user)
    return user

def test_admin_dashboard_unauthenticated(client: TestClient):
    client.cookies.clear()
    res = client.get("/api/v1/admin/dashboard")
    assert res.status_code == 401

def test_admin_dashboard_forbidden_for_normal_user(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "normal_user@example.com", "password": "Password123!"},
    )
    res = client.get("/api/v1/admin/dashboard")
    assert res.status_code == 403
    assert res.json()["detail"]["error"]["code"] == "FORBIDDEN"

def test_admin_dashboard_success(client: TestClient, db):
    create_admin_user(client, db, email="superadmin@example.com")
    res = client.get("/api/v1/admin/dashboard")
    assert res.status_code == 200
    data = res.json()
    assert "total_users" in data
    assert "active_subscriptions" in data
    assert "total_jobs" in data
    assert data["total_users"] >= 1

def test_admin_totp_2fa_lifecycle(client: TestClient, db):
    admin = create_admin_user(client, db, email="totp_admin@example.com")

    # 1. Setup 2FA
    res_setup = client.post("/api/v1/admin/2fa/setup")
    assert res_setup.status_code == 200
    setup_data = res_setup.json()
    secret = setup_data["secret"]
    assert "otpauth://" in setup_data["provisioning_uri"]

    # 2. Reject invalid code
    res_bad = client.post("/api/v1/admin/2fa/verify", json={"code": "000000"})
    assert res_bad.status_code == 400
    assert res_bad.json()["detail"]["error"]["code"] == "INVALID_2FA_CODE"

    # 3. Accept valid TOTP token
    totp = pyotp.TOTP(secret)
    valid_code = totp.now()

    res_good = client.post("/api/v1/admin/2fa/verify", json={"code": valid_code})
    assert res_good.status_code == 200
    assert res_good.json()["status"] == "success"

    # Verify admin in DB now has totp_enabled = True
    db.refresh(admin)
    assert admin.totp_enabled is True

def test_admin_user_management_and_audit_log(client: TestClient, db):
    admin = create_admin_user(client, db, email="audit_admin@example.com")

    # Create target user
    client.post(
        "/api/v1/auth/register",
        json={"email": "target_user@example.com", "password": "Password123!"},
    )
    target_user = db.query(User).filter(User.email == "target_user@example.com").first()

    # Re-login as admin
    client.post(
        "/api/v1/auth/login",
        json={"email": "audit_admin@example.com", "password": "AdminPassword123!"},
    )

    # List users
    res_users = client.get("/api/v1/admin/users")
    assert res_users.status_code == 200
    assert any(u["email"] == "target_user@example.com" for u in res_users.json())

    # Suspend user
    res_update = client.patch(
        f"/api/v1/admin/users/{target_user.id}",
        json={"status": "suspended"},
    )
    assert res_update.status_code == 200
    assert res_update.json()["status"] == "suspended"

    # Check audit log entry exists
    audit_entry = (
        db.query(AdminAuditLog)
        .filter(AdminAuditLog.target_id == str(target_user.id), AdminAuditLog.action == "update_user")
        .first()
    )
    assert audit_entry is not None
    assert audit_entry.admin_user_id == admin.id
    assert audit_entry.changes["status"]["new"] == "suspended"

def test_admin_tool_update_and_audit(client: TestClient, db):
    admin = create_admin_user(client, db, email="tool_admin@example.com")

    # Fetch tools
    res_tools = client.get("/api/v1/admin/tools")
    assert res_tools.status_code == 200
    tools = res_tools.json()
    assert len(tools) >= 1
    target_tool = tools[0]

    # Update tool configuration
    res_update = client.patch(
        f"/api/v1/admin/tools/{target_tool['id']}",
        json={"max_file_mb": 60, "enabled": False},
    )
    assert res_update.status_code == 200
    assert res_update.json()["max_file_mb"] == 60
    assert res_update.json()["enabled"] is False

    # Verify audit log
    audit_entry = (
        db.query(AdminAuditLog)
        .filter(AdminAuditLog.target_id == str(target_tool['id']), AdminAuditLog.action == "update_tool")
        .first()
    )
    assert audit_entry is not None
    assert audit_entry.admin_user_id == admin.id
    assert audit_entry.changes["max_file_mb"]["new"] == 60

def test_admin_get_audit_logs(client: TestClient, db):
    create_admin_user(client, db, email="viewer_admin@example.com")
    res = client.get("/api/v1/admin/audit-logs")
    assert res.status_code == 200
    assert isinstance(res.json(), list)


def test_admin_analytics_subscriptions_payments_and_health(client: TestClient, db):
    # Unauthenticated check
    client.cookies.clear()
    assert client.get("/api/v1/admin/analytics").status_code == 401
    assert client.get("/api/v1/admin/subscriptions").status_code == 401
    assert client.get("/api/v1/admin/payments").status_code == 401
    assert client.get("/api/v1/admin/system-health").status_code == 401

    # Non-admin user check
    client.post(
        "/api/v1/auth/register",
        json={"email": "nonadmin_metrics@example.com", "password": "Password123!"},
    )
    assert client.get("/api/v1/admin/analytics").status_code == 403
    assert client.get("/api/v1/admin/subscriptions").status_code == 403
    assert client.get("/api/v1/admin/payments").status_code == 403
    assert client.get("/api/v1/admin/system-health").status_code == 403

    # Admin check
    create_admin_user(client, db, email="metrics_admin@example.com")
    res_analytics = client.get("/api/v1/admin/analytics")
    assert res_analytics.status_code == 200
    analytics_data = res_analytics.json()
    assert "daily_metrics" in analytics_data
    assert len(analytics_data["daily_metrics"]) == 14
    assert "top_tools" in analytics_data
    assert "status_breakdown" in analytics_data

    res_subs = client.get("/api/v1/admin/subscriptions")
    assert res_subs.status_code == 200
    assert isinstance(res_subs.json(), list)

    res_pay = client.get("/api/v1/admin/payments")
    assert res_pay.status_code == 200
    assert isinstance(res_pay.json(), list)

    res_health = client.get("/api/v1/admin/system-health")
    assert res_health.status_code == 200
    health_data = res_health.json()
    assert health_data["api_status"] == "healthy"
    assert health_data["database_status"] == "healthy"

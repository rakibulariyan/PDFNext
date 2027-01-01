from fastapi.testclient import TestClient
from app.models.user import User


def _make_admin_and_login(client: TestClient, db, email: str = "cust360_admin@example.com") -> User:
    client.post("/api/v1/auth/register", json={"email": email, "password": "StrongAdminPass123!"})
    admin = db.query(User).filter(User.email == email).first()
    admin.role = "admin"
    db.commit()
    client.post("/api/v1/auth/login", json={"email": email, "password": "StrongAdminPass123!"})
    return admin


def test_admin_customers_summary_list_and_360_details(client: TestClient, db):
    admin = _make_admin_and_login(client, db, "cust360_adm1@example.com")

    # Create a regular customer
    client.post(
        "/api/v1/auth/register",
        json={"email": "alice_cust@example.com", "password": "StrongUserPass123!", "name": "Alice Doe"},
    )
    customer = db.query(User).filter(User.email == "alice_cust@example.com").first()

    # Re-login as admin
    client.post("/api/v1/auth/login", json={"email": admin.email, "password": "StrongAdminPass123!"})

    # Summary separates admins from customers
    s_res = client.get("/api/v1/admin/customers/summary")
    assert s_res.status_code == 200
    s_data = s_res.json()
    assert s_data["admin_count"] >= 1
    assert s_data["total_customers"] >= 1

    # Search by email & UUID
    l_email = client.get("/api/v1/admin/customers?q=alice_cust")
    assert l_email.status_code == 200
    assert any(c["email"] == "alice_cust@example.com" for c in l_email.json())

    l_uuid = client.get(f"/api/v1/admin/customers?q={customer.id}")
    assert l_uuid.status_code == 200
    assert len(l_uuid.json()) == 1

    # Customer 360 details must NOT expose secrets
    d_res = client.get(f"/api/v1/admin/customers/{customer.id}/details")
    assert d_res.status_code == 200
    d_text = d_res.text
    assert "password_hash" not in d_text
    assert "totp_secret" not in d_text
    assert "token_hash" not in d_text
    assert d_res.json()["profile"]["email"] == "alice_cust@example.com"


def test_final_admin_cannot_be_demoted_or_suspended(client: TestClient, db):
    # Remove any other admins in this isolated test DB session first
    db.query(User).filter(User.role == "admin").delete()
    db.commit()

    only_admin = _make_admin_and_login(client, db, "last_admin_only@example.com")

    demote_res = client.patch(f"/api/v1/admin/users/{only_admin.id}", json={"role": "user"})
    assert demote_res.status_code == 400
    assert demote_res.json()["detail"]["error"]["code"] == "LAST_ADMIN_PROTECTED"

    suspend_res = client.patch(f"/api/v1/admin/users/{only_admin.id}", json={"status": "suspended"})
    assert suspend_res.status_code == 400
    assert suspend_res.json()["detail"]["error"]["code"] == "LAST_ADMIN_PROTECTED"
    client.cookies.clear()

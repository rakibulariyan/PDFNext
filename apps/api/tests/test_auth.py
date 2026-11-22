import pytest
from fastapi.testclient import TestClient
from app.models.user import User
from app.models.user_session import UserSession
from app.models.guest_session import GuestSession
from app.models.job import Job
from app.models.tool import Tool
from app.core.security import GUEST_COOKIE_NAME
from app.core.auth_security import USER_COOKIE_NAME

def test_user_registration_success(client: TestClient, db):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "alice@example.com", "password": "SecurePassword123!", "name": "Alice"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["email"] == "alice@example.com"
    assert data["name"] == "Alice"
    assert data["role"] == "user"
    assert data["status"] == "active"
    assert "id" in data

    # Verify session cookie set
    assert USER_COOKIE_NAME in res.cookies

    # Verify password was hashed with Argon2 in DB
    user = db.query(User).filter(User.email == "alice@example.com").first()
    assert user is not None
    assert user.password_hash.startswith("$argon2")
    assert "SecurePassword123!" not in user.password_hash

def test_user_registration_duplicate_email(client: TestClient):
    # First registration
    client.post(
        "/api/v1/auth/register",
        json={"email": "duplicate@example.com", "password": "Password123!"},
    )
    # Second registration with same email
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "DUPLICATE@example.com", "password": "Password123!"},
    )
    assert res.status_code == 409
    assert res.json()["detail"]["error"]["code"] == "EMAIL_ALREADY_EXISTS"

def test_user_registration_short_password(client: TestClient):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": "short@example.com", "password": "short"},
    )
    assert res.status_code == 422

def test_user_login_success(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "bob@example.com", "password": "CorrectPassword123"},
    )

    # Clear cookies
    client.cookies.clear()

    # Login
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "bob@example.com", "password": "CorrectPassword123"},
    )
    assert res.status_code == 200
    assert res.json()["email"] == "bob@example.com"
    assert USER_COOKIE_NAME in res.cookies

def test_user_login_invalid_password(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "carol@example.com", "password": "CorrectPassword123"},
    )
    client.cookies.clear()

    res = client.post(
        "/api/v1/auth/login",
        json={"email": "carol@example.com", "password": "WrongPassword!"},
    )
    assert res.status_code == 401
    assert res.json()["detail"]["error"]["code"] == "INVALID_CREDENTIALS"

def test_user_login_nonexistent_email(client: TestClient):
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "AnyPassword123"},
    )
    assert res.status_code == 401
    assert res.json()["detail"]["error"]["code"] == "INVALID_CREDENTIALS"

def test_get_me_authenticated(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "dave@example.com", "password": "Password123!", "name": "Dave"},
    )
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 200
    assert res.json()["email"] == "dave@example.com"
    assert res.json()["name"] == "Dave"

def test_get_me_unauthenticated(client: TestClient):
    client.cookies.clear()
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401
    assert res.json()["detail"]["error"]["code"] == "UNAUTHORIZED"

def test_logout_revokes_session(client: TestClient, db):
    client.post(
        "/api/v1/auth/register",
        json={"email": "eve@example.com", "password": "Password123!"},
    )
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 200

    # Logout
    res_logout = client.post("/api/v1/auth/logout")
    assert res_logout.status_code == 200

    # Verify session revoked in DB
    user = db.query(User).filter(User.email == "eve@example.com").first()
    session = db.query(UserSession).filter(UserSession.user_id == user.id).first()
    assert session.revoked_at is not None

    # Subsequent /me should fail
    res_after = client.get("/api/v1/auth/me")
    assert res_after.status_code == 401

def test_link_guest_jobs_to_user_account(client: TestClient, db, tmp_path):
    # 1. Establish guest session and create a job
    guest_res = client.post("/api/v1/guest/session")
    guest_token = guest_res.cookies.get(GUEST_COOKIE_NAME)
    assert guest_token is not None

    # Create dummy pdf file for job
    test_pdf = tmp_path / "guest_input.pdf"
    test_pdf.write_bytes(b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF")

    job_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "compress-pdf",
            "storage_path": str(test_pdf),
            "original_name": "test.pdf",
            "size_bytes": len(test_pdf.read_bytes()),
            "preset": "ebook",
        },
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["job_id"]

    # 2. Register a new user while still having the guest cookie
    reg_res = client.post(
        "/api/v1/auth/register",
        json={"email": "frank@example.com", "password": "Password123!"},
    )
    assert reg_res.status_code == 201

    # 3. Call link-guest
    link_res = client.post("/api/v1/auth/link-guest")
    assert link_res.status_code == 200
    assert link_res.json()["linked_jobs_count"] >= 1

    # 4. Clear guest cookie and verify user can still query the job
    del client.cookies[GUEST_COOKIE_NAME]
    status_res = client.get(f"/api/v1/jobs/{job_id}")
    assert status_res.status_code == 200
    assert status_res.json()["job_id"] == job_id

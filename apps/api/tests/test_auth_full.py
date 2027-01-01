import os
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse, parse_qs
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

os.environ["ENVIRONMENT"] = "test"

from app.main import app
from app.db.session import SessionLocal
from app.models.user import User
from app.models.user_session import UserSession
from app.models.auth_extensions import (
    EmailVerificationToken,
    PasswordResetToken,
    OAuthState,
    UserAuthAccount,
)
from app.core.security import hash_token
from app.core.auth_security import (
    ADMIN_COOKIE_NAME,
    USER_COOKIE_NAME,
    hash_password,
    reset_rate_limits,
)
from app.core.config import settings


def _unique_email(prefix: str = "authfull") -> str:
    return f"{prefix}-{secrets.token_hex(4)}@example.com"


def test_register_normalize_terms_and_duplicate():
    reset_rate_limits()
    client = TestClient(app)
    email = _unique_email("reg")

    # Missing terms acceptance
    r_terms = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "name": "Test User", "accept_terms": False},
    )
    assert r_terms.status_code == 400

    # Valid registration with mixed-case email and whitespace
    r_ok = client.post(
        "/api/v1/auth/register",
        json={"email": f"  {email.upper()}  ", "password": "Password123!", "name": "Test User", "accept_terms": True},
    )
    assert r_ok.status_code == 201
    data = r_ok.json()
    assert data["email"] == email
    assert data["role"] == "user"
    assert data["email_verified"] is False
    assert data["has_password"] is True
    assert USER_COOKIE_NAME in client.cookies

    # Duplicate rejected
    r_dup = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "name": "Dup", "accept_terms": True},
    )
    assert r_dup.status_code == 409


def test_email_verification_flow():
    client = TestClient(app)
    email = _unique_email("verify")
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "Password123!", "name": "Verify User", "accept_terms": True},
    )
    assert r.status_code == 201
    user_id = r.json()["id"]

    # Insert known verification token
    raw_token = secrets.token_urlsafe(32)
    db = SessionLocal()
    try:
        import uuid
        db.add(
            EmailVerificationToken(
                user_id=uuid.UUID(user_id),
                email=email,
                token_hash=hash_token(raw_token),
                expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
            )
        )
        db.commit()
    finally:
        db.close()

    # Valid verification
    rv = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert rv.status_code == 200
    assert client.get("/api/v1/auth/me").json()["email_verified"] is True

    # Single-use: second attempt fails
    rv2 = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert rv2.status_code == 400


def test_forgot_and_reset_password_invalidates_sessions():
    client = TestClient(app)
    email = _unique_email("reset")
    r = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "OldPassword1!", "name": "Reset User", "accept_terms": True},
    )
    assert r.status_code == 201
    user_id = r.json()["id"]

    # Generic response for unknown email (anti-enumeration)
    rf_unknown = client.post("/api/v1/auth/forgot-password", json={"email": _unique_email("ghost")})
    rf_known = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert rf_unknown.status_code == 200
    assert rf_known.status_code == 200
    assert rf_unknown.json()["message"] == rf_known.json()["message"]

    # Create reset token directly for deterministic test
    raw_token = secrets.token_urlsafe(32)
    db = SessionLocal()
    try:
        import uuid
        db.add(
            PasswordResetToken(
                user_id=uuid.UUID(user_id),
                token_hash=hash_token(raw_token),
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()
    finally:
        db.close()

    # Weak password rejected (422 from schema min_length or 400 from complexity check)
    rw = client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "short"})
    assert rw.status_code in (400, 422)

    # Valid reset succeeds and revokes existing session
    rr = client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "NewPassword2!"})
    assert rr.status_code == 200

    # Old session cookie is now rejected
    me_after = client.get("/api/v1/auth/me")
    assert me_after.status_code == 401

    # Single-use reset token fails on reuse
    rr2 = client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "NewPassword3!"})
    assert rr2.status_code == 400

    # Login with new password succeeds
    login_ok = client.post("/api/v1/auth/login", json={"email": email, "password": "NewPassword2!", "remember_me": True})
    assert login_ok.status_code == 200


def test_google_oauth_pkce_no_drive_scope_and_account_creation():
    client = TestClient(app)
    g_email = _unique_email("google")
    g_sub = f"google-sub-{secrets.token_hex(6)}"

    with patch.object(settings, "GOOGLE_CLIENT_ID", "test-google-client-id"), \
         patch.object(settings, "GOOGLE_CLIENT_SECRET", "test-google-secret"):
        start_res = client.get("/api/v1/auth/google/start?return_to=/tools/merge-pdf", follow_redirects=False)
        assert start_res.status_code == 302
        location = start_res.headers["location"]
        parsed = urlparse(location)
        qs = parse_qs(parsed.query)
        assert "accounts.google.com" in parsed.netloc
        assert qs["code_challenge_method"] == ["S256"]
        scope = qs["scope"][0]
        assert "openid" in scope and "email" in scope and "profile" in scope
        assert "drive" not in scope.lower()
        state = qs["state"][0]

        with patch(
            "app.api.v1.endpoints.auth.exchange_and_validate_google_code",
            return_value={
                "provider_account_id": g_sub,
                "email": g_email,
                "name": "Google User",
                "avatar_url": "https://example.com/avatar.png",
                "email_verified": True,
            },
        ):
            cb_res = client.get(f"/api/v1/auth/google/callback?state={state}&code=mockcode", follow_redirects=False)
            assert cb_res.status_code == 302
            assert "/tools/merge-pdf" in cb_res.headers["location"]

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    profile = me.json()
    assert profile["email"] == g_email
    assert profile["email_verified"] is True
    assert "google" in profile["connected_providers"]
    assert profile["has_password"] is False

    # Cannot unlink the only auth method (Google with no password)
    unlink_fail = client.delete("/api/v1/auth/providers/google")
    assert unlink_fail.status_code == 400
    assert unlink_fail.json()["detail"]["error"]["code"] == "LAST_AUTH_METHOD"

    # Set password, then unlinking Google succeeds
    pw_res = client.post("/api/v1/auth/change-password", json={"new_password": "StrongPassword9!"})
    assert pw_res.status_code == 200
    unlink_ok = client.delete("/api/v1/auth/providers/google")
    assert unlink_ok.status_code == 200


def test_admin_auth_separation_and_stats():
    client = TestClient(app)
    user_email = _unique_email("stduser")
    admin_email = _unique_email("admuser")

    db = SessionLocal()
    try:
        std_u = User(email=user_email, name="Std", password_hash=hash_password("Password123!"), role="user", status="active")
        adm_u = User(email=admin_email, name="Adm", password_hash=hash_password("AdminPass123!"), role="admin", status="active")
        db.add_all([std_u, adm_u])
        db.commit()
    finally:
        db.close()

    # Standard user rejected from dedicated admin login
    r_deny = client.post("/api/v1/admin/auth/login", json={"email": user_email, "password": "Password123!"})
    assert r_deny.status_code == 403

    # Admin login issues isolated admin cookie
    r_adm = client.post("/api/v1/admin/auth/login", json={"email": admin_email, "password": "AdminPass123!"})
    assert r_adm.status_code == 200
    assert ADMIN_COOKIE_NAME in client.cookies

    stats_res = client.get("/api/v1/admin/users/stats")
    assert stats_res.status_code == 200
    assert stats_res.json()["total_users"] >= 2

    details_res = client.get("/api/v1/admin/users/details")
    assert details_res.status_code == 200
    assert len(details_res.json()) >= 2

    # Ensure no password hashes or tokens leaked
    payload_str = str(details_res.json())
    assert "password_hash" not in payload_str
    assert "token_hash" not in payload_str


def test_account_deletion_flow():
    client = TestClient(app)
    email = _unique_email("delete")
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "DeleteMe123!", "name": "Temp User", "accept_terms": True},
    )

    # Wrong confirmation rejected
    r_bad = client.request("DELETE", "/api/v1/auth/account", json={"password": "DeleteMe123!", "confirmation": "NOPE"})
    assert r_bad.status_code == 400

    # Correct confirmation deletes and invalidates session
    r_ok = client.request("DELETE", "/api/v1/auth/account", json={"password": "DeleteMe123!", "confirmation": "DELETE"})
    assert r_ok.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401

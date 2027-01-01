import secrets
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import pyotp
from fastapi.testclient import TestClient

from app.core.auth_security import ADMIN_COOKIE_NAME, hash_password
from app.core.security import hash_token
from app.models.admin_audit_log import AdminAuditLog
from app.models.auth_extensions import PasswordResetToken
from app.models.user import User
from app.models.user_session import UserSession


def _seed_admin(db, email: str, password: str = "OldAdminPass123!", totp_enabled: bool = False):
    secret = pyotp.random_base32() if totp_enabled else None
    user = User(
        email=email,
        name="Security Admin",
        password_hash=hash_password(password),
        auth_provider="email",
        role="admin",
        status="active",
        totp_enabled=totp_enabled,
        totp_secret=secret,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_admin_login_triggers_mfa_challenge_when_totp_enabled(client: TestClient, db):
    admin = _seed_admin(db, "mfa_gate@example.com", totp_enabled=True)
    client.cookies.clear()

    # Step 1: password login must NOT issue admin session cookie
    res = client.post(
        "/api/v1/admin/auth/login",
        json={"email": admin.email, "password": "OldAdminPass123!"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mfa_required"] is True
    assert body["mfa_token"]
    assert ADMIN_COOKIE_NAME not in res.cookies

    # Step 2: invalid 6-digit code rejected
    bad_mfa = client.post(
        "/api/v1/admin/auth/2fa/challenge",
        json={"mfa_token": body["mfa_token"], "code": "000000"},
    )
    assert bad_mfa.status_code == 401
    assert bad_mfa.json()["detail"]["error"]["code"] == "INVALID_2FA_CODE"

    # Step 3: tampered MFA token rejected
    tampered = client.post(
        "/api/v1/admin/auth/2fa/challenge",
        json={"mfa_token": body["mfa_token"] + "x", "code": pyotp.TOTP(admin.totp_secret).now()},
    )
    assert tampered.status_code == 401

    # Step 4: valid TOTP code grants isolated admin session cookie
    valid_code = pyotp.TOTP(admin.totp_secret).now()
    good_mfa = client.post(
        "/api/v1/admin/auth/2fa/challenge",
        json={"mfa_token": body["mfa_token"], "code": valid_code},
    )
    assert good_mfa.status_code == 200
    assert good_mfa.json()["role"] == "admin"
    assert ADMIN_COOKIE_NAME in good_mfa.cookies

    me_res = client.get("/api/v1/admin/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["email"] == admin.email


def test_admin_forgot_password_prevents_enumeration(client: TestClient, db):
    admin = _seed_admin(db, "recover_admin@example.com")
    # Seed a normal non-admin user too
    normal = User(
        email="regular_user@example.com",
        name="Regular",
        password_hash=hash_password("UserPass123!"),
        auth_provider="email",
        role="user",
        status="active",
    )
    db.add(normal)
    db.commit()

    with patch("app.api.v1.endpoints.admin.send_admin_password_reset_email") as mock_send:
        r_unknown = client.post(
            "/api/v1/admin/auth/forgot-password",
            json={"email": "nobody@example.com"},
        )
        r_normal = client.post(
            "/api/v1/admin/auth/forgot-password",
            json={"email": "regular_user@example.com"},
        )
        r_admin = client.post(
            "/api/v1/admin/auth/forgot-password",
            json={"email": admin.email},
        )

        # Identical generic message for all three (no account enumeration)
        assert r_unknown.status_code == 200
        assert r_normal.status_code == 200
        assert r_admin.status_code == 200
        assert r_unknown.json()["message"] == r_normal.json()["message"] == r_admin.json()["message"]

        # Only the active admin gets a reset email and token
        assert mock_send.call_count == 1
        assert db.query(PasswordResetToken).filter(PasswordResetToken.user_id == normal.id).count() == 0
        assert db.query(PasswordResetToken).filter(PasswordResetToken.user_id == admin.id).count() == 1


def test_admin_reset_password_lifecycle_revokes_sessions_and_preserves_totp(client: TestClient, db):
    admin = _seed_admin(db, "reset_lifecycle@example.com", totp_enabled=True)
    orig_secret = admin.totp_secret

    # Create an active admin session that must be revoked on reset
    existing_session = UserSession(
        user_id=admin.id,
        token_hash=hash_token(secrets.token_urlsafe(32)),
        auth_scope="admin",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=12),
    )
    db.add(existing_session)

    # Create an expired token
    expired_raw = secrets.token_urlsafe(32)
    db.add(
        PasswordResetToken(
            user_id=admin.id,
            token_hash=hash_token(expired_raw),
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
        )
    )

    # Create a valid token
    valid_raw = secrets.token_urlsafe(32)
    db.add(
        PasswordResetToken(
            user_id=admin.id,
            token_hash=hash_token(valid_raw),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=25),
        )
    )
    db.commit()

    # Validate expired fails
    val_exp = client.post(
        "/api/v1/admin/auth/reset-password/validate",
        json={"token": expired_raw},
    )
    assert val_exp.status_code == 200
    assert val_exp.json()["valid"] is False

    # Validate valid succeeds without consuming
    val_ok = client.post(
        "/api/v1/admin/auth/reset-password/validate",
        json={"token": valid_raw},
    )
    assert val_ok.status_code == 200
    assert val_ok.json()["valid"] is True

    # Weak password rejected
    weak_res = client.post(
        "/api/v1/admin/auth/reset-password",
        json={"token": valid_raw, "new_password": "password"},
    )
    assert weak_res.status_code == 400
    assert weak_res.json()["detail"]["error"]["code"] == "WEAK_PASSWORD"

    # Reset succeeds
    with patch("app.api.v1.endpoints.admin.send_admin_password_changed_email") as mock_notice:
        reset_res = client.post(
            "/api/v1/admin/auth/reset-password",
            json={"token": valid_raw, "new_password": "NewStrongAdminPass99!"},
        )
        assert reset_res.status_code == 200
        assert mock_notice.call_count == 1

    # Reusing the same token must fail
    reuse_res = client.post(
        "/api/v1/admin/auth/reset-password",
        json={"token": valid_raw, "new_password": "AnotherStrongPass88!"},
    )
    assert reuse_res.status_code == 400
    assert reuse_res.json()["detail"]["error"]["code"] == "RESET_TOKEN_INVALID"

    # Previous session must be revoked
    db.refresh(existing_session)
    assert existing_session.revoked_at is not None

    # TOTP MFA must remain enabled and unchanged (never bypassed)
    db.refresh(admin)
    assert admin.totp_enabled is True
    assert admin.totp_secret == orig_secret

    # Audit log entry recorded
    audit = (
        db.query(AdminAuditLog)
        .filter(
            AdminAuditLog.admin_user_id == admin.id,
            AdminAuditLog.action == "admin_password_reset_completed",
        )
        .first()
    )
    assert audit is not None

    # Logging in with the NEW password still triggers MFA challenge
    login_res = client.post(
        "/api/v1/admin/auth/login",
        json={"email": admin.email, "password": "NewStrongAdminPass99!"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["mfa_required"] is True

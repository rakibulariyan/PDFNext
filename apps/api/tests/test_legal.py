from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.core.auth_security import USER_COOKIE_NAME
from app.core.security import hash_token
from app.models.user import User
from app.models.user_session import UserSession


def _make_session(db: Session, email: str, role: str) -> str:
    user = User(name=email, email=email, password_hash="x", role=role, status="active")
    db.add(user)
    db.commit()
    db.refresh(user)
    token = f"tok-{email}"
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(token),
            expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
        )
    )
    db.commit()
    return token


def test_public_legal_endpoints_and_admin_revision_workflow(client: TestClient, db: Session):
    for slug in ("privacy-policy", "terms-of-service", "refund-policy"):
        r = client.get(f"/api/v1/legal/{slug}")
        assert r.status_code == 200
        data = r.json()
        assert data["slug"] == slug
        assert len(data["sections"]) >= 8

    # Non-admin denied
    user_tok = _make_session(db, "legal-user@example.com", "user")
    client.cookies.set(USER_COOKIE_NAME, user_tok)
    assert client.get("/api/v1/admin/legal").status_code == 403

    # Admin can update and create revision
    admin_tok = _make_session(db, "legal-admin@example.com", "admin")
    client.cookies.set(USER_COOKIE_NAME, admin_tok)

    detail = client.get("/api/v1/admin/legal/refund-policy")
    assert detail.status_code == 200
    orig = detail.json()
    assert orig["version"] == 1
    assert len(orig["revisions"]) == 1

    # Update to v2
    upd = client.put(
        "/api/v1/admin/legal/refund-policy",
        json={
            "title": "Refund Policy (Updated)",
            "description": orig["description"],
            "last_updated_label": "November 27, 2026",
            "sections": orig["sections"],
            "is_published": True,
            "change_note": "Clarified billing note",
        },
    )
    assert upd.status_code == 200
    v2 = upd.json()
    assert v2["version"] == 2
    assert len(v2["revisions"]) == 2

    # Public reflects v2
    pub = client.get("/api/v1/legal/refund-policy")
    assert pub.status_code == 200
    assert pub.json()["title"] == "Refund Policy (Updated)"

    # Restore v1
    v1_rev_id = next(r["id"] for r in v2["revisions"] if r["version"] == 1)
    restored = client.post(f"/api/v1/admin/legal/refund-policy/restore/{v1_rev_id}")
    assert restored.status_code == 200
    assert restored.json()["version"] == 3
    assert restored.json()["title"] == "Refund Policy"

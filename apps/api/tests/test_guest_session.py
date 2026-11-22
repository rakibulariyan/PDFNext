from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.models.guest_session import GuestSession

def test_issue_guest_session(client, db):
    response = client.post("/api/v1/guest/session")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "guest_session_id" in data
    assert "expires_at" in data

    # Verify cookie was set
    assert GUEST_COOKIE_NAME in response.cookies
    raw_token = response.cookies[GUEST_COOKIE_NAME]

    # Verify database has hash of the token, NEVER raw token
    session_row = db.query(GuestSession).first()
    assert session_row is not None
    assert session_row.token_hash == hash_token(raw_token)
    assert raw_token != session_row.token_hash

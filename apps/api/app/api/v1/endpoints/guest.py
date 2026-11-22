from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.security import get_current_guest_session, create_guest_session
from app.models.guest_session import GuestSession

router = APIRouter()

@router.post("/session")
def issue_guest_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Creates or returns a high-entropy guest session.
    Sets a Secure, HttpOnly, SameSite cookie and stores only the token hash.
    """
    session = create_guest_session(db, request, response)
    return {
        "status": "success",
        "guest_session_id": str(session.id),
        "expires_at": session.expires_at.isoformat(),
    }

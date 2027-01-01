import uuid
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.auth_security import get_optional_current_user
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.db.session import get_db
from app.models.guest_session import GuestSession
from app.models.user import User
from app.services.marketing_service import get_active_campaigns_for_visitor, record_campaign_event

router = APIRouter()


class CampaignEventRequest(BaseModel):
    campaign_id: uuid.UUID
    event_type: str = Field(..., max_length=30)
    metadata_json: Optional[Dict[str, Any]] = None


def _resolve_owner(request: Request, db: Session, current_user: Optional[User]):
    if current_user:
        return current_user.id, None
    raw_guest = request.cookies.get(GUEST_COOKIE_NAME)
    if not raw_guest:
        return None, None
    guest = db.query(GuestSession).filter(GuestSession.token_hash == hash_token(raw_guest)).first()
    return None, guest.id if guest else None


@router.get("/active")
def get_active_campaigns(
    page_path: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    return get_active_campaigns_for_visitor(
        db=db,
        user_id=current_user.id if current_user else None,
        page_path=page_path,
    )


@router.post("/events")
def log_campaign_event(
    req: CampaignEventRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    try:
        ev = record_campaign_event(
            db=db,
            campaign_id=req.campaign_id,
            event_type=req.event_type,
            user_id=user_id,
            guest_session_id=guest_id,
            metadata_json=req.metadata_json,
        )
        return {"id": str(ev.id), "event_type": ev.event_type}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"error": {"code": "INVALID_EVENT", "message": str(exc)}})

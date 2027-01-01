import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.auth_security import get_optional_current_user
from app.core.config import settings
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.db.session import get_db
from app.models.guest_session import GuestSession
from app.models.monetization import Coupon, MarketingCampaign
from app.models.user import User
from app.services.coupon_service import claim_coupon_for_owner
from app.services.marketing_service import (
    compute_campaign_status,
    get_active_campaigns_for_visitor,
    record_campaign_event,
    serialize_campaign_for_visitor,
)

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


def _ensure_guest_session(request: Request, response: Response, db: Session) -> uuid.UUID:
    raw_guest = request.cookies.get(GUEST_COOKIE_NAME)
    if raw_guest:
        guest = db.query(GuestSession).filter(GuestSession.token_hash == hash_token(raw_guest)).first()
        if guest:
            return guest.id

    new_token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    guest = GuestSession(
        token_hash=hash_token(new_token),
        expires_at=now + timedelta(days=30),
    )
    db.add(guest)
    db.commit()
    db.refresh(guest)

    response.set_cookie(
        key=GUEST_COOKIE_NAME,
        value=new_token,
        max_age=30 * 86400,
        httponly=True,
        samesite="lax",
        secure=(settings.ENVIRONMENT == "production"),
        path="/",
    )
    return guest.id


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


@router.get("/campaigns/{campaign_id}/preview")
def preview_campaign_offer(
    campaign_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    """Returns live validated campaign & linked coupon metadata for pricing auto-apply."""
    campaign = db.query(MarketingCampaign).filter(MarketingCampaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail={"error": {"code": "CAMPAIGN_NOT_FOUND", "message": "Campaign not found."}})
    st = compute_campaign_status(campaign)
    if st != "active":
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "CAMPAIGN_INACTIVE", "message": f"This offer is currently {st}."}},
        )
    return serialize_campaign_for_visitor(db, campaign)


@router.post("/campaigns/{campaign_id}/claim")
def claim_campaign_offer(
    campaign_id: uuid.UUID,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Claims a marketing campaign offer for either an authenticated user OR a first-time guest.
    Automatically issues a secure guest_session cookie if needed so claims ALWAYS succeed
    and persist through login / registration / Google OAuth into /pricing checkout.
    """
    campaign = db.query(MarketingCampaign).filter(MarketingCampaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail={"error": {"code": "CAMPAIGN_NOT_FOUND", "message": "Campaign not found."}})

    st = compute_campaign_status(campaign)
    if st != "active":
        raise HTTPException(
            status_code=400,
            detail={"error": {"code": "CAMPAIGN_INACTIVE", "message": f"This promotional offer is {st}."}},
        )

    user_id = current_user.id if current_user else None
    guest_id = None if user_id else _ensure_guest_session(request, response, db)

    coupon_code = None
    if campaign.coupon_id:
        coupon = db.query(Coupon).filter(Coupon.id == campaign.coupon_id, Coupon.is_active.is_(True)).first()
        if not coupon:
            raise HTTPException(
                status_code=400,
                detail={"error": {"code": "COUPON_INACTIVE", "message": "The coupon linked to this campaign is no longer active."}},
            )
        claim_coupon_for_owner(
            db=db,
            code=coupon.code,
            user_id=user_id,
            guest_session_id=guest_id,
            campaign_id=campaign.id,
        )
        coupon_code = coupon.code

    record_campaign_event(
        db=db,
        campaign_id=campaign.id,
        event_type="claim",
        user_id=user_id,
        guest_session_id=guest_id,
        metadata_json={"coupon_code": coupon_code} if coupon_code else None,
    )

    serialized = serialize_campaign_for_visitor(db, campaign)
    return {
        "claimed": True,
        "campaign_id": str(campaign.id),
        "coupon_code": coupon_code,
        "discount_label": serialized["discount_label"],
        "redirect_url": f"/pricing?campaign={campaign.id}",
    }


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

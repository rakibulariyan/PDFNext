import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.auth_security import get_optional_current_user
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.db.session import get_db
from app.models.guest_session import GuestSession
from app.models.monetization import Coupon, CouponClaim
from app.models.plan import Plan
from app.models.user import User
from app.api.v1.endpoints.plans import ensure_default_plans
from app.services.coupon_service import claim_coupon_for_owner, validate_and_compute_discount

router = APIRouter()


class ValidateCouponRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64)
    plan_code: str = Field(..., min_length=1, max_length=50)
    billing_interval: str = Field(default="month")


class ClaimCouponRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64)
    campaign_id: Optional[uuid.UUID] = None


def _resolve_owner(request: Request, db: Session, current_user: Optional[User]):
    if current_user:
        return current_user.id, None
    raw_guest = request.cookies.get(GUEST_COOKIE_NAME)
    if not raw_guest:
        return None, None
    guest = db.query(GuestSession).filter(GuestSession.token_hash == hash_token(raw_guest)).first()
    return None, guest.id if guest else None


def _split_err(exc: ValueError):
    msg = str(exc)
    if ":" in msg:
        code, human = msg.split(":", 1)
        return code.strip(), human.strip()
    return "COUPON_INVALID", msg


@router.post("/validate")
def validate_coupon(
    req: ValidateCouponRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    ensure_default_plans(db)
    plan = db.query(Plan).filter(Plan.code == req.plan_code, Plan.is_active.is_(True)).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "PLAN_NOT_FOUND", "message": "Selected plan not found."}},
        )
    if current_user is not None:
        from datetime import datetime, timezone
        from app.models.subscription import Subscription

        now = datetime.now(timezone.utc)
        active_subs = (
            db.query(Subscription)
            .filter(
                Subscription.user_id == current_user.id,
                Subscription.status.in_(["active", "authenticated", "complimentary"]),
            )
            .all()
        )
        target_interval = (req.billing_interval or "month").lower()
        for s in active_subs:
            end_dt = s.current_period_end
            if end_dt and not end_dt.tzinfo:
                end_dt = end_dt.replace(tzinfo=timezone.utc)
            if end_dt and end_dt <= now:
                continue
            if s.plan_id == plan.id and (s.billing_interval or "month").lower() == target_interval:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "error": {
                            "code": "ACTIVE_SUBSCRIPTION_EXISTS",
                            "message": "You already have an active subscription for this plan. Coupons cannot be applied to a duplicate purchase.",
                        }
                    },
                )

    try:
        return validate_and_compute_discount(
            db=db,
            code=req.code,
            plan=plan,
            billing_interval=req.billing_interval,
            user_id=current_user.id if current_user else None,
        )
    except ValueError as exc:
        code, human = _split_err(exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": code, "message": human}},
        )


@router.post("/claim")
def claim_coupon(
    req: ClaimCouponRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    if not user_id and not guest_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": {"code": "SESSION_REQUIRED", "message": "Session required to claim coupon."}},
        )
    try:
        claim = claim_coupon_for_owner(db, req.code, user_id, guest_id, req.campaign_id)
        coupon = db.query(Coupon).filter(Coupon.id == claim.coupon_id).first()
        if current_user and coupon:
            try:
                from app.services.email_hub import queue_coupon_claimed_email
                queue_coupon_claimed_email(db, current_user, coupon.code, coupon.name)
            except Exception:
                pass
        return {
            "claim_id": str(claim.id),
            "code": coupon.code if coupon else req.code.upper(),
            "name": coupon.name if coupon else req.code.upper(),
            "status": claim.status,
            "claimed_at": claim.claimed_at.isoformat(),
        }
    except ValueError as exc:
        code, human = _split_err(exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": code, "message": human}},
        )


@router.get("/claimed")
def list_claimed_coupons(
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    if not user_id and not guest_id:
        return []
    q = db.query(CouponClaim).filter(CouponClaim.status == "claimed")
    if user_id:
        q = q.filter(CouponClaim.user_id == user_id)
    else:
        q = q.filter(CouponClaim.guest_session_id == guest_id)

    results = []
    for cl in q.order_by(CouponClaim.claimed_at.desc()).all():
        cp = db.query(Coupon).filter(Coupon.id == cl.coupon_id).first()
        if not cp:
            continue
        results.append(
            {
                "claim_id": str(cl.id),
                "code": cp.code,
                "name": cp.name,
                "discount_type": cp.discount_type,
                "discount_value": int(cp.discount_value),
                "currency": cp.currency,
                "public_description": cp.public_description,
                "expires_at": cp.expires_at.isoformat() if cp.expires_at else None,
                "claimed_at": cl.claimed_at.isoformat(),
            }
        )
    return results


@router.delete("/claimed/{claim_id}")
def remove_claimed_coupon(
    claim_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    cl = db.query(CouponClaim).filter(CouponClaim.id == claim_id).first()
    if not cl:
        raise HTTPException(status_code=404, detail={"error": {"code": "CLAIM_NOT_FOUND", "message": "Claim not found."}})
    if (user_id and cl.user_id != user_id) or (not user_id and cl.guest_session_id != guest_id):
        raise HTTPException(status_code=403, detail={"error": {"code": "FORBIDDEN", "message": "Not authorized."}})
    cl.status = "removed"
    db.commit()
    return {"message": "Coupon removed."}

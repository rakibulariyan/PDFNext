import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models.monetization import Coupon, CouponClaim, CouponRedemption
from app.models.plan import Plan
from app.models.subscription import Subscription


def _ensure_tz(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def compute_plan_price_minor(plan: Plan, billing_interval: str = "month") -> int:
    interval = (billing_interval or "month").lower()
    if interval == "year" and plan.annual_price_minor is not None:
        return int(plan.annual_price_minor)
    if interval == "quarter" and plan.quarterly_price_minor is not None:
        return int(plan.quarterly_price_minor)
    if interval == "month" and plan.monthly_price_minor is not None:
        return int(plan.monthly_price_minor)
    return int(plan.amount_minor)


def validate_and_compute_discount(
    db: Session,
    code: str,
    plan: Plan,
    billing_interval: str = "month",
    user_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    """
    Server-authoritative coupon validation & integer minor-unit discount computation.
    Raises ValueError with a safe error code if invalid.
    """
    norm_code = (code or "").strip().upper()
    if not norm_code:
        raise ValueError("COUPON_REQUIRED:Please enter a coupon code.")

    coupon = db.query(Coupon).filter(Coupon.code == norm_code).first()
    if not coupon or not coupon.is_active:
        raise ValueError("COUPON_INVALID:This coupon code is invalid or inactive.")

    now = datetime.now(timezone.utc)
    starts_at = _ensure_tz(coupon.starts_at)
    expires_at = _ensure_tz(coupon.expires_at)

    if starts_at and now < starts_at:
        raise ValueError("COUPON_NOT_STARTED:This coupon is not active yet.")
    if expires_at and now >= expires_at:
        raise ValueError("COUPON_EXPIRED:This coupon has expired.")

    if coupon.total_redemption_limit is not None and coupon.redemption_count >= coupon.total_redemption_limit:
        raise ValueError("COUPON_EXHAUSTED:This coupon has reached its redemption limit.")

    if coupon.applicable_plans and plan.code not in coupon.applicable_plans:
        raise ValueError("COUPON_PLAN_INELIGIBLE:This coupon does not apply to the selected plan.")

    interval = (billing_interval or "month").lower()
    if coupon.applicable_intervals and interval not in coupon.applicable_intervals:
        raise ValueError("COUPON_INTERVAL_INELIGIBLE:This coupon does not apply to the selected billing interval.")

    if user_id is not None:
        user_redemptions = (
            db.query(CouponRedemption)
            .filter(CouponRedemption.coupon_id == coupon.id, CouponRedemption.user_id == user_id)
            .count()
        )
        if user_redemptions >= coupon.per_user_redemption_limit:
            raise ValueError("COUPON_ALREADY_USED:You have already redeemed this coupon.")

        if coupon.eligible_segment == "new_customers":
            has_any_sub = db.query(Subscription).filter(Subscription.user_id == user_id).count() > 0
            if has_any_sub:
                raise ValueError("COUPON_SEGMENT_INELIGIBLE:This coupon is for new subscribers only.")
        elif coupon.eligible_segment == "existing_customers":
            has_any_sub = db.query(Subscription).filter(Subscription.user_id == user_id).count() > 0
            if not has_any_sub:
                raise ValueError("COUPON_SEGMENT_INELIGIBLE:This coupon is for existing subscribers only.")

    original_minor = compute_plan_price_minor(plan, interval)
    if original_minor < coupon.min_purchase_minor:
        raise ValueError("COUPON_MIN_PURCHASE:Order total does not meet the minimum amount for this coupon.")

    if coupon.currency.upper() != plan.currency.upper():
        raise ValueError("COUPON_CURRENCY_MISMATCH:Coupon currency does not match the selected plan.")

    discount_minor = 0
    if coupon.discount_type == "percentage":
        pct = max(0, min(100, int(coupon.discount_value)))
        discount_minor = (original_minor * pct) // 100
    elif coupon.discount_type == "fixed":
        discount_minor = max(0, int(coupon.discount_value))
    elif coupon.discount_type == "free_access":
        discount_minor = original_minor
    elif coupon.discount_type == "trial_extension":
        discount_minor = 0

    if coupon.max_discount_minor is not None:
        discount_minor = min(discount_minor, int(coupon.max_discount_minor))

    # Never allow negative checkout totals
    discount_minor = min(discount_minor, original_minor)
    final_minor = max(0, original_minor - discount_minor)

    return {
        "coupon_id": str(coupon.id),
        "code": coupon.code,
        "name": coupon.name,
        "discount_type": coupon.discount_type,
        "discount_value": int(coupon.discount_value),
        "duration": coupon.duration,
        "currency": plan.currency,
        "original_minor": original_minor,
        "discount_minor": discount_minor,
        "final_minor": final_minor,
        "public_description": coupon.public_description,
    }


def claim_coupon_for_owner(
    db: Session,
    code: str,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
    campaign_id: Optional[uuid.UUID] = None,
) -> CouponClaim:
    if user_id is None and guest_session_id is None:
        raise ValueError("OWNER_REQUIRED:A user or guest session is required to claim a coupon.")

    coupon = db.query(Coupon).filter(Coupon.code == code.strip().upper(), Coupon.is_active.is_(True)).first()
    if not coupon:
        raise ValueError("COUPON_INVALID:Coupon not found or inactive.")

    now = datetime.now(timezone.utc)
    expires_at = _ensure_tz(coupon.expires_at)
    if expires_at and now >= expires_at:
        raise ValueError("COUPON_EXPIRED:This coupon has expired.")

    existing_q = db.query(CouponClaim).filter(
        CouponClaim.coupon_id == coupon.id,
        CouponClaim.status == "claimed",
    )
    if user_id is not None:
        existing_q = existing_q.filter(CouponClaim.user_id == user_id)
    else:
        existing_q = existing_q.filter(CouponClaim.guest_session_id == guest_session_id)
    existing = existing_q.first()
    if existing:
        return existing

    claim = CouponClaim(
        coupon_id=coupon.id,
        campaign_id=campaign_id,
        user_id=user_id,
        guest_session_id=None if user_id else guest_session_id,
        status="claimed",
        claimed_at=now,
    )
    db.add(claim)
    db.commit()
    db.refresh(claim)
    return claim


def migrate_guest_claims_to_user(
    db: Session,
    guest_session_id: uuid.UUID,
    user_id: uuid.UUID,
) -> int:
    claims = (
        db.query(CouponClaim)
        .filter(CouponClaim.guest_session_id == guest_session_id)
        .all()
    )
    for cl in claims:
        cl.user_id = user_id
        cl.guest_session_id = None
    if claims:
        db.commit()
    return len(claims)


def finalize_coupon_redemption(
    db: Session,
    coupon_id: uuid.UUID,
    user_id: uuid.UUID,
    original_minor: int,
    discount_minor: int,
    final_minor: int,
    currency: str,
    subscription_id: Optional[uuid.UUID] = None,
    payment_id: Optional[uuid.UUID] = None,
) -> CouponRedemption:
    """
    Atomically increments coupon redemption_count using conditional update
    to prevent concurrent over-redemption.
    """
    coupon = db.query(Coupon).filter(Coupon.id == coupon_id).with_for_update().first()
    if not coupon:
        raise ValueError("COUPON_INVALID:Coupon not found.")
    if coupon.total_redemption_limit is not None and coupon.redemption_count >= coupon.total_redemption_limit:
        raise ValueError("COUPON_EXHAUSTED:Coupon has reached its redemption limit.")

    coupon.redemption_count += 1
    redemption = CouponRedemption(
        coupon_id=coupon.id,
        user_id=user_id,
        subscription_id=subscription_id,
        payment_id=payment_id,
        original_minor=original_minor,
        discount_minor=discount_minor,
        final_minor=final_minor,
        currency=currency,
    )
    db.add(redemption)

    # Mark matching claim as redeemed
    claim = (
        db.query(CouponClaim)
        .filter(
            CouponClaim.coupon_id == coupon.id,
            CouponClaim.user_id == user_id,
            CouponClaim.status == "claimed",
        )
        .first()
    )
    if claim:
        claim.status = "redeemed"

    db.commit()
    db.refresh(redemption)
    return redemption

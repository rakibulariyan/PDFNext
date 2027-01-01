from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models.monetization import Coupon, CouponRedemption
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.services.coupon_service import finalize_coupon_redemption
from app.services.razorpay import (
    fetch_razorpay_order_payments,
    fetch_razorpay_payment,
)


def interval_to_days(billing_interval: Optional[str]) -> int:
    iv = (billing_interval or "month").lower()
    if iv in ("year", "annual", "yearly"):
        return 365
    if iv in ("quarter", "quarterly"):
        return 90
    return 30


def _infer_billing_interval(payment: Payment, sub: Optional[Subscription]) -> str:
    if payment.billing_interval:
        return payment.billing_interval.lower()
    if sub and sub.billing_interval:
        return sub.billing_interval.lower()
    if sub and sub.plan:
        annual = getattr(sub.plan, "annual_price_minor", None)
        quarterly = getattr(sub.plan, "quarterly_price_minor", None)
        orig = payment.original_amount_minor or payment.amount_minor
        if annual and orig >= annual:
            return "year"
        if quarterly and orig >= quarterly:
            return "quarter"
    return "month"


def _record_coupon_redemption_idempotent(
    db: Session,
    payment: Payment,
    sub: Optional[Subscription],
) -> bool:
    """
    Records a CouponRedemption exactly once for a captured payment.
    Returns True if a new redemption was recorded, False if already present or no coupon.
    """
    coupon_id = payment.coupon_id
    if not coupon_id and payment.coupon_code:
        c = db.query(Coupon).filter(Coupon.code == payment.coupon_code.strip().upper()).first()
        if c:
            coupon_id = c.id
            payment.coupon_id = c.id
    if not coupon_id and sub and sub.coupon_code:
        c = db.query(Coupon).filter(Coupon.code == sub.coupon_code.strip().upper()).first()
        if c:
            coupon_id = c.id
            payment.coupon_id = c.id
            payment.coupon_code = c.code

    if not coupon_id:
        return False

    existing = (
        db.query(CouponRedemption)
        .filter(
            CouponRedemption.coupon_id == coupon_id,
            CouponRedemption.user_id == payment.user_id,
            CouponRedemption.payment_id == payment.id,
        )
        .first()
    )
    if existing:
        return False

    if sub:
        existing_sub = (
            db.query(CouponRedemption)
            .filter(
                CouponRedemption.coupon_id == coupon_id,
                CouponRedemption.user_id == payment.user_id,
                CouponRedemption.subscription_id == sub.id,
            )
            .first()
        )
        if existing_sub:
            return False

    original_minor = int(payment.original_amount_minor or payment.amount_minor)
    discount_minor = int(payment.discount_minor or max(0, original_minor - int(payment.amount_minor)))
    final_minor = int(payment.amount_minor)

    finalize_coupon_redemption(
        db=db,
        coupon_id=coupon_id,
        user_id=payment.user_id,
        original_minor=original_minor,
        discount_minor=discount_minor,
        final_minor=final_minor,
        currency=payment.currency or "INR",
        subscription_id=sub.id if sub else None,
        payment_id=payment.id,
    )
    return True


def finalize_captured_payment(
    db: Session,
    payment: Payment,
    rzp_payment_id: Optional[str] = None,
    captured_amount_minor: Optional[int] = None,
    payment_method: Optional[str] = None,
    verification_status: str = "signature_verified",
    gateway_fee_minor: Optional[int] = None,
    gateway_tax_minor: Optional[int] = None,
    captured_at: Optional[datetime] = None,
    invoice_number: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Single authoritative, idempotent capture handler shared by:
    - POST /api/v1/billing/verify-payment
    - POST /api/v1/webhooks/razorpay
    - POST /api/v1/admin/payments/{id}/reconcile
    """
    now = datetime.now(timezone.utc)
    already_captured = payment.status == "captured"

    if rzp_payment_id:
        payment.provider_payment_id = rzp_payment_id
    if captured_amount_minor is not None and captured_amount_minor > 0:
        # Preserve original amount before overwriting with actual captured amount
        if payment.original_amount_minor is None:
            payment.original_amount_minor = payment.amount_minor
        payment.amount_minor = int(captured_amount_minor)
    if payment.original_amount_minor is None:
        payment.original_amount_minor = payment.amount_minor
    if payment.discount_minor is None:
        payment.discount_minor = max(0, int(payment.original_amount_minor) - int(payment.amount_minor))
    if payment_method:
        payment.payment_method = str(payment_method).lower()[:40]
    if gateway_fee_minor is not None:
        payment.gateway_fee_minor = int(gateway_fee_minor)
    if gateway_tax_minor is not None:
        payment.gateway_tax_minor = int(gateway_tax_minor)
    if invoice_number and not payment.invoice_number:
        payment.invoice_number = invoice_number

    if payment.status not in ("refunded", "partially_refunded"):
        payment.status = "captured"
    payment.verification_status = verification_status
    payment.captured_at = payment.captured_at or captured_at or now
    payment.error_description = None

    sub: Optional[Subscription] = None
    if payment.subscription_id:
        sub = (
            db.query(Subscription)
            .filter(Subscription.id == payment.subscription_id)
            .first()
        )
    elif payment.provider_order_id:
        sub = (
            db.query(Subscription)
            .filter(Subscription.provider_subscription_id == payment.provider_order_id)
            .first()
        )
        if sub:
            payment.subscription_id = sub.id

    if sub and sub.status not in ("cancelled", "refunded", "revoked"):
        iv = _infer_billing_interval(payment, sub)
        days = interval_to_days(iv)
        if sub.status != "active" or not sub.current_period_end:
            sub.status = "active"
            sub.current_period_start = sub.current_period_start or (captured_at or now)
            sub.current_period_end = sub.current_period_start + timedelta(days=days)
        sub.billing_interval = iv
        sub.original_amount_minor = payment.original_amount_minor
        sub.discount_minor = payment.discount_minor or 0
        sub.paid_amount_minor = payment.amount_minor
        if payment.coupon_code and not sub.coupon_code:
            sub.coupon_code = payment.coupon_code
        sub.updated_at = now

    db.commit()
    db.refresh(payment)

    redeemed = False
    try:
        redeemed = _record_coupon_redemption_idempotent(db, payment, sub)
    except Exception:
        redeemed = False

    # Attribute verified captured payment to originating marketing campaign (idempotent)
    if payment.coupon_id and payment.status == "captured":
        try:
            from app.models.monetization import CampaignEvent, CouponClaim
            claim = (
                db.query(CouponClaim)
                .filter(
                    CouponClaim.coupon_id == payment.coupon_id,
                    CouponClaim.user_id == payment.user_id,
                    CouponClaim.campaign_id.is_not(None),
                )
                .order_by(CouponClaim.claimed_at.desc())
                .first()
            )
            if claim and claim.campaign_id:
                existing_ev = (
                    db.query(CampaignEvent)
                    .filter(
                        CampaignEvent.campaign_id == claim.campaign_id,
                        CampaignEvent.event_type == "purchase",
                        CampaignEvent.user_id == payment.user_id,
                    )
                    .all()
                )
                already_attributed = any(
                    (e.metadata_json or {}).get("payment_id") == str(payment.id)
                    for e in existing_ev
                )
                if not already_attributed:
                    db.add(
                        CampaignEvent(
                            campaign_id=claim.campaign_id,
                            user_id=payment.user_id,
                            event_type="purchase",
                            revenue_minor=int(payment.amount_minor or 0),
                            discount_minor=int(payment.discount_minor or 0),
                            metadata_json={
                                "payment_id": str(payment.id),
                                "coupon_code": payment.coupon_code,
                            },
                        )
                    )
                    db.commit()
        except Exception:
            pass

    return {
        "payment_id": str(payment.id),
        "already_captured": already_captured,
        "subscription_activated": bool(sub and sub.status == "active"),
        "coupon_redeemed": redeemed,
    }


def reconcile_payment_with_razorpay(db: Session, payment: Payment) -> Dict[str, Any]:
    """
    Reconciles a local Payment record against the authoritative Razorpay API.
    Never fabricates payment IDs or marks unpaid orders as captured.
    """
    rzp_payment: Optional[Dict[str, Any]] = None

    if payment.provider_payment_id and not payment.provider_payment_id.startswith("pay_mock_"):
        rzp_payment = fetch_razorpay_payment(payment.provider_payment_id)
    elif payment.provider_order_id and not payment.provider_order_id.startswith("order_mock_"):
        items = fetch_razorpay_order_payments(payment.provider_order_id)
        # Prefer captured -> authorized -> refunded -> latest attempt
        for preferred in ("captured", "refunded", "authorized"):
            match = next((p for p in items if p.get("status") == preferred), None)
            if match:
                rzp_payment = match
                break
        if not rzp_payment and items:
            rzp_payment = items[-1]
    else:
        return {"reconciled": False, "reason": "No live Razorpay order/payment ID to query."}

    if not rzp_payment:
        return {"reconciled": False, "reason": "No payment attempts found in Razorpay for this order."}

    rzp_status = str(rzp_payment.get("status") or "").lower()
    rzp_pid = rzp_payment.get("id")
    rzp_amount = int(rzp_payment.get("amount") or payment.amount_minor)
    rzp_method = rzp_payment.get("method")
    rzp_fee = rzp_payment.get("fee")
    rzp_tax = rzp_payment.get("tax")
    created_ts = rzp_payment.get("created_at")
    captured_dt = (
        datetime.fromtimestamp(int(created_ts), tz=timezone.utc) if created_ts else None
    )
    amount_refunded = int(rzp_payment.get("amount_refunded") or 0)

    if rzp_status == "captured":
        result = finalize_captured_payment(
            db=db,
            payment=payment,
            rzp_payment_id=rzp_pid,
            captured_amount_minor=rzp_amount,
            payment_method=rzp_method,
            verification_status="api_reconciled",
            gateway_fee_minor=int(rzp_fee) if rzp_fee is not None else None,
            gateway_tax_minor=int(rzp_tax) if rzp_tax is not None else None,
            captured_at=captured_dt,
        )
        if amount_refunded > 0:
            payment.refund_amount_minor = amount_refunded
            if amount_refunded >= payment.amount_minor:
                payment.refund_status = "full"
                payment.status = "refunded"
            else:
                payment.refund_status = "partial"
                payment.status = "partially_refunded"
            db.commit()
        return {"reconciled": True, "razorpay_status": rzp_status, **result}

    if rzp_status in ("failed", "authorized", "created"):
        payment.provider_payment_id = rzp_pid or payment.provider_payment_id
        payment.payment_method = str(rzp_method).lower()[:40] if rzp_method else payment.payment_method
        payment.status = rzp_status
        payment.verification_status = "api_reconciled"
        if rzp_status == "failed":
            payment.error_description = str(rzp_payment.get("error_description") or "")[:255] or None
        db.commit()
        return {"reconciled": True, "razorpay_status": rzp_status, "payment_id": str(payment.id)}

    if rzp_status == "refunded":
        payment.provider_payment_id = rzp_pid or payment.provider_payment_id
        payment.amount_minor = rzp_amount
        payment.refund_amount_minor = amount_refunded or rzp_amount
        payment.refund_status = "full"
        payment.status = "refunded"
        payment.verification_status = "api_reconciled"
        db.commit()
        return {"reconciled": True, "razorpay_status": rzp_status, "payment_id": str(payment.id)}

    return {"reconciled": False, "razorpay_status": rzp_status}


def compute_billing_summary(db: Session) -> Dict[str, Any]:
    """
    Single authoritative revenue & transaction KPI calculation.
    Strictly counts only verified captured (and partially refunded) payments as revenue.
    Unpaid 'created'/'pending'/'failed'/'expired' orders are NEVER counted as revenue.
    """
    payments = db.query(Payment).all()
    subs = db.query(Subscription).all()

    captured_statuses = {"captured", "partially_refunded", "refunded"}
    captured_payments = [p for p in payments if p.status in captured_statuses]
    successful_payments = [p for p in payments if p.status == "captured"]
    pending_payments = [p for p in payments if p.status in ("created", "pending", "authorized")]
    failed_payments = [p for p in payments if p.status in ("failed", "cancelled", "expired")]

    gross_order_value_minor = sum(
        int(p.original_amount_minor if p.original_amount_minor is not None else p.amount_minor)
        for p in captured_payments
    )
    total_discounts_minor = sum(int(p.discount_minor or 0) for p in captured_payments)
    total_captured_revenue_minor = sum(int(p.amount_minor or 0) for p in captured_payments)
    total_refunds_minor = sum(
        int(p.refund_amount_minor or (p.amount_minor if p.status == "refunded" else 0))
        for p in captured_payments
    )
    net_revenue_minor = max(0, total_captured_revenue_minor - total_refunds_minor)
    gateway_fees_minor = sum(int(p.gateway_fee_minor or 0) for p in captured_payments)
    gateway_taxes_minor = sum(int(p.gateway_tax_minor or 0) for p in captured_payments)
    avg_transaction_value_minor = (
        int(total_captured_revenue_minor // len(captured_payments)) if captured_payments else 0
    )

    complimentary_subscriptions = sum(
        1
        for s in subs
        if s.status in ("active", "complimentary")
        and (s.provider in ("complimentary", "admin_grant", "coupon") or (s.source_type or "") in ("complimentary", "coupon"))
    )
    # Only genuinely auto-renewing recurring subscriptions contribute to MRR
    mrr_minor = sum(
        int(s.paid_amount_minor if s.paid_amount_minor is not None else (s.plan.amount_minor if s.plan else 0))
        for s in subs
        if s.status == "active" and bool(s.auto_renew) and s.plan
    )

    return {
        "currency": "INR",
        "total_captured_revenue_minor": total_captured_revenue_minor,
        "gross_order_value_minor": gross_order_value_minor,
        "total_discounts_minor": total_discounts_minor,
        "total_refunds_minor": total_refunds_minor,
        "net_revenue_minor": net_revenue_minor,
        "gateway_fees_minor": gateway_fees_minor,
        "gateway_taxes_minor": gateway_taxes_minor,
        "avg_transaction_value_minor": avg_transaction_value_minor,
        "successful_payments": len(successful_payments),
        "pending_payments": len(pending_payments),
        "failed_payments": len(failed_payments),
        "complimentary_subscriptions": complimentary_subscriptions,
        "mrr_minor": mrr_minor,
    }

from typing import List, Optional
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.auth_security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.schemas.billing import (
    CreateOrderRequest,
    CreateOrderResponse,
    CreateSubscriptionRequest,
    CreateSubscriptionResponse,
    SubscriptionResponse,
    PaymentResponse,
    PlanResponse,
    VerifyPaymentRequest,
    VerifyPaymentResponse,
)
from app.services.coupon_service import (
    compute_plan_price_minor,
    finalize_coupon_redemption,
    validate_and_compute_discount,
)
from app.services.billing_sync import finalize_captured_payment, interval_to_days
from app.services.razorpay import (
    create_razorpay_order,
    create_razorpay_subscription,
    cancel_razorpay_subscription,
    verify_payment_signature,
)
from app.api.v1.endpoints.plans import ensure_default_plans

router = APIRouter()

@router.post("/create-order", response_model=CreateOrderResponse, status_code=status.HTTP_201_CREATED)
def create_order(
    req: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Creates a Razorpay Standard Checkout order (minimum 100 paise).
    When plan_code is provided, computes the authoritative price server-side
    from the Plan record (and optional coupon).
    """
    import razorpay.errors as rzp_errors

    currency = (req.currency or "INR").upper()[:3]
    amount_minor: Optional[int] = req.amount

    selected_plan: Optional[Plan] = None
    billing_interval = (req.billing_interval or "month").lower()
    original_minor: Optional[int] = amount_minor
    discount_minor: int = 0
    coupon_info = None

    if req.plan_code:
        ensure_default_plans(db)
        plan = db.query(Plan).filter(Plan.code == req.plan_code, Plan.is_active.is_(True)).first()
        if not plan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"error": {"code": "PLAN_NOT_FOUND", "message": "The requested plan does not exist."}},
            )
        selected_plan = plan
        # Check for an existing active, unexpired subscription BEFORE creating any order or validating coupons
        now_chk = datetime.now(timezone.utc)
        active_subs = (
            db.query(Subscription)
            .filter(
                Subscription.user_id == current_user.id,
                Subscription.status.in_(["active", "authenticated", "complimentary"]),
            )
            .order_by(Subscription.created_at.desc())
            .all()
        )
        for existing_active in active_subs:
            end_dt = existing_active.current_period_end
            if end_dt and not end_dt.tzinfo:
                end_dt = end_dt.replace(tzinfo=timezone.utc)
            if end_dt and end_dt <= now_chk:
                existing_active.status = "expired"
                existing_active.updated_at = now_chk
                db.commit()
                continue
            existing_interval = (existing_active.billing_interval or "month").lower()
            if existing_active.plan_id == plan.id and existing_interval == billing_interval:
                exp_label = end_dt.strftime("%d %B %Y") if end_dt else "the end of your billing period"
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "error": {
                            "code": "ACTIVE_SUBSCRIPTION_EXISTS",
                            "message": f"You already have an active {plan.name} subscription until {exp_label}.",
                            "plan_code": plan.code,
                            "plan_name": plan.name,
                            "expires_at": end_dt.isoformat() if end_dt else None,
                        }
                    },
                )

        original_minor = compute_plan_price_minor(plan, billing_interval)
        amount_minor = original_minor
        currency = (plan.currency or currency).upper()[:3]
        if req.coupon_code:
            try:
                coupon_info = validate_and_compute_discount(
                    db=db,
                    code=req.coupon_code,
                    plan=plan,
                    billing_interval=billing_interval,
                    user_id=current_user.id,
                )
                discount_minor = int(coupon_info["discount_minor"])
                amount_minor = int(coupon_info["final_minor"])
            except ValueError as exc:
                msg = str(exc)
                code, human = msg.split(":", 1) if ":" in msg else ("COUPON_INVALID", msg)
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"error": {"code": code.strip(), "message": human.strip()}},
                )

    # Secure zero-value complimentary flow for 100% discount coupons
    if selected_plan is not None and amount_minor == 0 and coupon_info:
        import uuid as _uuid
        now = datetime.now(timezone.utc)
        days = interval_to_days(billing_interval)
        comp_id = f"coupon_{_uuid.uuid4().hex[:16]}"
        sub = Subscription(
            user_id=current_user.id,
            plan_id=selected_plan.id,
            provider="coupon",
            provider_subscription_id=comp_id,
            source_type="coupon",
            auto_renew=False,
            billing_interval=billing_interval,
            original_amount_minor=original_minor,
            discount_minor=discount_minor,
            paid_amount_minor=0,
            coupon_code=coupon_info["code"],
            status="active",
            current_period_start=now,
            current_period_end=now + timedelta(days=days),
            cancel_at_period_end=True,
        )
        db.add(sub)
        db.flush()
        pay = Payment(
            user_id=current_user.id,
            subscription_id=sub.id,
            provider="coupon",
            provider_order_id=comp_id,
            original_amount_minor=original_minor,
            discount_minor=discount_minor,
            amount_minor=0,
            currency=currency,
            coupon_id=_uuid.UUID(coupon_info["coupon_id"]),
            coupon_code=coupon_info["code"],
            billing_interval=billing_interval,
            source_type="complimentary",
            status="captured",
            verification_status="signature_verified",
            captured_at=now,
        )
        db.add(pay)
        db.commit()
        db.refresh(sub)
        db.refresh(pay)
        finalize_coupon_redemption(
            db=db,
            coupon_id=_uuid.UUID(coupon_info["coupon_id"]),
            user_id=current_user.id,
            original_minor=int(original_minor or 0),
            discount_minor=discount_minor,
            final_minor=0,
            currency=currency,
            subscription_id=sub.id,
            payment_id=pay.id,
        )
        return CreateOrderResponse(
            order_id=comp_id,
            amount=0,
            original_amount_minor=original_minor,
            discount_minor=discount_minor,
            coupon_applied=coupon_info["code"],
            currency=currency,
            key_id=settings.RAZORPAY_KEY_ID,
            receipt=comp_id,
            is_complimentary=True,
        )

    if amount_minor is None or amount_minor < 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_AMOUNT",
                    "message": "Order amount must be at least 100 paise.",
                }
            },
        )

    try:
        rzp_order = create_razorpay_order(
            amount=int(amount_minor),
            currency=currency,
            receipt=req.receipt,
            notes={"user_id": str(current_user.id)},
        )
    except rzp_errors.BadRequestError as exc:
        err_msg = str(exc).strip() or "Invalid order request."
        if "authentication" in err_msg.lower() or "auth" in err_msg.lower():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "error": {
                        "code": "RAZORPAY_AUTH_FAILED",
                        "message": "Payment gateway authentication failed.",
                    }
                },
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "error": {
                    "code": "RAZORPAY_ORDER_FAILED",
                    "message": "Could not create payment order with gateway.",
                }
            },
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "error": {
                    "code": "RAZORPAY_ORDER_FAILED",
                    "message": "Could not create payment order with gateway.",
                }
            },
        )

    order_id = str(rzp_order["id"])
    order_amount = int(rzp_order["amount"])
    order_currency = str(rzp_order["currency"])
    order_receipt = rzp_order.get("receipt")

    import uuid as _uuid
    linked_sub_id = None
    if selected_plan is not None:
        now_ord = datetime.now(timezone.utc)
        stale_subs = (
            db.query(Subscription)
            .filter(
                Subscription.user_id == current_user.id,
                Subscription.status == "created",
            )
            .all()
        )
        for stale in stale_subs:
            stale.status = "expired"
            stale.updated_at = now_ord

        sub = Subscription(
            user_id=current_user.id,
            plan_id=selected_plan.id,
            provider="razorpay",
            provider_subscription_id=order_id,
            source_type="razorpay_order",
            auto_renew=False,
            billing_interval=billing_interval,
            original_amount_minor=original_minor if original_minor is not None else order_amount,
            discount_minor=discount_minor,
            paid_amount_minor=order_amount,
            coupon_code=coupon_info["code"] if coupon_info else None,
            status="created",
            cancel_at_period_end=True,
        )
        db.add(sub)
        db.flush()
        linked_sub_id = sub.id

    payment = Payment(
        user_id=current_user.id,
        subscription_id=linked_sub_id,
        provider="razorpay",
        provider_order_id=order_id,
        original_amount_minor=original_minor if original_minor is not None else order_amount,
        discount_minor=discount_minor,
        amount_minor=order_amount,
        currency=order_currency,
        coupon_id=_uuid.UUID(coupon_info["coupon_id"]) if coupon_info else None,
        coupon_code=coupon_info["code"] if coupon_info else None,
        billing_interval=billing_interval,
        source_type="order",
        status="created",
        verification_status="unverified",
    )
    db.add(payment)
    db.commit()

    return CreateOrderResponse(
        order_id=order_id,
        amount=order_amount,
        original_amount_minor=original_minor if original_minor is not None else order_amount,
        discount_minor=discount_minor,
        coupon_applied=coupon_info["code"] if coupon_info else None,
        currency=order_currency,
        key_id=settings.RAZORPAY_KEY_ID,
        receipt=order_receipt,
        is_complimentary=False,
    )


@router.post("/verify-payment", response_model=VerifyPaymentResponse)
def verify_payment(
    req: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Verifies Razorpay Standard Checkout payment signature using
    HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET).
    Does NOT mark payment as paid on mismatch or missing fields.
    """
    order_id = (req.razorpay_order_id or "").strip()
    payment_id = (req.razorpay_payment_id or "").strip()
    signature = (req.razorpay_signature or "").strip()

    if not order_id or not payment_id or not signature:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "MISSING_PAYMENT_FIELDS",
                    "message": "razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.",
                }
            },
        )

    if not verify_payment_signature(order_id=order_id, payment_id=payment_id, signature=signature):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "INVALID_SIGNATURE",
                    "message": "Payment signature verification failed. Payment was not marked as paid.",
                }
            },
        )

    payment = (
        db.query(Payment)
        .filter(
            Payment.provider == "razorpay",
            Payment.provider_order_id == order_id,
            Payment.user_id == current_user.id,
        )
        .order_by(Payment.created_at.desc())
        .first()
    )
    if payment:
        finalize_captured_payment(
            db=db,
            payment=payment,
            rzp_payment_id=payment_id,
            verification_status="signature_verified",
        )

    return VerifyPaymentResponse(
        status="success",
        verified=True,
        order_id=order_id,
        payment_id=payment_id,
        message="Payment verified successfully.",
    )


@router.post("/subscriptions", response_model=CreateSubscriptionResponse, status_code=status.HTTP_201_CREATED)
def create_subscription(
    req: CreateSubscriptionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Creates a new subscription for the authenticated user and initializes Razorpay provider transaction.
    Validates prices and optional coupons strictly on the backend in integer minor units.
    """
    ensure_default_plans(db)

    plan = db.query(Plan).filter(Plan.code == req.plan_code, Plan.is_active.is_(True)).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "PLAN_NOT_FOUND", "message": "The requested plan does not exist."}},
        )

    if plan.amount_minor == 0 or plan.code == "free":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "CANNOT_PURCHASE_FREE_PLAN", "message": "The free plan does not require payment."}},
        )

    existing_sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated"]),
        )
        .first()
    )
    if existing_sub:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": {"code": "ACTIVE_SUBSCRIPTION_EXISTS", "message": "You already have an active subscription."}},
        )

    # Expire any prior unpaid/abandoned 'created' attempts so the user can retry checkout
    stale_subs = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status == "created",
        )
        .all()
    )
    if stale_subs:
        now_stale = datetime.now(timezone.utc)
        for stale in stale_subs:
            stale.status = "expired"
            stale.updated_at = now_stale
        db.commit()

    billing_interval = (req.billing_interval or "month").lower()
    original_minor = compute_plan_price_minor(plan, billing_interval)
    discount_minor = 0
    final_minor = original_minor
    coupon_info = None

    if req.coupon_code:
        try:
            coupon_info = validate_and_compute_discount(
                db=db,
                code=req.coupon_code,
                plan=plan,
                billing_interval=billing_interval,
                user_id=current_user.id,
            )
            discount_minor = int(coupon_info["discount_minor"])
            final_minor = int(coupon_info["final_minor"])
        except ValueError as exc:
            msg = str(exc)
            code, human = msg.split(":", 1) if ":" in msg else ("COUPON_INVALID", msg)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": {"code": code.strip(), "message": human.strip()}},
            )

    # Zero-cost activation (e.g. 100% free_access coupon)
    if final_minor == 0 and coupon_info:
        import uuid as _uuid
        now = datetime.now(timezone.utc)
        days = 365 if billing_interval == "year" else (90 if billing_interval == "quarter" else 30)
        sub = Subscription(
            user_id=current_user.id,
            plan_id=plan.id,
            provider="coupon",
            provider_subscription_id=f"coupon_{_uuid.uuid4().hex[:16]}",
            status="active",
            current_period_start=now,
            current_period_end=now + timedelta(days=days),
            cancel_at_period_end=True,
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
        finalize_coupon_redemption(
            db=db,
            coupon_id=_uuid.UUID(coupon_info["coupon_id"]),
            user_id=current_user.id,
            original_minor=original_minor,
            discount_minor=discount_minor,
            final_minor=0,
            currency=plan.currency,
            subscription_id=sub.id,
        )
        try:
            from app.services.email_hub import queue_pro_activated_email
            queue_pro_activated_email(
                db=db,
                user=current_user,
                plan_name=plan.name,
                interval=billing_interval,
                original_amount_label=f"{plan.currency} {original_minor / 100:.2f}",
                discount_label=f"-{plan.currency} {discount_minor / 100:.2f}",
                final_amount_label=f"{plan.currency} 0.00",
                period_end_label=sub.current_period_end.strftime("%Y-%m-%d") if sub.current_period_end else "",
                idempotency_key=f"pro-activated:{sub.id}",
            )
        except Exception:
            pass
        return CreateSubscriptionResponse(
            subscription_id=sub.id,
            provider_subscription_id=sub.provider_subscription_id,
            key_id=settings.RAZORPAY_KEY_ID,
            plan=PlanResponse.model_validate(plan),
            original_minor=original_minor,
            discount_minor=discount_minor,
            final_minor=0,
            coupon_applied=coupon_info["code"],
        )

    provider_plan_id = plan.provider_plan_id or f"plan_{plan.code}"
    rzp_res = create_razorpay_subscription(plan_id=provider_plan_id)

    sub = Subscription(
        user_id=current_user.id,
        plan_id=plan.id,
        provider="razorpay",
        provider_subscription_id=rzp_res["id"],
        status="created",
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)

    return CreateSubscriptionResponse(
        subscription_id=sub.id,
        provider_subscription_id=sub.provider_subscription_id,
        key_id=settings.RAZORPAY_KEY_ID,
        plan=PlanResponse.model_validate(plan),
        original_minor=original_minor,
        discount_minor=discount_minor,
        final_minor=final_minor,
        coupon_applied=coupon_info["code"] if coupon_info else None,
    )

@router.get("/subscriptions/current", response_model=Optional[SubscriptionResponse])
def get_current_subscription(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns the user's current subscription, or null if on free tier.
    """
    now = datetime.now(timezone.utc)
    sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated", "complimentary"]),
        )
        .order_by(Subscription.created_at.desc())
        .first()
    )
    if sub and sub.current_period_end:
        end_dt = sub.current_period_end
        if not end_dt.tzinfo:
            end_dt = end_dt.replace(tzinfo=timezone.utc)
        if end_dt <= now:
            sub.status = "expired"
            sub.updated_at = now
            db.commit()
            return None
    return sub

@router.post("/subscriptions/cancel", response_model=SubscriptionResponse)
def cancel_subscription(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Cancels the user's active subscription at period end.
    """
    sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated", "created"]),
        )
        .first()
    )
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "NO_ACTIVE_SUBSCRIPTION", "message": "No active subscription found to cancel."}},
        )

    # Cancel with Razorpay
    cancel_razorpay_subscription(sub.provider_subscription_id, cancel_at_cycle_end=True)

    sub.cancel_at_period_end = True
    sub.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sub)

    try:
        from app.services.email_hub import queue_subscription_cancelled_email
        queue_subscription_cancelled_email(
            db=db,
            user=current_user,
            plan_name=sub.plan.name if sub.plan else "PDFNext Pro",
            end_date_label=sub.current_period_end.strftime("%Y-%m-%d") if sub.current_period_end else "",
            idempotency_key=f"sub-cancelled-req:{sub.id}",
        )
    except Exception:
        pass

    return sub

@router.get("/payments", response_model=List[PaymentResponse])
def get_payments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns payment history for the authenticated user.
    """
    return (
        db.query(Payment)
        .filter(Payment.user_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )


@router.get("/tax-preview")
def get_tax_preview(db: Session = Depends(get_db)):
    """Returns active tax configuration for transparent checkout breakdowns."""
    from app.services.quota_service import get_or_init_billing_settings
    cfg = get_or_init_billing_settings(db)
    return {
        "currency": cfg.default_currency,
        "tax_rate_bps": cfg.tax_rate_bps,
        "tax_label": cfg.tax_label,
        "invoice_prefix": cfg.invoice_prefix,
    }


@router.get("/payments/{payment_id}/invoice")
def get_payment_invoice(
    payment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns an authorized downloadable JSON invoice for a user's own payment."""
    import uuid as _uuid
    from app.services.quota_service import get_or_init_billing_settings
    try:
        pid = _uuid.UUID(payment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail={"error": {"code": "INVALID_PAYMENT_ID", "message": "Invalid payment ID."}})

    payment = db.query(Payment).filter(Payment.id == pid, Payment.user_id == current_user.id).first()
    if not payment:
        raise HTTPException(status_code=404, detail={"error": {"code": "PAYMENT_NOT_FOUND", "message": "Invoice not found."}})

    cfg = get_or_init_billing_settings(db)
    total_minor = int(payment.amount_minor)
    rate_bps = int(cfg.tax_rate_bps or 0)
    # Tax-inclusive split using integer minor units
    subtotal_minor = (total_minor * 10000) // (10000 + rate_bps) if rate_bps > 0 else total_minor
    tax_minor = total_minor - subtotal_minor
    inv_no = payment.invoice_number or f"{cfg.invoice_prefix}{str(payment.id)[:8].upper()}"

    return {
        "invoice_number": inv_no,
        "issued_at": payment.created_at.isoformat(),
        "customer_email": current_user.email,
        "customer_name": current_user.name,
        "currency": payment.currency,
        "status": payment.status,
        "subtotal_minor": subtotal_minor,
        "tax_label": cfg.tax_label,
        "tax_rate_bps": rate_bps,
        "tax_minor": tax_minor,
        "total_minor": total_minor,
        "provider": payment.provider,
        "provider_payment_id": payment.provider_payment_id,
    }


@router.get("/payments/{payment_id}/invoice.pdf")
def download_payment_invoice_pdf(
    payment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generates and streams a downloadable PDF invoice for a user's own payment."""
    import io
    from fastapi.responses import StreamingResponse
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    inv = get_payment_invoice(payment_id=payment_id, current_user=current_user, db=db)

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 20)
    c.drawString(50, h - 60, "PDFNext Invoice")
    c.setFont("Helvetica", 11)
    y = h - 100
    rows = [
        ("Invoice Number", inv["invoice_number"]),
        ("Issued At", inv["issued_at"][:10]),
        ("Customer", f"{inv['customer_name'] or ''} <{inv['customer_email']}>".strip()),
        ("Status", inv["status"].upper()),
        ("Subtotal", f"{inv['currency']} {inv['subtotal_minor'] / 100:.2f}"),
        (f"{inv['tax_label']} ({inv['tax_rate_bps'] / 100:.0f}%)", f"{inv['currency']} {inv['tax_minor'] / 100:.2f}"),
        ("Total Paid", f"{inv['currency']} {inv['total_minor'] / 100:.2f}"),
        ("Payment Ref", str(inv["provider_payment_id"] or "—")),
    ]
    for label, val in rows:
        c.setFont("Helvetica-Bold", 11)
        c.drawString(50, y, f"{label}:")
        c.setFont("Helvetica", 11)
        c.drawString(200, y, val)
        y -= 24
    c.setFont("Helvetica", 9)
    c.drawString(50, 50, "PDFNext — Developed by Barak Websoft")
    c.showPage()
    c.save()
    buf.seek(0)

    filename = f"{inv['invoice_number']}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

import json
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Request, HTTPException, status, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.models.webhook_event import WebhookEvent
from app.services.billing_sync import finalize_captured_payment
from app.services.razorpay import verify_webhook_signature

router = APIRouter()


@router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Receives, cryptographically verifies, and idempotently processes Razorpay webhooks.
    Handles both Razorpay Orders (payment.captured, order.paid, refund.*) and Subscriptions.
    """
    # 1. Read raw body and verify HMAC SHA-256 signature
    raw_body = await request.body()
    signature = request.headers.get("x-razorpay-signature")

    if not signature or not verify_webhook_signature(raw_body, signature):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_SIGNATURE", "message": "Webhook signature verification failed."}},
        )

    # 2. Parse payload safely
    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "MALFORMED_PAYLOAD", "message": "Invalid JSON payload."}},
        )

    event_id = (
        payload.get("event_id")
        or payload.get("id")
        or f"evt_{hash(raw_body)}"
    )
    event_type = payload.get("event", "unknown")

    # 3. Idempotency Check
    existing_event = (
        db.query(WebhookEvent)
        .filter(WebhookEvent.provider == "razorpay", WebhookEvent.event_id == event_id)
        .first()
    )
    if existing_event:
        return {"status": "duplicate", "message": "Event already processed."}

    webhook_event = WebhookEvent(
        provider="razorpay",
        event_id=event_id,
        event_type=event_type,
        payload=payload,
        processing_status="received",
    )
    db.add(webhook_event)
    db.commit()

    # 4. Transactional event processing
    now = datetime.now(timezone.utc)
    entities = payload.get("payload", {}) or {}
    sub_payload = (entities.get("subscription") or {}).get("entity") or {}
    payment_payload = (entities.get("payment") or {}).get("entity") or {}
    order_payload = (entities.get("order") or {}).get("entity") or {}
    refund_payload = (entities.get("refund") or {}).get("entity") or {}

    provider_sub_id = sub_payload.get("id") or payment_payload.get("subscription_id")
    order_id = payment_payload.get("order_id") or order_payload.get("id")
    rzp_payment_id = payment_payload.get("id")

    # A) Handle Razorpay Order payment.captured / order.paid (idempotent!)
    if event_type in ("payment.captured", "order.paid") and (order_id or rzp_payment_id):
        payment = None
        if rzp_payment_id:
            payment = db.query(Payment).filter(Payment.provider_payment_id == rzp_payment_id).first()
        if not payment and order_id:
            payment = (
                db.query(Payment)
                .filter(Payment.provider == "razorpay", Payment.provider_order_id == order_id)
                .order_by(Payment.created_at.desc())
                .first()
            )
        if payment:
            created_ts = payment_payload.get("created_at")
            captured_dt = datetime.fromtimestamp(int(created_ts), tz=timezone.utc) if created_ts else now
            finalize_captured_payment(
                db=db,
                payment=payment,
                rzp_payment_id=rzp_payment_id,
                captured_amount_minor=payment_payload.get("amount"),
                payment_method=payment_payload.get("method"),
                verification_status="webhook_verified",
                gateway_fee_minor=payment_payload.get("fee"),
                gateway_tax_minor=payment_payload.get("tax"),
                captured_at=captured_dt,
                invoice_number=payment_payload.get("invoice_id"),
            )

    # B) Handle Razorpay Refunds
    if event_type in ("refund.created", "refund.processed") and refund_payload:
        ref_payment_id = refund_payload.get("payment_id")
        ref_amount = int(refund_payload.get("amount") or 0)
        if ref_payment_id:
            payment = db.query(Payment).filter(Payment.provider_payment_id == ref_payment_id).first()
            if payment:
                total_refund = max(int(payment.refund_amount_minor or 0), ref_amount)
                payment.refund_amount_minor = total_refund
                if total_refund >= int(payment.amount_minor):
                    payment.refund_status = "full"
                    payment.status = "refunded"
                elif total_refund > 0:
                    payment.refund_status = "partial"
                    payment.status = "partially_refunded"
                db.commit()

    # C) Handle Razorpay Recurring Subscriptions
    if provider_sub_id:
        sub = (
            db.query(Subscription)
            .filter(Subscription.provider_subscription_id == provider_sub_id)
            .first()
        )
        if sub:
            if event_type in ("subscription.authenticated",):
                sub.status = "authenticated"
                sub.updated_at = now

            elif event_type in ("subscription.activated", "subscription.charged"):
                sub.status = "active"
                sub.source_type = "razorpay_subscription"
                sub.auto_renew = True
                sub.updated_at = now
                sub.cancel_at_period_end = False

                start_ts = sub_payload.get("current_start")
                end_ts = sub_payload.get("current_end")
                sub.current_period_start = (
                    datetime.fromtimestamp(start_ts, tz=timezone.utc) if start_ts else now
                )
                sub.current_period_end = (
                    datetime.fromtimestamp(end_ts, tz=timezone.utc)
                    if end_ts
                    else (now + timedelta(days=30))
                )

                if payment_payload:
                    existing_pay = None
                    if rzp_payment_id:
                        existing_pay = db.query(Payment).filter(Payment.provider_payment_id == rzp_payment_id).first()
                    if not existing_pay:
                        existing_pay = Payment(
                            user_id=sub.user_id,
                            subscription_id=sub.id,
                            provider="razorpay",
                            provider_payment_id=rzp_payment_id,
                            provider_order_id=order_id,
                            original_amount_minor=sub.plan.amount_minor if sub.plan else payment_payload.get("amount", 0),
                            amount_minor=payment_payload.get("amount", sub.plan.amount_minor if sub.plan else 0),
                            currency=payment_payload.get("currency", "INR"),
                            source_type="subscription",
                            status="created",
                            invoice_number=payment_payload.get("invoice_id"),
                            created_at=now,
                        )
                        db.add(existing_pay)
                        db.flush()

                    finalize_captured_payment(
                        db=db,
                        payment=existing_pay,
                        rzp_payment_id=rzp_payment_id,
                        captured_amount_minor=payment_payload.get("amount"),
                        payment_method=payment_payload.get("method"),
                        verification_status="webhook_verified",
                        gateway_fee_minor=payment_payload.get("fee"),
                        gateway_tax_minor=payment_payload.get("tax"),
                        captured_at=now,
                        invoice_number=payment_payload.get("invoice_id"),
                    )

                    if sub.user:
                        try:
                            from app.services.email_hub import queue_payment_receipt_email, queue_pro_activated_email
                            inv_no = existing_pay.invoice_number or f"PDFN-{str(existing_pay.id)[:8].upper()}"
                            queue_payment_receipt_email(
                                db=db,
                                user=sub.user,
                                invoice_number=inv_no,
                                amount_minor=int(existing_pay.amount_minor),
                                currency=existing_pay.currency,
                                plan_name=sub.plan.name if sub.plan else "PDFNext Pro",
                                transaction_id=existing_pay.provider_payment_id or str(existing_pay.id),
                                idempotency_key=f"receipt:{event_id}",
                            )
                            queue_pro_activated_email(
                                db=db,
                                user=sub.user,
                                plan_name=sub.plan.name if sub.plan else "PDFNext Pro",
                                interval=sub.plan.billing_interval if sub.plan else "month",
                                original_amount_label=f"{existing_pay.currency} {int(existing_pay.original_amount_minor or existing_pay.amount_minor)/100:.2f}",
                                discount_label=f"-{existing_pay.currency} {int(existing_pay.discount_minor or 0)/100:.2f}" if (existing_pay.discount_minor or 0) > 0 else "—",
                                final_amount_label=f"{existing_pay.currency} {int(existing_pay.amount_minor)/100:.2f}",
                                period_end_label=sub.current_period_end.strftime("%Y-%m-%d") if sub.current_period_end else "",
                                idempotency_key=f"pro-activated:{sub.id}:{event_type}",
                            )
                        except Exception:
                            pass

            elif event_type in ("subscription.halted",):
                sub.status = "halted"
                sub.updated_at = now

            elif event_type in ("subscription.cancelled",):
                sub.status = "cancelled"
                sub.auto_renew = False
                sub.updated_at = now
                if sub.user:
                    try:
                        from app.services.email_hub import queue_subscription_cancelled_email
                        queue_subscription_cancelled_email(
                            db=db,
                            user=sub.user,
                            plan_name=sub.plan.name if sub.plan else "PDFNext Pro",
                            end_date_label=sub.current_period_end.strftime("%Y-%m-%d") if sub.current_period_end else "",
                            idempotency_key=f"sub-cancelled:{sub.id}:{event_id}",
                        )
                    except Exception:
                        pass

            elif event_type in ("subscription.completed",):
                sub.status = "completed"
                sub.updated_at = now

    # D) Handle payment failures (for BOTH orders and subscriptions!)
    if event_type == "payment.failed" and payment_payload:
        existing_pay = None
        if rzp_payment_id:
            existing_pay = db.query(Payment).filter(Payment.provider_payment_id == rzp_payment_id).first()
        if not existing_pay and order_id:
            existing_pay = (
                db.query(Payment)
                .filter(Payment.provider == "razorpay", Payment.provider_order_id == order_id)
                .order_by(Payment.created_at.desc())
                .first()
            )
        if existing_pay:
            if existing_pay.status != "captured":
                existing_pay.provider_payment_id = rzp_payment_id or existing_pay.provider_payment_id
                existing_pay.status = "failed"
                existing_pay.payment_method = payment_payload.get("method") or existing_pay.payment_method
                existing_pay.error_description = str(payment_payload.get("error_description") or "")[:255] or None
                existing_pay.verification_status = "webhook_verified"
                db.commit()
        elif provider_sub_id:
            sub = db.query(Subscription).filter(Subscription.provider_subscription_id == provider_sub_id).first()
            if sub:
                failed_payment = Payment(
                    user_id=sub.user_id,
                    subscription_id=sub.id,
                    provider="razorpay",
                    provider_payment_id=rzp_payment_id,
                    provider_order_id=order_id,
                    amount_minor=payment_payload.get("amount", 0),
                    currency=payment_payload.get("currency", "INR"),
                    payment_method=payment_payload.get("method"),
                    error_description=str(payment_payload.get("error_description") or "")[:255] or None,
                    status="failed",
                    verification_status="webhook_verified",
                    created_at=now,
                )
                db.add(failed_payment)
                if sub.user:
                    try:
                        from app.services.email_hub import queue_payment_failed_email
                        queue_payment_failed_email(
                            db=db,
                            user=sub.user,
                            amount_minor=int(failed_payment.amount_minor),
                            currency=failed_payment.currency,
                            idempotency_key=f"payment-failed:{event_id}",
                        )
                    except Exception:
                        pass

    webhook_event.processing_status = "processed"
    webhook_event.processed_at = now
    db.commit()

    return {"status": "success", "event_id": event_id}

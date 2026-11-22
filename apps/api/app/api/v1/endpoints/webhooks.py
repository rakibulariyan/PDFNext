import json
from datetime import datetime, timezone, timedelta
from typing import Dict, Any
from fastapi import APIRouter, Request, HTTPException, status, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.models.webhook_event import WebhookEvent
from app.services.razorpay import verify_webhook_signature

router = APIRouter()

@router.post("/razorpay")
async def razorpay_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Receives, cryptographically verifies, and idempotently processes Razorpay webhooks.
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

    # Record event as received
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
    sub_payload = payload.get("payload", {}).get("subscription", {}).get("entity", {})
    payment_payload = payload.get("payload", {}).get("payment", {}).get("entity", {})

    provider_sub_id = sub_payload.get("id") or payment_payload.get("subscription_id")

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
                sub.updated_at = now
                sub.cancel_at_period_end = False

                # Set period timestamps if provided (unix seconds)
                start_ts = sub_payload.get("current_start")
                end_ts = sub_payload.get("current_end")
                if start_ts:
                    sub.current_period_start = datetime.fromtimestamp(start_ts, tz=timezone.utc)
                else:
                    sub.current_period_start = now

                if end_ts:
                    sub.current_period_end = datetime.fromtimestamp(end_ts, tz=timezone.utc)
                else:
                    sub.current_period_end = now + timedelta(days=30)

                # Record successful payment if payment entity present
                if payment_payload:
                    payment = Payment(
                        user_id=sub.user_id,
                        subscription_id=sub.id,
                        provider="razorpay",
                        provider_payment_id=payment_payload.get("id"),
                        provider_order_id=payment_payload.get("order_id"),
                        amount_minor=payment_payload.get("amount", sub.plan.amount_minor),
                        currency=payment_payload.get("currency", "INR"),
                        status="captured",
                        invoice_number=payment_payload.get("invoice_id"),
                        created_at=now,
                    )
                    db.add(payment)

            elif event_type in ("subscription.halted",):
                sub.status = "halted"
                sub.updated_at = now

            elif event_type in ("subscription.cancelled",):
                sub.status = "cancelled"
                sub.updated_at = now

            elif event_type in ("subscription.completed",):
                sub.status = "completed"
                sub.updated_at = now

    # Handle payment failures
    if event_type == "payment.failed" and payment_payload:
        sub_id_found = payment_payload.get("subscription_id")
        user_id_target = None
        sub_record_id = None
        if sub_id_found:
            sub = db.query(Subscription).filter(Subscription.provider_subscription_id == sub_id_found).first()
            if sub:
                user_id_target = sub.user_id
                sub_record_id = sub.id

        if user_id_target:
            failed_payment = Payment(
                user_id=user_id_target,
                subscription_id=sub_record_id,
                provider="razorpay",
                provider_payment_id=payment_payload.get("id"),
                provider_order_id=payment_payload.get("order_id"),
                amount_minor=payment_payload.get("amount", 0),
                currency=payment_payload.get("currency", "INR"),
                status="failed",
                created_at=now,
            )
            db.add(failed_payment)

    webhook_event.processing_status = "processed"
    webhook_event.processed_at = now
    db.commit()

    return {"status": "success", "event_id": event_id}

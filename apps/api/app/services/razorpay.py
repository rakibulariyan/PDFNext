import hmac
import hashlib
import uuid
from typing import Dict, Any, Optional
import httpx
import razorpay
from app.core.config import settings


def _get_razorpay_client() -> razorpay.Client:
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def is_placeholder_key(key_id: Optional[str] = None) -> bool:
    kid = key_id if key_id is not None else settings.RAZORPAY_KEY_ID
    return not kid or kid == "rzp_test_placeholder"


def verify_payment_signature(
    order_id: str,
    payment_id: str,
    signature: str,
    key_secret: Optional[str] = None,
) -> bool:
    """
    Verifies Razorpay Standard Checkout HMAC-SHA256 signature:
    HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
    using constant-time comparison.
    """
    secret = key_secret if key_secret is not None else settings.RAZORPAY_KEY_SECRET
    if not secret or not order_id or not payment_id or not signature:
        return False

    payload = f"{order_id}|{payment_id}".encode("utf-8")
    computed = hmac.new(
        secret.encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(computed, signature)


def create_razorpay_order(
    amount: int,
    currency: str = "INR",
    receipt: Optional[str] = None,
    notes: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Creates a payment order via Razorpay Orders API (POST https://api.razorpay.com/v1/orders).
    Requires amount in minor units (paise) >= 100.
    """
    if not isinstance(amount, int) or amount < 100:
        raise ValueError("Order amount must be at least 100 paise.")

    currency_code = (currency or "INR").upper()[:3]
    receipt_id = (receipt or f"rcpt_{uuid.uuid4().hex[:16]}")[:40]

    if is_placeholder_key():
        mock_order_id = f"order_mock_{uuid.uuid4().hex[:14]}"
        return {
            "id": mock_order_id,
            "entity": "order",
            "amount": amount,
            "currency": currency_code,
            "receipt": receipt_id,
            "status": "created",
        }

    client = _get_razorpay_client()
    payload: Dict[str, Any] = {
        "amount": amount,
        "currency": currency_code,
        "receipt": receipt_id,
    }
    if notes:
        payload["notes"] = notes

    return client.order.create(data=payload)


def verify_webhook_signature(raw_body: bytes, signature: str, webhook_secret: Optional[str] = None) -> bool:
    """
    Verifies Razorpay HMAC SHA-256 webhook signature with constant-time comparison.
    """
    secret = webhook_secret or settings.RAZORPAY_WEBHOOK_SECRET
    if not secret or not signature:
        return False

    computed = hmac.new(
        secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(computed, signature)

def create_razorpay_subscription(
    plan_id: str,
    total_count: int = 120,
    customer_notify: int = 1,
) -> Dict[str, Any]:
    """
    Creates a subscription with Razorpay Subscriptions API.
    Uses mock sandbox response if using test placeholder keys.
    """
    is_placeholder = (
        not settings.RAZORPAY_KEY_ID
        or settings.RAZORPAY_KEY_ID == "rzp_test_placeholder"
    )

    if is_placeholder:
        # Deterministic sandbox simulation
        mock_sub_id = f"sub_mock_{uuid.uuid4().hex[:14]}"
        return {
            "id": mock_sub_id,
            "entity": "subscription",
            "plan_id": plan_id,
            "status": "created",
            "total_count": total_count,
            "customer_notify": customer_notify,
            "short_url": f"https://rzp.io/i/{mock_sub_id}",
        }

    url = "https://api.razorpay.com/v1/subscriptions"
    auth = (settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
    data = {
        "plan_id": plan_id,
        "total_count": total_count,
        "customer_notify": customer_notify,
    }

    with httpx.Client(timeout=10.0) as client:
        resp = client.post(url, json=data, auth=auth)
        resp.raise_for_status()
        return resp.json()

def cancel_razorpay_subscription(
    provider_subscription_id: str,
    cancel_at_cycle_end: bool = True,
) -> Dict[str, Any]:
    """
    Cancels a Razorpay subscription either immediately or at cycle end.
    """
    is_placeholder = (
        not settings.RAZORPAY_KEY_ID
        or settings.RAZORPAY_KEY_ID == "rzp_test_placeholder"
    )

    if is_placeholder:
        return {
            "id": provider_subscription_id,
            "entity": "subscription",
            "status": "cancelled",
        }

    url = f"https://api.razorpay.com/v1/subscriptions/{provider_subscription_id}/cancel"
    auth = (settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
    data = {"cancel_at_cycle_end": 1 if cancel_at_cycle_end else 0}

    with httpx.Client(timeout=10.0) as client:
        resp = client.post(url, json=data, auth=auth)
        resp.raise_for_status()
        return resp.json()

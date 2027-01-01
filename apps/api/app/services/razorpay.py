import hmac
import hashlib
import uuid
from typing import Dict, Any, List, Optional
import httpx
import razorpay
from app.core.config import settings


def _get_razorpay_client() -> razorpay.Client:
    return razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))


def is_placeholder_key(key_id: Optional[str] = None) -> bool:
    kid = key_id if key_id is not None else settings.RAZORPAY_KEY_ID
    return not kid or kid == "rzp_test_placeholder"


def _allow_mock_fallback() -> bool:
    """Mock payment/subscription IDs are strictly forbidden in production."""
    if (settings.ENVIRONMENT or "").lower() == "production":
        return False
    return is_placeholder_key()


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


def create_razorpay_order(
    amount: int,
    currency: str = "INR",
    receipt: Optional[str] = None,
    notes: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """
    Creates a payment order via Razorpay Orders API (POST https://api.razorpay.com/v1/orders).
    Requires amount in minor units (paise) >= 100.
    Never generates mock IDs in production.
    """
    if not isinstance(amount, int) or amount < 100:
        raise ValueError("Order amount must be at least 100 paise.")

    currency_code = (currency or "INR").upper()[:3]
    receipt_id = (receipt or f"rcpt_{uuid.uuid4().hex[:16]}")[:40]

    if is_placeholder_key():
        if not _allow_mock_fallback():
            raise RuntimeError("Razorpay live credentials are not configured in production.")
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


def fetch_razorpay_order(order_id: str) -> Dict[str, Any]:
    """Fetches authoritative order details from Razorpay Orders API."""
    if is_placeholder_key():
        raise RuntimeError("Razorpay API credentials are not configured.")
    client = _get_razorpay_client()
    return client.order.fetch(order_id)


def fetch_razorpay_order_payments(order_id: str) -> List[Dict[str, Any]]:
    """Fetches all payment attempts associated with a Razorpay order."""
    if is_placeholder_key():
        raise RuntimeError("Razorpay API credentials are not configured.")
    client = _get_razorpay_client()
    res = client.order.payments(order_id)
    if isinstance(res, dict):
        return list(res.get("items") or [])
    return []


def fetch_razorpay_payment(payment_id: str) -> Dict[str, Any]:
    """Fetches authoritative payment details from Razorpay Payments API."""
    if is_placeholder_key():
        raise RuntimeError("Razorpay API credentials are not configured.")
    client = _get_razorpay_client()
    return client.payment.fetch(payment_id)


def create_razorpay_refund(
    payment_id: str,
    amount_minor: Optional[int] = None,
    notes: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    """Initiates a full or partial refund via Razorpay Refunds API."""
    if is_placeholder_key():
        raise RuntimeError("Razorpay API credentials are not configured.")
    client = _get_razorpay_client()
    data: Dict[str, Any] = {}
    if amount_minor is not None and amount_minor > 0:
        data["amount"] = int(amount_minor)
    if notes:
        data["notes"] = notes
    return client.payment.refund(payment_id, data)


def create_razorpay_subscription(
    plan_id: str,
    total_count: int = 120,
    customer_notify: int = 1,
) -> Dict[str, Any]:
    """
    Creates a subscription with Razorpay Subscriptions API.
    Never generates mock IDs in production.
    """
    if is_placeholder_key():
        if not _allow_mock_fallback():
            raise RuntimeError("Razorpay live credentials are not configured in production.")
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
    if is_placeholder_key():
        if not _allow_mock_fallback():
            raise RuntimeError("Razorpay live credentials are not configured in production.")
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

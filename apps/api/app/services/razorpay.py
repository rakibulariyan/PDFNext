import hmac
import hashlib
import uuid
from typing import Dict, Any, Optional
import httpx
from app.core.config import settings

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

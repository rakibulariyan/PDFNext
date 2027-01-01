import json
import hmac
import hashlib
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient
from app.core.config import settings
from app.models.user import User
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.models.webhook_event import WebhookEvent
from app.services.entitlements import get_user_entitlements

def generate_razorpay_signature(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


@pytest.fixture(autouse=True)
def _use_mock_razorpay_in_unit_tests(monkeypatch):
    """Keep billing unit tests deterministic without hitting live Razorpay APIs."""
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_placeholder")

def test_get_plans(client: TestClient):
    res = client.get("/api/v1/plans")
    assert res.status_code == 200
    plans = res.json()
    assert len(plans) >= 2
    codes = [p["code"] for p in plans]
    assert "free" in codes
    assert "pro_monthly" in codes

def test_create_subscription_unauthenticated(client: TestClient):
    client.cookies.clear()
    res = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})
    assert res.status_code == 401

def test_create_subscription_free_plan_rejected(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "sub_user1@example.com", "password": "Password123!"},
    )
    res = client.post("/api/v1/billing/subscriptions", json={"plan_code": "free"})
    assert res.status_code == 400
    assert res.json()["detail"]["error"]["code"] == "CANNOT_PURCHASE_FREE_PLAN"

def test_create_subscription_invalid_plan(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "plan_tester@example.com", "password": "Password123!"},
    )
    res = client.post("/api/v1/billing/subscriptions", json={"plan_code": "non_existent"})
    assert res.status_code == 404
    assert res.json()["detail"]["error"]["code"] == "PLAN_NOT_FOUND"

def test_create_subscription_and_get_current(client: TestClient, db):
    # Register new user
    client.post(
        "/api/v1/auth/register",
        json={"email": "subscriber@example.com", "password": "Password123!"},
    )

    # Initially current subscription should be null
    res_curr_initial = client.get("/api/v1/billing/subscriptions/current")
    assert res_curr_initial.status_code == 200
    assert res_curr_initial.json() is None

    # Create subscription
    res_create = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})
    assert res_create.status_code == 201
    data = res_create.json()
    assert "subscription_id" in data
    assert "provider_subscription_id" in data
    assert data["provider_subscription_id"].startswith("sub_")

    # Current subscription now returns the newly created subscription
    res_curr = client.get("/api/v1/billing/subscriptions/current")
    assert res_curr.status_code == 200
    assert res_curr.json()["status"] == "created"

    # Retrying after an abandoned unpaid 'created' attempt expires it and succeeds
    res_retry = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})
    assert res_retry.status_code == 201
    assert res_retry.json()["provider_subscription_id"] != data["provider_subscription_id"]

    # Once a subscription is truly active, creating another returns 409
    new_sub = (
        db.query(Subscription)
        .filter(Subscription.provider_subscription_id == res_retry.json()["provider_subscription_id"])
        .first()
    )
    new_sub.status = "active"
    db.commit()

    res_duplicate = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})
    assert res_duplicate.status_code == 409

def test_cancel_subscription(client: TestClient):
    client.post(
        "/api/v1/auth/register",
        json={"email": "canceller@example.com", "password": "Password123!"},
    )
    client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})

    res_cancel = client.post("/api/v1/billing/subscriptions/cancel")
    assert res_cancel.status_code == 200
    assert res_cancel.json()["cancel_at_period_end"] is True

def test_webhook_invalid_signature_rejected(client: TestClient):
    payload = json.dumps({"event": "subscription.activated"}).encode("utf-8")
    res = client.post(
        "/api/v1/webhooks/razorpay",
        content=payload,
        headers={"x-razorpay-signature": "bad_signature"},
    )
    assert res.status_code == 400
    assert res.json()["detail"]["error"]["code"] == "INVALID_SIGNATURE"

def test_webhook_subscription_activated_and_idempotency(client: TestClient, db):
    # 1. Create a user and subscription
    client.post(
        "/api/v1/auth/register",
        json={"email": "webhook_user@example.com", "password": "Password123!"},
    )
    user = db.query(User).filter(User.email == "webhook_user@example.com").first()

    # Pre-subscription entitlements check
    initial_entitlements = get_user_entitlements(db, user.id)
    assert initial_entitlements["tier"] == "free"

    res_sub = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly"})
    sub_data = res_sub.json()
    rzp_sub_id = sub_data["provider_subscription_id"]

    # 2. Simulate Razorpay webhook for subscription.activated with payment
    event_payload = {
        "event_id": f"evt_test_act_{rzp_sub_id}",
        "event": "subscription.activated",
        "payload": {
            "subscription": {
                "entity": {
                    "id": rzp_sub_id,
                    "current_start": int(datetime.now(timezone.utc).timestamp()),
                    "current_end": int((datetime.now(timezone.utc) + timedelta(days=30)).timestamp()),
                }
            },
            "payment": {
                "entity": {
                    "id": f"pay_{rzp_sub_id}",
                    "subscription_id": rzp_sub_id,
                    "amount": 49900,
                    "currency": "INR",
                    "status": "captured",
                    "order_id": "order_12345",
                }
            }
        }
    }
    raw_body = json.dumps(event_payload).encode("utf-8")
    sig = generate_razorpay_signature(raw_body, settings.RAZORPAY_WEBHOOK_SECRET)

    res_webhook = client.post(
        "/api/v1/webhooks/razorpay",
        content=raw_body,
        headers={"x-razorpay-signature": sig},
    )
    assert res_webhook.status_code == 200
    assert res_webhook.json()["status"] == "success"

    # 3. Verify subscription is now active in DB
    db_sub = db.query(Subscription).filter(Subscription.provider_subscription_id == rzp_sub_id).first()
    assert db_sub.status == "active"
    assert db_sub.current_period_end is not None

    # 4. Verify payment was recorded
    payment = db.query(Payment).filter(Payment.subscription_id == db_sub.id).first()
    assert payment is not None
    assert payment.amount_minor == 49900
    assert payment.status == "captured"

    # 5. Check user entitlements updated to Pro
    updated_entitlements = get_user_entitlements(db, user.id)
    assert updated_entitlements["tier"] == "pro"
    assert updated_entitlements["max_file_mb"] == 200

    # 6. Idempotency test: send identical webhook again
    res_repeat = client.post(
        "/api/v1/webhooks/razorpay",
        content=raw_body,
        headers={"x-razorpay-signature": sig},
    )
    assert res_repeat.status_code == 200
    assert res_repeat.json()["status"] == "duplicate"

    # Ensure no duplicate payment was created
    payment_count = db.query(Payment).filter(Payment.subscription_id == db_sub.id).count()
    assert payment_count == 1

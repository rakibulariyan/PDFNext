import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.models.monetization import Coupon, CouponRedemption
from app.models.payment import Payment
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.user import User
from app.services.billing_sync import compute_billing_summary
from app.services.razorpay import create_razorpay_order, create_razorpay_subscription


def _sign_payment(order_id: str, payment_id: str) -> str:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(settings.RAZORPAY_KEY_SECRET.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def _sign_webhook(raw_body: bytes) -> str:
    return hmac.new(settings.RAZORPAY_WEBHOOK_SECRET.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


def _register_and_login(client: TestClient, db, email: str, is_admin: bool = False) -> User:
    client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!"})
    user = db.query(User).filter(User.email == email).first()
    if is_admin:
        user.role = "admin"
        db.commit()
    client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"})
    return user


def test_save99_coupon_sync_idempotency_and_revenue_accuracy(client: TestClient, db):
    user = _register_and_login(client, db, "save99_buyer@example.com")

    # Seed SAVE99 (99% off)
    coupon = Coupon(
        name="SAVE99 Launch",
        code="SAVE99",
        discount_type="percentage",
        discount_value=99,
        currency="INR",
        per_user_redemption_limit=1,
        is_active=True,
    )
    db.add(coupon)
    db.commit()

    # 1. Create an abandoned unpaid order first — must NOT count as revenue!
    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        return_value={"id": "order_abandoned_1", "amount": 49900, "currency": "INR", "receipt": "r0"},
    ):
        ab_res = client.post("/api/v1/billing/create-order", json={"plan_code": "pro_monthly"})
        assert ab_res.status_code == 201

    # 2. Create SAVE99 order (49900 - 49401 = 499 paise = ₹4.99)
    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        return_value={"id": "order_save99_1", "amount": 499, "currency": "INR", "receipt": "r1"},
    ):
        ord_res = client.post(
            "/api/v1/billing/create-order",
            json={"plan_code": "pro_monthly", "coupon_code": "SAVE99"},
        )
        assert ord_res.status_code == 201
        data = ord_res.json()
        assert data["amount"] == 499
        assert data["original_amount_minor"] == 49900
        assert data["discount_minor"] == 49401
        assert data["coupon_applied"] == "SAVE99"

    # Coupon redemption count must STILL be 0 before payment capture
    db.refresh(coupon)
    assert coupon.redemption_count == 0

    # 3. Verify payment signature -> captures ₹4.99, activates Pro, increments SAVE99 to 1
    sig = _sign_payment("order_save99_1", "pay_save99_real_1")
    ver_res = client.post(
        "/api/v1/billing/verify-payment",
        json={
            "razorpay_order_id": "order_save99_1",
            "razorpay_payment_id": "pay_save99_real_1",
            "razorpay_signature": sig,
        },
    )
    assert ver_res.status_code == 200
    assert ver_res.json()["verified"] is True

    db.refresh(coupon)
    assert coupon.redemption_count == 1
    assert db.query(CouponRedemption).filter(CouponRedemption.coupon_id == coupon.id).count() == 1

    pay = db.query(Payment).filter(Payment.provider_order_id == "order_save99_1").first()
    assert pay.status == "captured"
    assert pay.provider_payment_id == "pay_save99_real_1"
    assert pay.original_amount_minor == 49900
    assert pay.discount_minor == 49401
    assert pay.amount_minor == 499
    assert pay.coupon_code == "SAVE99"

    # 4. Duplicate payment.captured webhook must NOT double-count SAVE99 or double-activate
    wh_payload = json.dumps(
        {
            "event_id": "evt_save99_dup_1",
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_save99_real_1",
                        "order_id": "order_save99_1",
                        "amount": 499,
                        "currency": "INR",
                        "method": "upi",
                        "fee": 12,
                        "tax": 2,
                    }
                }
            },
        }
    ).encode("utf-8")
    wh_res = client.post(
        "/api/v1/webhooks/razorpay",
        content=wh_payload,
        headers={"x-razorpay-signature": _sign_webhook(wh_payload)},
    )
    assert wh_res.status_code == 200

    db.refresh(coupon)
    assert coupon.redemption_count == 1
    db.refresh(pay)
    assert pay.payment_method == "upi"
    assert pay.gateway_fee_minor == 12
    assert pay.gateway_tax_minor == 2

    # 5. Revenue summary counts ONLY ₹4.99 (499 paise), NEVER the ₹499 abandoned order!
    summary = compute_billing_summary(db)
    assert summary["total_captured_revenue_minor"] == 499
    assert summary["gross_order_value_minor"] == 49900
    assert summary["total_discounts_minor"] == 49401
    assert summary["net_revenue_minor"] == 499
    assert summary["successful_payments"] == 1
    assert summary["pending_payments"] == 1

    # 6. Refund webhook updates payment & reduces net revenue
    ref_payload = json.dumps(
        {
            "event_id": "evt_save99_ref_1",
            "event": "refund.processed",
            "payload": {
                "refund": {
                    "entity": {
                        "id": "rfnd_test_1",
                        "payment_id": "pay_save99_real_1",
                        "amount": 499,
                    }
                }
            },
        }
    ).encode("utf-8")
    ref_res = client.post(
        "/api/v1/webhooks/razorpay",
        content=ref_payload,
        headers={"x-razorpay-signature": _sign_webhook(ref_payload)},
    )
    assert ref_res.status_code == 200
    db.refresh(pay)
    assert pay.status == "refunded"
    assert pay.refund_status == "full"
    assert compute_billing_summary(db)["net_revenue_minor"] == 0


def test_100_percent_coupon_activates_complimentary_without_razorpay(client: TestClient, db):
    _register_and_login(client, db, "free100_user@example.com")
    coupon = Coupon(
        name="100% Free",
        code="FREE100",
        discount_type="percentage",
        discount_value=100,
        currency="INR",
        per_user_redemption_limit=1,
        is_active=True,
    )
    db.add(coupon)
    db.commit()

    with patch("app.api.v1.endpoints.billing.create_razorpay_order") as mock_rzp:
        res = client.post(
            "/api/v1/billing/create-order",
            json={"plan_code": "pro_monthly", "coupon_code": "FREE100"},
        )
        assert res.status_code == 201
        assert res.json()["is_complimentary"] is True
        assert res.json()["amount"] == 0
        mock_rzp.assert_not_called()

    db.refresh(coupon)
    assert coupon.redemption_count == 1


def test_mock_ids_forbidden_in_production(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_placeholder")

    with pytest.raises(RuntimeError, match="production"):
        create_razorpay_order(amount=49900, currency="INR")

    with pytest.raises(RuntimeError, match="production"):
        create_razorpay_subscription(plan_id="plan_test")


def test_admin_billing_summary_customer_search_and_sub_action(client: TestClient, db):
    admin = _register_and_login(client, db, "billing_admin@example.com", is_admin=True)
    plan = db.query(Plan).filter(Plan.code == "pro_monthly").first()
    if not plan:
        client.get("/api/v1/plans")
        plan = db.query(Plan).filter(Plan.code == "pro_monthly").first()

    sub = Subscription(
        user_id=admin.id,
        plan_id=plan.id,
        provider="complimentary",
        provider_subscription_id="comp_test_action_1",
        source_type="complimentary",
        auto_renew=False,
        status="active",
        current_period_start=datetime.now(timezone.utc),
        current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add(sub)
    db.commit()

    sum_res = client.get("/api/v1/admin/billing/summary")
    assert sum_res.status_code == 200
    assert "net_revenue_minor" in sum_res.json()

    search_res = client.get("/api/v1/admin/customers/search?q=billing_admin")
    assert search_res.status_code == 200
    assert any(u["email"] == "billing_admin@example.com" for u in search_res.json())

    ext_res = client.post(
        f"/api/v1/admin/subscriptions/{sub.id}/action",
        json={"action": "extend", "days": 15},
    )
    assert ext_res.status_code == 200
    assert ext_res.json()["status"] == "active"

    rev_res = client.post(
        f"/api/v1/admin/subscriptions/{sub.id}/action",
        json={"action": "revoke"},
    )
    assert rev_res.status_code == 200
    assert rev_res.json()["status"] == "revoked"



def test_duplicate_active_order_and_coupon_blocked_and_expired_can_renew(client: TestClient, db):
    user = _register_and_login(client, db, "active_dup_guard@example.com")
    client.get("/api/v1/plans")
    plan = db.query(Plan).filter(Plan.code == "pro_monthly").first()

    # Seed active Pro monthly subscription
    sub = Subscription(
        user_id=user.id,
        plan_id=plan.id,
        provider="razorpay",
        provider_subscription_id="order_active_guard_1",
        source_type="razorpay_order",
        auto_renew=False,
        billing_interval="month",
        status="active",
        current_period_start=datetime.now(timezone.utc),
        current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
    )
    coupon = Coupon(
        name="Repeat Guard",
        code="REPEAT50",
        discount_type="percentage",
        discount_value=50,
        currency="INR",
        per_user_redemption_limit=2,
        is_active=True,
    )
    db.add(sub)
    db.add(coupon)
    db.commit()

    # 1. Direct /create-order for same plan & interval must return 409 ACTIVE_SUBSCRIPTION_EXISTS
    with patch("app.api.v1.endpoints.billing.create_razorpay_order") as mock_rzp:
        dup_res = client.post(
            "/api/v1/billing/create-order",
            json={"plan_code": "pro_monthly", "billing_interval": "month"},
        )
        assert dup_res.status_code == 409
        assert dup_res.json()["detail"]["error"]["code"] == "ACTIVE_SUBSCRIPTION_EXISTS"
        mock_rzp.assert_not_called()

    # 2. Coupon validation for same active plan & interval must return 409
    cup_res = client.post(
        "/api/v1/coupons/validate",
        json={"code": "REPEAT50", "plan_code": "pro_monthly", "billing_interval": "month"},
    )
    assert cup_res.status_code == 409
    assert cup_res.json()["detail"]["error"]["code"] == "ACTIVE_SUBSCRIPTION_EXISTS"

    # 3. Once subscription expires, /subscriptions/current returns None and renewal order succeeds!
    sub.current_period_end = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()

    curr_res = client.get("/api/v1/billing/subscriptions/current")
    assert curr_res.status_code == 200
    assert curr_res.json() is None

    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        return_value={"id": "order_renew_ok_1", "amount": 49900, "currency": "INR", "receipt": "rnw1"},
    ):
        renew_res = client.post(
            "/api/v1/billing/create-order",
            json={"plan_code": "pro_monthly", "billing_interval": "month"},
        )
        assert renew_res.status_code == 201
        assert renew_res.json()["order_id"] == "order_renew_ok_1"

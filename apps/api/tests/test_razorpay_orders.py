import hmac
import hashlib
from unittest.mock import patch
import razorpay.errors as rzp_errors
from fastapi.testclient import TestClient

from app.core.config import settings
from app.models.payment import Payment


def _login_test_user(client: TestClient, email: str = "rzp_order_user@example.com"):
    client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongUserPass123!"},
    )
    client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongUserPass123!"},
    )


def test_create_order_requires_auth(client: TestClient):
    client.cookies.clear()
    res = client.post("/api/v1/billing/create-order", json={"amount": 50000, "currency": "INR"})
    assert res.status_code == 401


def test_create_order_rejects_amount_below_minimum(client: TestClient, db):
    _login_test_user(client, "rzp_min_amt@example.com")
    res = client.post("/api/v1/billing/create-order", json={"amount": 99, "currency": "INR"})
    assert res.status_code == 400
    assert res.json()["detail"]["error"]["code"] == "INVALID_AMOUNT"


def test_create_order_handles_auth_and_api_errors(client: TestClient, db):
    _login_test_user(client, "rzp_err_user@example.com")

    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        side_effect=rzp_errors.BadRequestError("Authentication failed"),
    ):
        res_auth = client.post("/api/v1/billing/create-order", json={"amount": 49900, "currency": "INR"})
        assert res_auth.status_code == 401
        assert res_auth.json()["detail"]["error"]["code"] == "RAZORPAY_AUTH_FAILED"

    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        side_effect=RuntimeError("Gateway timeout"),
    ):
        res_api = client.post("/api/v1/billing/create-order", json={"amount": 49900, "currency": "INR"})
        assert res_api.status_code == 500
        assert res_api.json()["detail"]["error"]["code"] == "RAZORPAY_ORDER_FAILED"


def test_create_order_and_verify_payment_signature_lifecycle(client: TestClient, db):
    _login_test_user(client, "rzp_happy@example.com")

    mock_order = {
        "id": "order_test_1234567890",
        "entity": "order",
        "amount": 49900,
        "currency": "INR",
        "receipt": "rcpt_test_1",
        "status": "created",
    }
    with patch("app.api.v1.endpoints.billing.create_razorpay_order", return_value=mock_order):
        order_res = client.post(
            "/api/v1/billing/create-order",
            json={"amount": 49900, "currency": "INR", "receipt": "rcpt_test_1"},
        )
    assert order_res.status_code == 201
    order_data = order_res.json()
    assert order_data["order_id"] == "order_test_1234567890"
    assert order_data["amount"] == 49900
    assert order_data["currency"] == "INR"
    assert order_data["key_id"] == settings.RAZORPAY_KEY_ID

    # Missing fields -> 400
    miss_res = client.post(
        "/api/v1/billing/verify-payment",
        json={"razorpay_order_id": "order_test_1234567890"},
    )
    assert miss_res.status_code == 400
    assert miss_res.json()["detail"]["error"]["code"] == "MISSING_PAYMENT_FIELDS"

    # Signature mismatch -> 400, payment NOT marked captured
    bad_res = client.post(
        "/api/v1/billing/verify-payment",
        json={
            "razorpay_order_id": "order_test_1234567890",
            "razorpay_payment_id": "pay_test_999",
            "razorpay_signature": "bad_sig_value",
        },
    )
    assert bad_res.status_code == 400
    assert bad_res.json()["detail"]["error"]["code"] == "INVALID_SIGNATURE"

    payment = db.query(Payment).filter(Payment.provider_order_id == "order_test_1234567890").first()
    assert payment is not None
    assert payment.status == "created"

    # Valid HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET) -> 200, payment captured
    payload = "order_test_1234567890|pay_test_999".encode("utf-8")
    valid_sig = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
        payload,
        hashlib.sha256,
    ).hexdigest()

    ok_res = client.post(
        "/api/v1/billing/verify-payment",
        json={
            "razorpay_order_id": "order_test_1234567890",
            "razorpay_payment_id": "pay_test_999",
            "razorpay_signature": valid_sig,
        },
    )
    assert ok_res.status_code == 200
    assert ok_res.json()["verified"] is True
    assert ok_res.json()["status"] == "success"

    db.refresh(payment)
    assert payment.status == "captured"
    assert payment.provider_payment_id == "pay_test_999"

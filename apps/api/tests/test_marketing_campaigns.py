import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.core.config import settings
from app.models.monetization import CampaignEvent, Coupon, CouponClaim, MarketingCampaign
from app.models.user import User
from app.services.marketing_service import get_campaign_analytics


def _sign_payment(order_id: str, payment_id: str) -> str:
    payload = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(settings.RAZORPAY_KEY_SECRET.encode("utf-8"), payload, hashlib.sha256).hexdigest()


def test_guest_claim_offer_badge_sync_and_purchase_attribution(client: TestClient, db):
    client.get("/api/v1/plans")

    coupon = Coupon(
        name="Promo 80",
        code="PROMO80",
        discount_type="percentage",
        discount_value=80,
        currency="INR",
        per_user_redemption_limit=1,
        is_active=True,
    )
    db.add(coupon)
    db.flush()

    # Deliberately set a contradictory discount_label ("20% OFF") —
    # backend must ALWAYS derive canonical "80% OFF" from linked coupon!
    camp = MarketingCampaign(
        name="Flash 80",
        campaign_type="discount_popup",
        headline="Save 80% on PDFNext Pro",
        discount_label="20% OFF",
        coupon_id=coupon.id,
        auto_apply_discount=True,
        trigger_type="time_on_site",
        trigger_delay_seconds=30,
        is_active=True,
        is_public=True,
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.add(camp)
    db.commit()
    db.refresh(camp)

    # 1. Fresh guest with NO cookie sees campaign with canonical "80% OFF" badge
    client.cookies.clear()
    act_res = client.get("/api/v1/marketing/active?page_path=/")
    assert act_res.status_code == 200
    found = next(c for c in act_res.json() if c["id"] == str(camp.id))
    assert found["discount_label"] == "80% OFF"
    assert found["coupon_code"] == "PROMO80"
    assert found["original_price_minor"] == 49900
    assert found["discount_amount_minor"] == 39920
    assert found["discounted_price_minor"] == 9980

    # 2. First-time guest clicks Claim Offer -> issues guest cookie, records claim & CouponClaim
    claim_res = client.post(f"/api/v1/marketing/campaigns/{camp.id}/claim")
    assert claim_res.status_code == 200
    cdata = claim_res.json()
    assert cdata["claimed"] is True
    assert cdata["coupon_code"] == "PROMO80"
    assert cdata["discount_label"] == "80% OFF"
    assert f"/pricing?campaign={camp.id}" == cdata["redirect_url"]

    # Claim must NOT consume coupon redemption yet!
    db.refresh(coupon)
    assert coupon.redemption_count == 0

    # 3. Guest registers -> guest CouponClaim migrates seamlessly to user account
    reg_res = client.post(
        "/api/v1/auth/register",
        json={"email": "camp_buyer@example.com", "password": "StrongPassword123!"},
    )
    assert reg_res.status_code == 201
    client.post("/api/v1/auth/link-guest")

    user = db.query(User).filter(User.email == "camp_buyer@example.com").first()
    migrated = db.query(CouponClaim).filter(CouponClaim.user_id == user.id, CouponClaim.coupon_id == coupon.id).first()
    assert migrated is not None
    assert migrated.campaign_id == camp.id

    # 4. Checkout & verify payment -> records attributed purchase revenue in campaign analytics!
    with patch(
        "app.api.v1.endpoints.billing.create_razorpay_order",
        return_value={"id": "order_camp80_1", "amount": 9980, "currency": "INR", "receipt": "rc1"},
    ):
        ord_res = client.post(
            "/api/v1/billing/create-order",
            json={"plan_code": "pro_monthly", "coupon_code": "PROMO80"},
        )
        assert ord_res.status_code == 201
        assert ord_res.json()["amount"] == 9980

    sig = _sign_payment("order_camp80_1", "pay_camp80_1")
    ver_res = client.post(
        "/api/v1/billing/verify-payment",
        json={
            "razorpay_order_id": "order_camp80_1",
            "razorpay_payment_id": "pay_camp80_1",
            "razorpay_signature": sig,
        },
    )
    assert ver_res.status_code == 200

    analytics = next(a for a in get_campaign_analytics(db) if a["campaign_id"] == str(camp.id))
    assert analytics["claims"] == 1
    assert analytics["purchases"] == 1
    assert analytics["revenue_minor"] == 9980
    assert analytics["discount_minor"] == 39920
    assert analytics["discount_label"] == "80% OFF"


def test_paused_or_expired_campaign_rejected_on_claim(client: TestClient, db):
    camp = MarketingCampaign(
        name="Paused Promo",
        headline="Old offer",
        is_active=False,
        is_public=True,
    )
    db.add(camp)
    db.commit()
    res = client.post(f"/api/v1/marketing/campaigns/{camp.id}/claim")
    assert res.status_code == 400
    assert res.json()["detail"]["error"]["code"] == "CAMPAIGN_INACTIVE"



def test_admin_coupon_lifecycle_duplicate_redemptions_and_safe_delete(client: TestClient, db):
    client.post("/api/v1/auth/register", json={"email": "coupon_adm@example.com", "password": "StrongPassword123!"})
    admin = db.query(User).filter(User.email == "coupon_adm@example.com").first()
    admin.role = "admin"
    db.commit()
    client.post("/api/v1/auth/login", json={"email": "coupon_adm@example.com", "password": "StrongPassword123!"})

    # Create coupon
    c_res = client.post(
        "/api/v1/admin/coupons",
        json={
            "name": "Unused Test",
            "code": "UNUSED15",
            "discount_type": "percentage",
            "discount_value": 15,
            "currency": "INR",
            "per_user_redemption_limit": 1,
        },
    )
    assert c_res.status_code == 201
    cid = c_res.json()["id"]

    # Duplicate coupon
    dup_res = client.post(f"/api/v1/admin/coupons/{cid}/duplicate")
    assert dup_res.status_code == 201
    dup_id = dup_res.json()["id"]

    # List includes computed status
    list_res = client.get("/api/v1/admin/coupons")
    assert list_res.status_code == 200
    items = {c["id"]: c for c in list_res.json()}
    assert items[cid]["status"] == "active"
    assert items[dup_id]["status"] == "inactive"

    # Redemption history returns empty list cleanly
    hist_res = client.get(f"/api/v1/admin/coupons/{cid}/redemptions")
    assert hist_res.status_code == 200
    assert hist_res.json() == []

    # Delete unused duplicate succeeds
    del_ok = client.delete(f"/api/v1/admin/coupons/{dup_id}")
    assert del_ok.status_code == 200

    # Simulate redemption count > 0 -> safe delete must refuse with 409
    coupon = db.query(Coupon).filter(Coupon.code == "UNUSED15").first()
    coupon.redemption_count = 1
    db.commit()
    del_blocked = client.delete(f"/api/v1/admin/coupons/{cid}")
    assert del_blocked.status_code == 409
    assert del_blocked.json()["detail"]["error"]["code"] == "COUPON_HAS_REDEMPTIONS"

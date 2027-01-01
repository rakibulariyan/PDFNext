import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

os.environ["ENVIRONMENT"] = "test"

from app.main import app
from app.db.session import SessionLocal
from app.models.monetization import Coupon, MarketingCampaign
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.tool import Tool
from app.models.user import User
from app.core.auth_security import hash_password


def _unique_email(prefix="monet"):
    return f"{prefix}-{secrets.token_hex(4)}@example.com"


def test_guest_per_tool_quota_four_uses_release_and_idempotency():
    client = TestClient(app)
    g = client.post("/api/v1/guest/session")
    assert g.status_code == 200

    # Tool A: reserve & finalize 4 times
    idem_key = f"idem-{secrets.token_hex(6)}"
    for i in range(4):
        key = idem_key if i == 0 else f"idem-{secrets.token_hex(6)}"
        res = client.post("/api/v1/quota/reserve", json={"tool_slug": "merge-pdf", "idempotency_key": key})
        assert res.status_code == 200
        rid = res.json()["reservation_id"]
        fin = client.post("/api/v1/quota/finalize", json={"reservation_id": rid})
        assert fin.status_code == 200

    # Duplicate idempotency key does NOT consume extra slot
    dup = client.post("/api/v1/quota/reserve", json={"tool_slug": "merge-pdf", "idempotency_key": idem_key})
    assert dup.status_code == 200
    assert dup.json()["duplicate"] is True

    # 5th operation on merge-pdf is blocked with 429 and countdown info
    blocked = client.post("/api/v1/quota/reserve", json={"tool_slug": "merge-pdf"})
    assert blocked.status_code == 429
    quota = blocked.json()["detail"]["quota"]
    assert quota["used"] == 4
    assert quota["remaining"] == 0
    assert quota["next_available_at"] is not None
    assert quota["retry_after_seconds"] > 0

    # Independent tool (split-pdf) still has 4/4 remaining
    split_q = client.get("/api/v1/quota/tools/split-pdf")
    assert split_q.status_code == 200
    assert split_q.json()["remaining"] == 4

    # Reserve and release does NOT consume quota
    r_rel = client.post("/api/v1/quota/reserve", json={"tool_slug": "split-pdf"})
    assert r_rel.status_code == 200
    rid_rel = r_rel.json()["reservation_id"]
    client.post("/api/v1/quota/release", json={"reservation_id": rid_rel})
    split_after = client.get("/api/v1/quota/tools/split-pdf")
    assert split_after.json()["remaining"] == 4


def test_guest_usage_and_coupon_claims_survive_signin():
    client = TestClient(app)
    client.post("/api/v1/guest/session")

    # Consume 2 uses on compress-pdf
    for _ in range(2):
        r = client.post("/api/v1/quota/reserve", json={"tool_slug": "compress-pdf"})
        assert r.status_code == 200
        client.post("/api/v1/quota/finalize", json={"reservation_id": r.json()["reservation_id"]})

    # Claim a coupon as guest
    code = f"GUEST{secrets.token_hex(3).upper()}"
    db = SessionLocal()
    try:
        db.add(Coupon(name="Guest Promo", code=code, discount_type="percentage", discount_value=20, currency="INR", is_active=True))
        db.commit()
    finally:
        db.close()
    cl = client.post("/api/v1/coupons/claim", json={"code": code})
    assert cl.status_code == 200

    # Register & link guest
    email = _unique_email("migrate")
    reg = client.post("/api/v1/auth/register", json={"email": email, "password": "Password123!", "name": "Migrator", "accept_terms": True})
    assert reg.status_code == 201
    client.post("/api/v1/auth/link-guest")

    # Consumed usage MUST still be 2 (never reset!)
    q = client.get("/api/v1/quota/tools/compress-pdf").json()
    assert q["used"] == 2
    assert q["remaining"] == 2

    # Claimed coupon survives sign-in
    claims = client.get("/api/v1/coupons/claimed").json()
    assert any(c["code"] == code for c in claims)


def test_coupons_validation_expiry_and_zero_cost_activation():
    client = TestClient(app)
    email = _unique_email("coupon")
    client.post("/api/v1/auth/register", json={"email": email, "password": "Password123!", "name": "Buyer", "accept_terms": True})

    exp_code = f"EXP{secrets.token_hex(3).upper()}"
    free_code = f"FREE{secrets.token_hex(3).upper()}"
    pct_code = f"PCT{secrets.token_hex(3).upper()}"

    db = SessionLocal()
    try:
        db.add_all([
            Coupon(
                name="Expired",
                code=exp_code,
                discount_type="percentage",
                discount_value=50,
                currency="INR",
                expires_at=datetime.now(timezone.utc) - timedelta(hours=1),
                is_active=True,
            ),
            Coupon(
                name="Huge Fixed",
                code=pct_code,
                discount_type="fixed",
                discount_value=99999900,  # exceeds plan price — must clamp to 0
                currency="INR",
                is_active=True,
            ),
            Coupon(
                name="Free Access",
                code=free_code,
                discount_type="free_access",
                discount_value=100,
                currency="INR",
                is_active=True,
            ),
        ])
        db.commit()
    finally:
        db.close()

    # Expired coupon rejected
    rexp = client.post("/api/v1/coupons/validate", json={"code": exp_code, "plan_code": "pro_monthly", "billing_interval": "month"})
    assert rexp.status_code == 400
    assert rexp.json()["detail"]["error"]["code"] == "COUPON_EXPIRED"

    # Clamped fixed discount never produces negative total
    rpct = client.post("/api/v1/coupons/validate", json={"code": pct_code, "plan_code": "pro_monthly", "billing_interval": "month"})
    assert rpct.status_code == 200
    assert rpct.json()["final_minor"] == 0

    # Zero-cost subscription activation succeeds & lifts free-tier hourly cap
    rsub = client.post("/api/v1/billing/subscriptions", json={"plan_code": "pro_monthly", "billing_interval": "month", "coupon_code": free_code})
    assert rsub.status_code == 201
    assert rsub.json()["final_minor"] == 0

    pro_q = client.get("/api/v1/quota/tools/merge-pdf").json()
    assert pro_q["tier"] == "pro"
    assert pro_q["is_unlimited"] is True


def test_admin_monetization_rbac_and_campaign_analytics():
    client = TestClient(app)
    std_email = _unique_email("std")
    adm_email = _unique_email("adm")

    db = SessionLocal()
    try:
        db.add_all([
            User(email=std_email, name="Std", password_hash=hash_password("Password123!"), role="user", status="active"),
            User(email=adm_email, name="Adm", password_hash=hash_password("AdminPass123!"), role="admin", status="active"),
        ])
        db.commit()
    finally:
        db.close()

    # Public/standard user blocked from admin monetization endpoints
    client.post("/api/v1/auth/login", json={"email": std_email, "password": "Password123!"})
    assert client.get("/api/v1/admin/plans").status_code == 403
    assert client.get("/api/v1/admin/tool-limits").status_code == 403
    assert client.get("/api/v1/admin/coupons").status_code == 403
    assert client.get("/api/v1/admin/campaigns").status_code == 403
    assert client.get("/api/v1/admin/billing-settings").status_code == 403

    # Admin login & campaign creation + event tracking
    adm_client = TestClient(app)
    r_adm = adm_client.post("/api/v1/admin/auth/login", json={"email": adm_email, "password": "AdminPass123!"})
    assert r_adm.status_code == 200

    c_res = adm_client.post("/api/v1/admin/campaigns", json={
        "name": f"Test Promo {secrets.token_hex(2)}",
        "headline": "Save 25% Today",
        "discount_label": "25% OFF",
        "trigger_delay_seconds": 120,
    })
    assert c_res.status_code == 201
    camp_id = c_res.json()["id"]

    # Record impression + purchase
    pub = TestClient(app)
    pub.post("/api/v1/marketing/events", json={"campaign_id": camp_id, "event_type": "impression"})
    pub.post("/api/v1/marketing/events", json={"campaign_id": camp_id, "event_type": "cta_click"})

    analytics = adm_client.get("/api/v1/admin/marketing/analytics").json()
    row = next(a for a in analytics if a["campaign_id"] == camp_id)
    assert row["impressions"] == 1
    assert row["cta_clicks"] == 1

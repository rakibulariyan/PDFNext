import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.admin_security import log_admin_action, require_admin
from app.db.session import get_db
from app.models.monetization import BillingSetting, Coupon, CouponRedemption, MarketingCampaign, UsageEvent
from app.models.payment import Payment
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.tool import Tool
from app.models.user import User
from app.services.marketing_service import get_campaign_analytics
from app.services.quota_service import get_or_init_billing_settings

router = APIRouter()


class AdminPlanRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = None
    amount_minor: int = Field(..., ge=0)
    monthly_price_minor: Optional[int] = Field(None, ge=0)
    quarterly_price_minor: Optional[int] = Field(None, ge=0)
    annual_price_minor: Optional[int] = Field(None, ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    billing_interval: str = Field(default="month")
    provider_plan_id: Optional[str] = None
    entitlements: Dict[str, Any] = Field(default_factory=dict)
    features: List[str] = Field(default_factory=list)
    trial_days: int = Field(default=0, ge=0)
    sort_order: int = 0
    is_recommended: bool = False
    is_public: bool = True
    is_active: bool = True


class AdminPlanUpdateRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    amount_minor: Optional[int] = Field(None, ge=0)
    monthly_price_minor: Optional[int] = Field(None, ge=0)
    quarterly_price_minor: Optional[int] = Field(None, ge=0)
    annual_price_minor: Optional[int] = Field(None, ge=0)
    currency: Optional[str] = None
    entitlements: Optional[Dict[str, Any]] = None
    features: Optional[List[str]] = None
    trial_days: Optional[int] = Field(None, ge=0)
    sort_order: Optional[int] = None
    is_recommended: Optional[bool] = None
    is_public: Optional[bool] = None
    is_active: Optional[bool] = None
    is_archived: Optional[bool] = None


class AdminToolLimitUpdate(BaseModel):
    enabled: Optional[bool] = None
    free_hourly_limit: Optional[int] = Field(None, ge=0)
    pro_hourly_limit: Optional[int] = Field(None, ge=0)
    max_file_mb: Optional[int] = Field(None, ge=1)
    max_pages: Optional[int] = Field(None, ge=1)
    batch_limit: Optional[int] = Field(None, ge=1)
    concurrent_job_limit: Optional[int] = Field(None, ge=1)
    priority: Optional[int] = None


class BulkToolLimitRequest(BaseModel):
    free_hourly_limit: Optional[int] = Field(None, ge=0)
    concurrent_job_limit: Optional[int] = Field(None, ge=1)
    batch_limit: Optional[int] = Field(None, ge=1)


class AdminCouponRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    code: str = Field(..., min_length=2, max_length=64)
    internal_description: Optional[str] = None
    public_description: Optional[str] = None
    discount_type: str = Field(default="percentage")
    discount_value: int = Field(..., ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    applicable_plans: List[str] = Field(default_factory=list)
    applicable_intervals: List[str] = Field(default_factory=list)
    min_purchase_minor: int = Field(default=0, ge=0)
    max_discount_minor: Optional[int] = Field(None, ge=0)
    total_redemption_limit: Optional[int] = Field(None, ge=1)
    per_user_redemption_limit: int = Field(default=1, ge=1)
    starts_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    eligible_segment: str = Field(default="all")
    duration: str = Field(default="first_payment")
    is_stackable: bool = False
    is_active: bool = True


class AdminCampaignRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    campaign_type: str = Field(default="discount_popup")
    headline: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    discount_label: Optional[str] = None
    discount_type: Optional[str] = None
    discount_value: Optional[int] = Field(None, ge=0)
    cta_text: str = Field(default="Claim Offer")
    cta_url: str = Field(default="/pricing")
    terms_text: Optional[str] = None
    coupon_id: Optional[uuid.UUID] = None
    applicable_plans: List[str] = Field(default_factory=list)
    auto_apply_discount: bool = False
    trigger_type: str = Field(default="time_on_site")
    trigger_delay_seconds: int = Field(default=120, ge=0)
    trigger_page_count: int = Field(default=1, ge=1)
    page_targeting: List[str] = Field(default_factory=list)
    user_targeting: str = Field(default="free_and_guests")
    device_targeting: str = Field(default="all")
    max_impressions_per_session: int = Field(default=1, ge=1)
    max_impressions_per_day: int = Field(default=1, ge=1)
    max_impressions_per_user: int = Field(default=5, ge=1)
    dismissal_cooldown_hours: int = Field(default=24, ge=0)
    priority: int = 0
    starts_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    is_public: bool = True
    is_active: bool = True


class AdminBillingSettingsUpdate(BaseModel):
    default_currency: Optional[str] = None
    tax_rate_bps: Optional[int] = Field(None, ge=0, le=5000)
    tax_label: Optional[str] = None
    free_default_hourly_limit: Optional[int] = Field(None, ge=0)
    global_worker_concurrency: Optional[int] = Field(None, ge=1)
    invoice_prefix: Optional[str] = None
    support_email: Optional[str] = None


class GrantSubscriptionRequest(BaseModel):
    user_id: uuid.UUID
    plan_code: str
    duration_days: int = Field(default=30, ge=1, le=3650)


# -------------------- Plans --------------------

@router.get("/plans")
def admin_list_plans(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    plans = db.query(Plan).order_by(Plan.sort_order.asc(), Plan.amount_minor.asc()).all()
    return [
        {
            "id": str(p.id),
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "amount_minor": p.amount_minor,
            "monthly_price_minor": p.monthly_price_minor,
            "quarterly_price_minor": p.quarterly_price_minor,
            "annual_price_minor": p.annual_price_minor,
            "currency": p.currency,
            "billing_interval": p.billing_interval,
            "entitlements": p.entitlements,
            "features": p.features or [],
            "trial_days": p.trial_days,
            "sort_order": p.sort_order,
            "is_recommended": p.is_recommended,
            "is_public": p.is_public,
            "is_archived": p.is_archived,
            "is_active": p.is_active,
        }
        for p in plans
    ]


@router.post("/plans", status_code=status.HTTP_201_CREATED)
def admin_create_plan(
    req: AdminPlanRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    code_clean = req.code.strip().lower()
    if db.query(Plan).filter(Plan.code == code_clean).first():
        raise HTTPException(status_code=409, detail={"error": {"code": "PLAN_EXISTS", "message": "Plan code already exists."}})
    plan = Plan(
        code=code_clean,
        name=req.name.strip(),
        description=req.description,
        amount_minor=req.amount_minor,
        monthly_price_minor=req.monthly_price_minor,
        quarterly_price_minor=req.quarterly_price_minor,
        annual_price_minor=req.annual_price_minor,
        currency=req.currency.upper(),
        billing_interval=req.billing_interval,
        provider_plan_id=req.provider_plan_id,
        entitlements=req.entitlements,
        features=req.features,
        trial_days=req.trial_days,
        sort_order=req.sort_order,
        is_recommended=req.is_recommended,
        is_public=req.is_public,
        is_active=req.is_active,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    log_admin_action(db, admin, "create_plan", "plan", str(plan.id), {"code": plan.code, "amount_minor": plan.amount_minor}, request)
    return {"id": str(plan.id), "code": plan.code, "name": plan.name}


@router.patch("/plans/{plan_id}")
def admin_update_plan(
    plan_id: uuid.UUID,
    req: AdminPlanUpdateRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    plan = db.query(Plan).filter(Plan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail={"error": {"code": "PLAN_NOT_FOUND", "message": "Plan not found."}})
    updates = req.model_dump(exclude_unset=True)
    for k, v in updates.items():
        if k == "currency" and v:
            v = v.upper()
        setattr(plan, k, v)
    db.commit()
    log_admin_action(db, admin, "update_plan", "plan", str(plan.id), updates, request)
    return {"id": str(plan.id), "code": plan.code, "status": "updated"}


# -------------------- Tool Limits --------------------

@router.get("/tool-limits")
def admin_list_tool_limits(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    tools = db.query(Tool).order_by(Tool.sort_order.asc(), Tool.name.asc()).all()
    counts_rows = (
        db.query(UsageEvent.tool_slug, UsageEvent.status, func.count(UsageEvent.id))
        .group_by(UsageEvent.tool_slug, UsageEvent.status)
        .all()
    )
    stats_map: Dict[str, Dict[str, int]] = {}
    for slug, st, cnt in counts_rows:
        stats_map.setdefault(slug, {"completed": 0, "released": 0, "limit_exceeded": 0})
        if st in stats_map[slug]:
            stats_map[slug][st] = int(cnt)

    return [
        {
            "id": str(t.id),
            "slug": t.slug,
            "name": t.name,
            "category": t.category,
            "processing_mode": t.processing_mode,
            "enabled": t.enabled,
            "free_hourly_limit": t.free_hourly_limit,
            "pro_hourly_limit": t.pro_hourly_limit,
            "max_file_mb": t.max_file_mb,
            "max_pages": t.max_pages,
            "batch_limit": t.batch_limit,
            "concurrent_job_limit": t.concurrent_job_limit,
            "priority": t.priority,
            "successful_ops": stats_map.get(t.slug, {}).get("completed", 0),
            "failed_ops": stats_map.get(t.slug, {}).get("released", 0),
            "limit_exceeded_events": stats_map.get(t.slug, {}).get("limit_exceeded", 0),
        }
        for t in tools
    ]


@router.patch("/tool-limits/{tool_id}")
def admin_update_tool_limit(
    tool_id: uuid.UUID,
    req: AdminToolLimitUpdate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    tool = db.query(Tool).filter(Tool.id == tool_id).first()
    if not tool:
        raise HTTPException(status_code=404, detail={"error": {"code": "TOOL_NOT_FOUND", "message": "Tool not found."}})
    updates = req.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(tool, k, v)
    db.commit()
    log_admin_action(db, admin, "update_tool_limit", "tool", str(tool.id), updates, request)
    return {"id": str(tool.id), "slug": tool.slug, "status": "updated"}


@router.post("/tool-limits/bulk")
def admin_bulk_update_tool_limits(
    req: BulkToolLimitRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    updates = req.model_dump(exclude_unset=True)
    tools = db.query(Tool).all()
    for t in tools:
        for k, v in updates.items():
            setattr(t, k, v)
    db.commit()
    log_admin_action(db, admin, "bulk_update_tool_limits", "tool", "all", updates, request)
    return {"updated_count": len(tools)}


# -------------------- Coupons --------------------

def _compute_coupon_status(c: Coupon, now: datetime) -> str:
    if not c.is_active:
        return "inactive"
    starts = c.starts_at
    if starts and not starts.tzinfo:
        starts = starts.replace(tzinfo=timezone.utc)
    expires = c.expires_at
    if expires and not expires.tzinfo:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires and now >= expires:
        return "expired"
    if c.total_redemption_limit is not None and c.redemption_count >= c.total_redemption_limit:
        return "exhausted"
    if starts and now < starts:
        return "scheduled"
    return "active"


@router.get("/coupons")
def admin_list_coupons(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    coupons = db.query(Coupon).order_by(Coupon.created_at.desc()).all()
    redemptions = db.query(CouponRedemption).all()
    stats: Dict[uuid.UUID, Dict[str, Any]] = {}
    for r in redemptions:
        st = stats.setdefault(r.coupon_id, {"discount_minor": 0, "revenue_minor": 0, "users": set(), "count": 0})
        st["discount_minor"] += int(r.discount_minor or 0)
        st["revenue_minor"] += int(r.final_minor or 0)
        st["users"].add(r.user_id)
        st["count"] += 1

    return [
        {
            "id": str(c.id),
            "name": c.name,
            "code": c.code,
            "internal_description": c.internal_description,
            "public_description": c.public_description,
            "discount_type": c.discount_type,
            "discount_value": int(c.discount_value),
            "currency": c.currency,
            "applicable_plans": c.applicable_plans or [],
            "applicable_intervals": c.applicable_intervals or [],
            "min_purchase_minor": int(c.min_purchase_minor),
            "max_discount_minor": int(c.max_discount_minor) if c.max_discount_minor is not None else None,
            "total_redemption_limit": c.total_redemption_limit,
            "per_user_redemption_limit": c.per_user_redemption_limit,
            "redemption_count": c.redemption_count,
            "verified_redemptions": stats.get(c.id, {}).get("count", 0),
            "unique_customers": len(stats.get(c.id, {}).get("users", set())),
            "total_discount_minor": stats.get(c.id, {}).get("discount_minor", 0),
            "total_revenue_minor": stats.get(c.id, {}).get("revenue_minor", 0),
            "eligible_segment": c.eligible_segment,
            "duration": c.duration,
            "is_stackable": bool(c.is_stackable),
            "is_active": c.is_active,
            "status": _compute_coupon_status(c, now),
            "starts_at": c.starts_at.isoformat() if c.starts_at else None,
            "expires_at": c.expires_at.isoformat() if c.expires_at else None,
            "created_at": c.created_at.isoformat(),
        }
        for c in coupons
    ]


@router.get("/coupons/{coupon_id}/redemptions")
def admin_coupon_redemptions(
    coupon_id: uuid.UUID,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    coupon = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not coupon:
        raise HTTPException(status_code=404, detail={"error": {"code": "COUPON_NOT_FOUND", "message": "Coupon not found."}})
    rows = (
        db.query(CouponRedemption, User.email, User.name, Payment, Subscription, Plan)
        .join(User, CouponRedemption.user_id == User.id)
        .outerjoin(Payment, CouponRedemption.payment_id == Payment.id)
        .outerjoin(Subscription, CouponRedemption.subscription_id == Subscription.id)
        .outerjoin(Plan, Subscription.plan_id == Plan.id)
        .filter(CouponRedemption.coupon_id == coupon_id)
        .order_by(CouponRedemption.redeemed_at.desc())
        .all()
    )
    return [
        {
            "id": str(r.id),
            "coupon_code": coupon.code,
            "customer_name": name,
            "customer_email": email,
            "plan_name": plan.name if plan else None,
            "billing_interval": (sub.billing_interval if sub else None) or (pay.billing_interval if pay else None),
            "original_minor": int(r.original_minor or 0),
            "discount_minor": int(r.discount_minor or 0),
            "final_minor": int(r.final_minor or 0),
            "currency": r.currency,
            "provider_order_id": pay.provider_order_id if pay else None,
            "provider_payment_id": pay.provider_payment_id if pay else None,
            "payment_status": pay.status if pay else "complimentary",
            "subscription_expiry": sub.current_period_end.isoformat() if (sub and sub.current_period_end) else None,
            "redeemed_at": r.redeemed_at.isoformat(),
        }
        for r, email, name, pay, sub, plan in rows
    ]


@router.post("/coupons", status_code=status.HTTP_201_CREATED)
def admin_create_coupon(
    req: AdminCouponRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    code_clean = req.code.strip().upper()
    if db.query(Coupon).filter(Coupon.code == code_clean).first():
        raise HTTPException(status_code=409, detail={"error": {"code": "COUPON_EXISTS", "message": "Coupon code already exists."}})
    data = req.model_dump()
    data["code"] = code_clean
    data["currency"] = req.currency.upper()
    coupon = Coupon(**data)
    db.add(coupon)
    db.commit()
    db.refresh(coupon)
    log_admin_action(db, admin, "create_coupon", "coupon", str(coupon.id), {"code": coupon.code, "discount_type": coupon.discount_type, "discount_value": coupon.discount_value}, request)
    return {"id": str(coupon.id), "code": coupon.code}


@router.patch("/coupons/{coupon_id}")
def admin_update_coupon(
    coupon_id: uuid.UUID,
    payload: Dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    coupon = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not coupon:
        raise HTTPException(status_code=404, detail={"error": {"code": "COUPON_NOT_FOUND", "message": "Coupon not found."}})
    allowed = {
        "name",
        "internal_description",
        "public_description",
        "discount_type",
        "discount_value",
        "applicable_plans",
        "applicable_intervals",
        "min_purchase_minor",
        "max_discount_minor",
        "total_redemption_limit",
        "per_user_redemption_limit",
        "eligible_segment",
        "duration",
        "is_stackable",
        "is_active",
        "starts_at",
        "expires_at",
    }
    changes = {}
    for k, v in payload.items():
        if k not in allowed:
            continue
        if k in ("starts_at", "expires_at") and isinstance(v, str) and v:
            v = datetime.fromisoformat(v.replace("Z", "+00:00"))
        elif k in ("starts_at", "expires_at") and v == "":
            v = None
        setattr(coupon, k, v)
        changes[k] = str(v) if isinstance(v, datetime) else v
    db.commit()
    log_admin_action(db, admin, "update_coupon", "coupon", str(coupon.id), changes, request)
    return {"id": str(coupon.id), "status": "updated"}


@router.post("/coupons/{coupon_id}/duplicate", status_code=status.HTTP_201_CREATED)
def admin_duplicate_coupon(
    coupon_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    src = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not src:
        raise HTTPException(status_code=404, detail={"error": {"code": "COUPON_NOT_FOUND", "message": "Coupon not found."}})
    suffix = uuid.uuid4().hex[:4].upper()
    copy = Coupon(
        name=f"{src.name} (Copy)",
        code=f"{src.code[:55]}_{suffix}",
        internal_description=src.internal_description,
        public_description=src.public_description,
        discount_type=src.discount_type,
        discount_value=src.discount_value,
        currency=src.currency,
        applicable_plans=list(src.applicable_plans or []),
        applicable_intervals=list(src.applicable_intervals or []),
        min_purchase_minor=src.min_purchase_minor,
        max_discount_minor=src.max_discount_minor,
        total_redemption_limit=src.total_redemption_limit,
        per_user_redemption_limit=src.per_user_redemption_limit,
        eligible_segment=src.eligible_segment,
        duration=src.duration,
        is_stackable=src.is_stackable,
        is_active=False,  # starts inactive for review
        starts_at=src.starts_at,
        expires_at=src.expires_at,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    log_admin_action(db, admin, "duplicate_coupon", "coupon", str(copy.id), {"source_id": str(src.id)}, request)
    return {"id": str(copy.id), "code": copy.code}


@router.delete("/coupons/{coupon_id}")
def admin_delete_unused_coupon(
    coupon_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Only allows deleting unused coupons; coupons with redemptions must be disabled/preserved."""
    coupon = db.query(Coupon).filter(Coupon.id == coupon_id).first()
    if not coupon:
        raise HTTPException(status_code=404, detail={"error": {"code": "COUPON_NOT_FOUND", "message": "Coupon not found."}})
    has_redemptions = (
        coupon.redemption_count > 0
        or db.query(CouponRedemption).filter(CouponRedemption.coupon_id == coupon_id).count() > 0
        or db.query(Payment).filter(Payment.coupon_id == coupon_id).count() > 0
    )
    if has_redemptions:
        raise HTTPException(
            status_code=409,
            detail={
                "error": {
                    "code": "COUPON_HAS_REDEMPTIONS",
                    "message": "This coupon has historical payments or redemptions and cannot be deleted. Disable it instead.",
                }
            },
        )
    db.delete(coupon)
    db.commit()
    log_admin_action(db, admin, "delete_coupon", "coupon", str(coupon_id), {"code": coupon.code}, request)
    return {"id": str(coupon_id), "status": "deleted"}


# -------------------- Campaigns & Analytics --------------------

@router.get("/campaigns")
def admin_list_campaigns(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(MarketingCampaign).order_by(MarketingCampaign.priority.desc(), MarketingCampaign.created_at.desc()).all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "campaign_type": c.campaign_type,
            "headline": c.headline,
            "description": c.description,
            "discount_label": c.discount_label,
            "cta_text": c.cta_text,
            "cta_url": c.cta_url,
            "coupon_id": str(c.coupon_id) if c.coupon_id else None,
            "auto_apply_discount": c.auto_apply_discount,
            "trigger_type": c.trigger_type,
            "trigger_delay_seconds": c.trigger_delay_seconds,
            "dismissal_cooldown_hours": c.dismissal_cooldown_hours,
            "max_impressions_per_session": c.max_impressions_per_session,
            "priority": c.priority,
            "is_public": c.is_public,
            "is_active": c.is_active,
            "expires_at": c.expires_at.isoformat() if c.expires_at else None,
        }
        for c in rows
    ]


@router.post("/campaigns", status_code=status.HTTP_201_CREATED)
def admin_create_campaign(
    req: AdminCampaignRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    campaign = MarketingCampaign(**req.model_dump())
    db.add(campaign)
    db.commit()
    db.refresh(campaign)
    log_admin_action(db, admin, "create_campaign", "campaign", str(campaign.id), {"name": campaign.name}, request)
    return {"id": str(campaign.id), "name": campaign.name}


@router.patch("/campaigns/{campaign_id}")
def admin_update_campaign(
    campaign_id: uuid.UUID,
    payload: Dict[str, Any],
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    campaign = db.query(MarketingCampaign).filter(MarketingCampaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail={"error": {"code": "CAMPAIGN_NOT_FOUND", "message": "Campaign not found."}})
    allowed = {
        "name",
        "campaign_type",
        "headline",
        "description",
        "cta_text",
        "cta_url",
        "terms_text",
        "coupon_id",
        "applicable_plans",
        "page_targeting",
        "user_targeting",
        "is_active",
        "is_public",
        "trigger_type",
        "trigger_delay_seconds",
        "trigger_page_count",
        "max_impressions_per_session",
        "max_impressions_per_day",
        "dismissal_cooldown_hours",
        "priority",
        "discount_label",
        "auto_apply_discount",
        "starts_at",
        "expires_at",
    }
    changes = {}
    for k, v in payload.items():
        if k not in allowed:
            continue
        if k == "coupon_id" and v:
            v = uuid.UUID(str(v))
        if k in ("starts_at", "expires_at") and isinstance(v, str) and v:
            v = datetime.fromisoformat(v.replace("Z", "+00:00"))
        elif k in ("starts_at", "expires_at") and v == "":
            v = None
        setattr(campaign, k, v)
        changes[k] = str(v) if isinstance(v, (uuid.UUID, datetime)) else v
    db.commit()
    log_admin_action(db, admin, "update_campaign", "campaign", str(campaign.id), changes, request)
    return {"id": str(campaign.id), "status": "updated"}


@router.post("/campaigns/{campaign_id}/duplicate", status_code=status.HTTP_201_CREATED)
def admin_duplicate_campaign(
    campaign_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    src = db.query(MarketingCampaign).filter(MarketingCampaign.id == campaign_id).first()
    if not src:
        raise HTTPException(status_code=404, detail={"error": {"code": "CAMPAIGN_NOT_FOUND", "message": "Campaign not found."}})
    copy = MarketingCampaign(
        name=f"{src.name} (Copy)",
        campaign_type=src.campaign_type,
        headline=src.headline,
        description=src.description,
        discount_label=src.discount_label,
        discount_type=src.discount_type,
        discount_value=src.discount_value,
        cta_text=src.cta_text,
        cta_url=src.cta_url,
        terms_text=src.terms_text,
        coupon_id=src.coupon_id,
        applicable_plans=list(src.applicable_plans or []),
        auto_apply_discount=src.auto_apply_discount,
        trigger_type=src.trigger_type,
        trigger_delay_seconds=src.trigger_delay_seconds,
        trigger_page_count=src.trigger_page_count,
        page_targeting=list(src.page_targeting or []),
        user_targeting=src.user_targeting,
        device_targeting=src.device_targeting,
        max_impressions_per_session=src.max_impressions_per_session,
        max_impressions_per_day=src.max_impressions_per_day,
        max_impressions_per_user=src.max_impressions_per_user,
        dismissal_cooldown_hours=src.dismissal_cooldown_hours,
        priority=src.priority,
        starts_at=src.starts_at,
        expires_at=src.expires_at,
        is_public=True,
        is_active=False,  # starts paused for review
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    log_admin_action(db, admin, "duplicate_campaign", "campaign", str(copy.id), {"source_id": str(src.id)}, request)
    return {"id": str(copy.id), "name": copy.name}


@router.delete("/campaigns/{campaign_id}")
def admin_archive_campaign(
    campaign_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Safely archives a campaign without deleting historical analytics events."""
    campaign = db.query(MarketingCampaign).filter(MarketingCampaign.id == campaign_id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail={"error": {"code": "CAMPAIGN_NOT_FOUND", "message": "Campaign not found."}})
    campaign.is_active = False
    campaign.is_public = False
    db.commit()
    log_admin_action(db, admin, "archive_campaign", "campaign", str(campaign.id), {"archived": True}, request)
    return {"id": str(campaign.id), "status": "archived"}


@router.get("/marketing/analytics")
def admin_marketing_analytics(
    days: Optional[int] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return get_campaign_analytics(db, days=days)


# -------------------- Billing Settings & Comp Grants --------------------

@router.get("/billing-settings")
def admin_get_billing_settings(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    cfg = get_or_init_billing_settings(db)
    return {
        "default_currency": cfg.default_currency,
        "tax_rate_bps": cfg.tax_rate_bps,
        "tax_label": cfg.tax_label,
        "free_default_hourly_limit": cfg.free_default_hourly_limit,
        "global_worker_concurrency": cfg.global_worker_concurrency,
        "invoice_prefix": cfg.invoice_prefix,
        "support_email": cfg.support_email,
    }


@router.patch("/billing-settings")
def admin_update_billing_settings(
    req: AdminBillingSettingsUpdate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_init_billing_settings(db)
    updates = req.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(cfg, k, v)
    db.commit()
    log_admin_action(db, admin, "update_billing_settings", "billing_settings", str(cfg.id), updates, request)
    return {"status": "updated"}


@router.post("/subscriptions/grant")
def admin_grant_subscription(
    req: GrantSubscriptionRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    plan = db.query(Plan).filter(Plan.code == req.plan_code).first()
    if not plan:
        raise HTTPException(status_code=404, detail={"error": {"code": "PLAN_NOT_FOUND", "message": "Plan not found."}})
    now = datetime.now(timezone.utc)
    sub = Subscription(
        user_id=req.user_id,
        plan_id=plan.id,
        provider="complimentary",
        provider_subscription_id=f"comp_{uuid.uuid4().hex[:16]}",
        status="active",
        current_period_start=now,
        current_period_end=now + timedelta(days=req.duration_days),
        cancel_at_period_end=True,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    log_admin_action(db, admin, "grant_subscription", "subscription", str(sub.id), {"user_id": str(req.user_id), "plan": req.plan_code, "days": req.duration_days}, request)
    target_user = db.query(User).filter(User.id == req.user_id).first()
    if target_user:
        try:
            from app.services.email_hub import queue_pro_activated_email
            queue_pro_activated_email(
                db=db,
                user=target_user,
                plan_name=f"{plan.name} (Complimentary)",
                interval=f"{req.duration_days} days",
                original_amount_label=f"{plan.currency} {plan.amount_minor / 100:.2f}",
                discount_label="100% Complimentary",
                final_amount_label=f"{plan.currency} 0.00",
                period_end_label=sub.current_period_end.strftime("%Y-%m-%d") if sub.current_period_end else "",
                idempotency_key=f"pro-activated:{sub.id}",
            )
        except Exception:
            pass
    return {"id": str(sub.id), "status": sub.status, "current_period_end": sub.current_period_end.isoformat()}

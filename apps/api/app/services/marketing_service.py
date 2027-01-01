import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from app.models.monetization import CampaignEvent, Coupon, MarketingCampaign
from app.services.entitlements import get_user_entitlements


def _ensure_tz(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def get_active_campaigns_for_visitor(
    db: Session,
    user_id: Optional[uuid.UUID] = None,
    page_path: Optional[str] = None,
) -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    is_pro = False
    if user_id:
        ent = get_user_entitlements(db, user_id)
        is_pro = str(ent.get("tier", "free")).lower() == "pro"

    campaigns = (
        db.query(MarketingCampaign)
        .filter(MarketingCampaign.is_active.is_(True), MarketingCampaign.is_public.is_(True))
        .order_by(MarketingCampaign.priority.desc(), MarketingCampaign.created_at.desc())
        .all()
    )

    result: List[Dict[str, Any]] = []
    for c in campaigns:
        starts_at = _ensure_tz(c.starts_at)
        expires_at = _ensure_tz(c.expires_at)
        if starts_at and now < starts_at:
            continue
        if expires_at and now >= expires_at:
            continue
        if is_pro and c.user_targeting in ("free_and_guests", "free_only", "guests_only"):
            continue
        if user_id and c.user_targeting == "guests_only":
            continue
        if not user_id and c.user_targeting == "registered_only":
            continue
        if page_path and c.page_targeting:
            matched = any(
                page_path == p or page_path.startswith(p.rstrip("*") or "/")
                for p in c.page_targeting
            )
            if not matched:
                continue

        coupon_code = None
        if c.coupon_id:
            cp = db.query(Coupon).filter(Coupon.id == c.coupon_id, Coupon.is_active.is_(True)).first()
            if cp:
                coupon_code = cp.code

        result.append(
            {
                "id": str(c.id),
                "name": c.name,
                "campaign_type": c.campaign_type,
                "headline": c.headline,
                "description": c.description,
                "discount_label": c.discount_label,
                "discount_type": c.discount_type,
                "discount_value": int(c.discount_value) if c.discount_value is not None else None,
                "cta_text": c.cta_text,
                "cta_url": c.cta_url,
                "terms_text": c.terms_text,
                "coupon_code": coupon_code,
                "applicable_plans": c.applicable_plans or [],
                "auto_apply_discount": c.auto_apply_discount,
                "trigger_type": c.trigger_type,
                "trigger_delay_seconds": c.trigger_delay_seconds,
                "trigger_page_count": c.trigger_page_count,
                "max_impressions_per_session": c.max_impressions_per_session,
                "max_impressions_per_day": c.max_impressions_per_day,
                "dismissal_cooldown_hours": c.dismissal_cooldown_hours,
                "priority": c.priority,
                "expires_at": expires_at.isoformat() if expires_at else None,
            }
        )
    return result


def record_campaign_event(
    db: Session,
    campaign_id: uuid.UUID,
    event_type: str,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
    revenue_minor: int = 0,
    discount_minor: int = 0,
    metadata_json: Optional[Dict[str, Any]] = None,
) -> CampaignEvent:
    allowed_events = {"impression", "dismiss", "cta_click", "claim", "checkout_start", "purchase"}
    if event_type not in allowed_events:
        raise ValueError("Invalid campaign event type.")
    ev = CampaignEvent(
        campaign_id=campaign_id,
        user_id=user_id,
        guest_session_id=None if user_id else guest_session_id,
        event_type=event_type,
        revenue_minor=max(0, int(revenue_minor)),
        discount_minor=max(0, int(discount_minor)),
        metadata_json=metadata_json,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


def get_campaign_analytics(
    db: Session,
    campaign_id: Optional[uuid.UUID] = None,
    days: Optional[int] = None,
) -> List[Dict[str, Any]]:
    from datetime import timedelta
    q = db.query(MarketingCampaign)
    if campaign_id:
        q = q.filter(MarketingCampaign.id == campaign_id)
    campaigns = q.order_by(MarketingCampaign.created_at.desc()).all()

    cutoff = None
    if days and days > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

    output: List[Dict[str, Any]] = []
    for c in campaigns:
        ev_q = db.query(CampaignEvent).filter(CampaignEvent.campaign_id == c.id)
        if cutoff is not None:
            ev_q = ev_q.filter(CampaignEvent.created_at >= cutoff)
        events = ev_q.all()
        impressions = sum(1 for e in events if e.event_type == "impression")
        dismissals = sum(1 for e in events if e.event_type == "dismiss")
        clicks = sum(1 for e in events if e.event_type == "cta_click")
        claims = sum(1 for e in events if e.event_type == "claim")
        checkouts = sum(1 for e in events if e.event_type == "checkout_start")
        purchases = sum(1 for e in events if e.event_type == "purchase")
        revenue_minor = sum(int(e.revenue_minor or 0) for e in events if e.event_type == "purchase")
        discount_minor = sum(int(e.discount_minor or 0) for e in events if e.event_type == "purchase")
        conv_rate = round((purchases / impressions) * 100, 2) if impressions > 0 else 0.0

        output.append(
            {
                "campaign_id": str(c.id),
                "name": c.name,
                "is_active": c.is_active,
                "impressions": impressions,
                "dismissals": dismissals,
                "cta_clicks": clicks,
                "claims": claims,
                "checkout_starts": checkouts,
                "purchases": purchases,
                "conversion_rate": conv_rate,
                "revenue_minor": revenue_minor,
                "discount_minor": discount_minor,
            }
        )
    return output

from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.plan import Plan
from app.schemas.billing import PlanResponse
from app.services.entitlements import FREE_TIER_ENTITLEMENTS, PRO_TIER_ENTITLEMENTS

router = APIRouter()

FREE_DEFAULT_FEATURES = [
    "All browser-based PDF tools with zero upload",
    "4 successful operations per tool per rolling hour",
    "Up to 40 MB per file for server tools",
    "Standard processing priority",
    "Standard OCR PDF processing",
    "60-minute automatic file retention",
    "Guest access supported (no signup required)",
]

PRO_DEFAULT_FEATURES = [
    "No free-tier hourly usage restriction",
    "Up to 200 MB per file for server tools",
    "Priority processing queue",
    "Advanced OCR processing",
    "Batch processing (up to 10 files)",
    "Premium PDF editing features",
    "24-hour automatic file retention",
    "Fair-use concurrency protection",
]


def ensure_default_plans(db: Session):
    """Seeds default Free and PDFNext Pro plans if missing, preserving existing edits."""
    free = db.query(Plan).filter(Plan.code == "free").first()
    if not free:
        db.add(
            Plan(
                code="free",
                name="Free Plan",
                description="Essential PDF tools for everyday personal use.",
                amount_minor=0,
                monthly_price_minor=0,
                quarterly_price_minor=0,
                annual_price_minor=0,
                currency="INR",
                billing_interval="month",
                provider_plan_id=None,
                entitlements=FREE_TIER_ENTITLEMENTS,
                features=FREE_DEFAULT_FEATURES,
                sort_order=1,
                is_recommended=False,
                is_public=True,
                is_archived=False,
                is_active=True,
            )
        )
    elif not free.features:
        free.features = FREE_DEFAULT_FEATURES
        free.description = free.description or "Essential PDF tools for everyday personal use."
        free.monthly_price_minor = 0

    pro = db.query(Plan).filter(Plan.code == "pro_monthly").first()
    if not pro:
        db.add(
            Plan(
                code="pro_monthly",
                name="PDFNext Pro",
                description="Higher limits, priority queues, batch tools, and Advanced OCR.",
                amount_minor=49900,
                monthly_price_minor=49900,
                quarterly_price_minor=134900,
                annual_price_minor=478800,
                currency="INR",
                billing_interval="month",
                provider_plan_id="plan_pro_monthly",
                entitlements=PRO_TIER_ENTITLEMENTS,
                features=PRO_DEFAULT_FEATURES,
                sort_order=2,
                is_recommended=True,
                is_public=True,
                is_archived=False,
                is_active=True,
            )
        )
    elif not pro.features:
        pro.features = PRO_DEFAULT_FEATURES
        pro.description = pro.description or "Higher limits, priority queues, batch tools, and Advanced OCR."
        pro.monthly_price_minor = pro.monthly_price_minor or pro.amount_minor
        pro.quarterly_price_minor = pro.quarterly_price_minor or 134900
        pro.annual_price_minor = pro.annual_price_minor or 478800
        pro.is_recommended = True
        pro.sort_order = pro.sort_order or 2

    db.commit()


@router.get("", response_model=List[PlanResponse])
def get_plans(db: Session = Depends(get_db)):
    """Returns publicly visible, active, non-archived subscription plans sorted by sort_order."""
    ensure_default_plans(db)
    return (
        db.query(Plan)
        .filter(
            Plan.is_active.is_(True),
            Plan.is_public.is_(True),
            Plan.is_archived.is_(False),
        )
        .order_by(Plan.sort_order.asc(), Plan.amount_minor.asc())
        .all()
    )

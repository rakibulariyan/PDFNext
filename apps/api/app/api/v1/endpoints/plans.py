from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.plan import Plan
from app.schemas.billing import PlanResponse
from app.services.entitlements import FREE_TIER_ENTITLEMENTS, PRO_TIER_ENTITLEMENTS

router = APIRouter()

def ensure_default_plans(db: Session):
    """Seeds default Free and Pro Monthly plans if missing."""
    count = db.query(Plan).count()
    if count == 0:
        free_plan = Plan(
            code="free",
            name="Free Tier",
            amount_minor=0,
            currency="INR",
            billing_interval="month",
            provider_plan_id=None,
            entitlements=FREE_TIER_ENTITLEMENTS,
            is_active=True,
        )
        pro_plan = Plan(
            code="pro_monthly",
            name="Pro Monthly",
            amount_minor=49900, # ₹499.00
            currency="INR",
            billing_interval="month",
            provider_plan_id="plan_pro_monthly",
            entitlements=PRO_TIER_ENTITLEMENTS,
            is_active=True,
        )
        db.add(free_plan)
        db.add(pro_plan)
        db.commit()

@router.get("", response_model=List[PlanResponse])
def get_plans(db: Session = Depends(get_db)):
    """
    Returns available active subscription plans.
    """
    ensure_default_plans(db)
    return db.query(Plan).filter(Plan.is_active.is_(True)).all()

from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.auth_security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.payment import Payment
from app.schemas.billing import (
    CreateSubscriptionRequest,
    CreateSubscriptionResponse,
    SubscriptionResponse,
    PaymentResponse,
    PlanResponse,
)
from app.services.razorpay import (
    create_razorpay_subscription,
    cancel_razorpay_subscription,
)
from app.api.v1.endpoints.plans import ensure_default_plans

router = APIRouter()

@router.post("/subscriptions", response_model=CreateSubscriptionResponse, status_code=status.HTTP_201_CREATED)
def create_subscription(
    req: CreateSubscriptionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Creates a new subscription for the authenticated user and initializes Razorpay provider transaction.
    Never relies on client-provided prices or entitlements.
    """
    ensure_default_plans(db)

    plan = db.query(Plan).filter(Plan.code == req.plan_code, Plan.is_active.is_(True)).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "PLAN_NOT_FOUND", "message": "The requested plan does not exist."}},
        )

    if plan.amount_minor == 0 or plan.code == "free":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "CANNOT_PURCHASE_FREE_PLAN", "message": "The free plan does not require payment."}},
        )

    # Check if user already has an active or pending subscription
    existing_sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated", "created"]),
        )
        .first()
    )
    if existing_sub:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"error": {"code": "ACTIVE_SUBSCRIPTION_EXISTS", "message": "You already have an active subscription."}},
        )

    # Call Razorpay Subscriptions API (with sandbox simulation support)
    provider_plan_id = plan.provider_plan_id or f"plan_{plan.code}"
    rzp_res = create_razorpay_subscription(plan_id=provider_plan_id)

    sub = Subscription(
        user_id=current_user.id,
        plan_id=plan.id,
        provider="razorpay",
        provider_subscription_id=rzp_res["id"],
        status="created",
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)

    return CreateSubscriptionResponse(
        subscription_id=sub.id,
        provider_subscription_id=sub.provider_subscription_id,
        key_id=settings.RAZORPAY_KEY_ID,
        plan=PlanResponse.model_validate(plan),
    )

@router.get("/subscriptions/current", response_model=Optional[SubscriptionResponse])
def get_current_subscription(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns the user's current subscription, or null if on free tier.
    """
    sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated", "created"]),
        )
        .order_by(Subscription.created_at.desc())
        .first()
    )
    return sub

@router.post("/subscriptions/cancel", response_model=SubscriptionResponse)
def cancel_subscription(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Cancels the user's active subscription at period end.
    """
    sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == current_user.id,
            Subscription.status.in_(["active", "authenticated", "created"]),
        )
        .first()
    )
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "NO_ACTIVE_SUBSCRIPTION", "message": "No active subscription found to cancel."}},
        )

    # Cancel with Razorpay
    cancel_razorpay_subscription(sub.provider_subscription_id, cancel_at_cycle_end=True)

    sub.cancel_at_period_end = True
    sub.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(sub)

    return sub

@router.get("/payments", response_model=List[PaymentResponse])
def get_payments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns payment history for the authenticated user.
    """
    return (
        db.query(Payment)
        .filter(Payment.user_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .all()
    )

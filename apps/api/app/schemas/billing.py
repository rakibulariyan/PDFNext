import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict


class PlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    description: Optional[str] = None
    amount_minor: int
    monthly_price_minor: Optional[int] = None
    quarterly_price_minor: Optional[int] = None
    annual_price_minor: Optional[int] = None
    currency: str
    billing_interval: str
    entitlements: Dict[str, Any]
    features: Optional[List[str]] = None
    trial_days: int = 0
    sort_order: int = 0
    is_recommended: bool = False
    is_public: bool = True
    is_active: bool


class CreateSubscriptionRequest(BaseModel):
    plan_code: str
    billing_interval: Optional[str] = "month"
    coupon_code: Optional[str] = None


class CreateSubscriptionResponse(BaseModel):
    subscription_id: uuid.UUID
    provider_subscription_id: str
    key_id: str
    plan: PlanResponse
    original_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    final_minor: Optional[int] = None
    coupon_applied: Optional[str] = None


class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    provider: str
    provider_subscription_id: str
    status: str
    source_type: Optional[str] = "razorpay_order"
    auto_renew: Optional[bool] = False
    billing_interval: Optional[str] = "month"
    original_amount_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    paid_amount_minor: Optional[int] = None
    coupon_code: Optional[str] = None
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    cancel_at_period_end: bool
    plan: PlanResponse


class PaymentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    amount_minor: int
    original_amount_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    tax_minor: Optional[int] = 0
    currency: str
    status: str
    verification_status: Optional[str] = None
    provider: str = "razorpay"
    provider_order_id: Optional[str] = None
    provider_payment_id: Optional[str] = None
    coupon_code: Optional[str] = None
    billing_interval: Optional[str] = None
    source_type: Optional[str] = None
    payment_method: Optional[str] = None
    refund_amount_minor: Optional[int] = 0
    refund_status: Optional[str] = "none"
    invoice_number: Optional[str] = None
    captured_at: Optional[datetime] = None
    created_at: datetime


class CreateOrderRequest(BaseModel):
    amount: Optional[int] = None
    currency: str = "INR"
    receipt: Optional[str] = None
    plan_code: Optional[str] = None
    billing_interval: Optional[str] = "month"
    coupon_code: Optional[str] = None


class CreateOrderResponse(BaseModel):
    order_id: str
    amount: int
    original_amount_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    coupon_applied: Optional[str] = None
    currency: str
    key_id: str
    receipt: Optional[str] = None
    is_complimentary: bool = False


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    razorpay_signature: Optional[str] = None


class VerifyPaymentResponse(BaseModel):
    status: str
    verified: bool
    order_id: str
    payment_id: str
    message: str

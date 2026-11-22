import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict

class PlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    amount_minor: int
    currency: str
    billing_interval: str
    entitlements: Dict[str, Any]

class CreateSubscriptionRequest(BaseModel):
    plan_code: str

class CreateSubscriptionResponse(BaseModel):
    subscription_id: uuid.UUID
    provider_subscription_id: str
    key_id: str
    plan: PlanResponse

class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan: PlanResponse
    status: str
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    cancel_at_period_end: bool = False

class PaymentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    amount_minor: int
    currency: str
    status: str
    invoice_number: Optional[str] = None
    created_at: datetime

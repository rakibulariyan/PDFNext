import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict, EmailStr, Field

class AdminDashboardStats(BaseModel):
    total_users: int
    active_subscriptions: int
    total_jobs: int
    completed_jobs: int
    failed_jobs: int
    total_revenue_minor: int
    currency: str

class UpdateUserRequest(BaseModel):
    role: Optional[str] = None
    status: Optional[str] = None

class UpdateToolRequest(BaseModel):
    enabled: Optional[bool] = None
    max_file_mb: Optional[int] = None
    timeout_seconds: Optional[int] = None

class ToolResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name: str
    category: str
    processing_mode: str
    enabled: bool
    max_file_mb: int
    max_files: int
    timeout_seconds: int

class TotpSetupResponse(BaseModel):
    secret: str
    provisioning_uri: str

class TotpVerifyRequest(BaseModel):
    code: str


class AdminMfaChallengeRequest(BaseModel):
    mfa_token: str = Field(..., min_length=16, max_length=512)
    code: str = Field(..., min_length=6, max_length=12)


class AdminForgotPasswordRequest(BaseModel):
    email: EmailStr


class AdminResetTokenValidateRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)


class AdminResetTokenValidateResponse(BaseModel):
    valid: bool
    message: str


class AdminResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)

class AdminAuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    admin_user_id: uuid.UUID
    action: str
    target_entity: str
    target_id: str
    changes: Optional[Dict[str, Any]] = None
    created_at: datetime


class DailyMetricPoint(BaseModel):
    date: str
    total_jobs: int = 0
    completed_jobs: int = 0
    failed_jobs: int = 0
    revenue_minor: int = 0


class ToolUsagePoint(BaseModel):
    tool_slug: str
    tool_name: str
    count: int


class AdminAnalyticsResponse(BaseModel):
    daily_metrics: List[DailyMetricPoint]
    top_tools: List[ToolUsagePoint]
    status_breakdown: Dict[str, int]


class AdminSubscriptionItem(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_email: str
    user_name: Optional[str] = None
    plan_code: str
    plan_name: str
    amount_minor: int
    original_amount_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    paid_amount_minor: Optional[int] = None
    coupon_code: Optional[str] = None
    billing_interval: Optional[str] = "month"
    source_type: Optional[str] = "razorpay_order"
    auto_renew: Optional[bool] = False
    currency: str
    provider: str
    provider_subscription_id: str
    status: str
    cancel_at_period_end: bool
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    created_at: datetime


class AdminPaymentItem(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_email: str
    user_name: Optional[str] = None
    subscription_id: Optional[uuid.UUID] = None
    plan_code: Optional[str] = None
    plan_name: Optional[str] = None
    provider: str
    provider_order_id: Optional[str] = None
    provider_payment_id: Optional[str] = None
    original_amount_minor: Optional[int] = None
    discount_minor: Optional[int] = 0
    tax_minor: Optional[int] = 0
    amount_minor: int
    currency: str
    coupon_code: Optional[str] = None
    billing_interval: Optional[str] = None
    source_type: Optional[str] = None
    payment_method: Optional[str] = None
    status: str
    verification_status: Optional[str] = None
    refund_amount_minor: Optional[int] = 0
    refund_status: Optional[str] = "none"
    gateway_fee_minor: Optional[int] = None
    gateway_tax_minor: Optional[int] = None
    error_description: Optional[str] = None
    invoice_number: Optional[str] = None
    captured_at: Optional[datetime] = None
    created_at: datetime


class AdminRefundRequest(BaseModel):
    amount_minor: Optional[int] = None
    reason: Optional[str] = None


class AdminSubscriptionActionRequest(BaseModel):
    action: str  # extend | cancel | revoke
    days: Optional[int] = 30
    reason: Optional[str] = None


class AdminSystemHealthResponse(BaseModel):
    api_status: str
    database_status: str
    redis_status: str
    storage_status: str
    storage_free_mb: Optional[int] = None
    storage_total_mb: Optional[int] = None
    environment: str
    version: str
    checked_at: datetime


class AdminAuthStatsResponse(BaseModel):
    total_users: int
    email_registrations: int
    google_registrations: int
    verified_users: int
    unverified_users: int
    active_users: int
    suspended_users: int
    failed_logins_24h: int
    failed_logins_total: int


class AdminUserDetailItem(BaseModel):
    id: uuid.UUID
    email: str
    name: Optional[str] = None
    avatar_url: Optional[str] = None
    auth_provider: str
    email_verified: bool
    role: str
    status: str
    totp_enabled: bool = False
    subscription_status: str = "free"
    jobs_count: int = 0
    last_login_at: Optional[datetime] = None
    created_at: datetime

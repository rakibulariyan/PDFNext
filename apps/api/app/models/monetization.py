import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class UsageEvent(Base):
    """Atomic per-tool quota reservation and usage tracking record."""

    __tablename__ = "usage_events"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    guest_session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    tool_slug: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="reserved", index=True
    )  # reserved | completed | released | limit_exceeded
    idempotency_key: Mapped[str | None] = mapped_column(String(128), unique=True, index=True, nullable=True)
    reserved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    finalized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    window_expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True
    )

    __table_args__ = (
        CheckConstraint(
            "(user_id IS NOT NULL) OR (guest_session_id IS NOT NULL)",
            name="chk_usage_event_owner",
        ),
        Index("idx_usage_tool_status_window", "tool_slug", "status", "window_expires_at"),
    )


class Coupon(Base):
    """Server-authoritative discount and promotional coupon."""

    __tablename__ = "coupons"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    internal_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    public_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    discount_type: Mapped[str] = mapped_column(
        String(30), nullable=False, default="percentage"
    )  # percentage | fixed | free_access | trial_extension
    discount_value: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    applicable_plans: Mapped[List[str] | None] = mapped_column(JSON, default=list, nullable=True)
    applicable_intervals: Mapped[List[str] | None] = mapped_column(JSON, default=list, nullable=True)
    min_purchase_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    max_discount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    total_redemption_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    per_user_redemption_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    redemption_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    eligible_segment: Mapped[str] = mapped_column(String(30), nullable=False, default="all")
    duration: Mapped[str] = mapped_column(String(30), nullable=False, default="first_payment")
    is_stackable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class CouponClaim(Base):
    """Associates a claimed promotional coupon with a guest session or registered user."""

    __tablename__ = "coupon_claims"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    coupon_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="CASCADE"), nullable=False, index=True
    )
    campaign_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("marketing_campaigns.id", ondelete="SET NULL"), nullable=True
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    guest_session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_sessions.id", ondelete="CASCADE"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="claimed")
    claimed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class CouponRedemption(Base):
    """Verified coupon redemption finalized only after payment or valid zero-cost activation."""

    __tablename__ = "coupon_redemptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    coupon_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subscriptions.id", ondelete="SET NULL"), nullable=True
    )
    payment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("payments.id", ondelete="SET NULL"), nullable=True
    )
    original_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    discount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    final_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    redeemed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class MarketingCampaign(Base):
    """Centralized promotional popup and automatic discount campaign."""

    __tablename__ = "marketing_campaigns"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    campaign_type: Mapped[str] = mapped_column(String(40), nullable=False, default="discount_popup")
    headline: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    discount_label: Mapped[str | None] = mapped_column(String(80), nullable=True)
    discount_type: Mapped[str | None] = mapped_column(String(30), nullable=True)
    discount_value: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    cta_text: Mapped[str] = mapped_column(String(60), nullable=False, default="Claim Offer")
    cta_url: Mapped[str] = mapped_column(String(255), nullable=False, default="/pricing")
    terms_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    coupon_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="SET NULL"), nullable=True
    )
    applicable_plans: Mapped[List[str] | None] = mapped_column(JSON, default=list, nullable=True)
    auto_apply_discount: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    trigger_type: Mapped[str] = mapped_column(String(30), nullable=False, default="time_on_site")
    trigger_delay_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=120)
    trigger_page_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    page_targeting: Mapped[List[str] | None] = mapped_column(JSON, default=list, nullable=True)
    user_targeting: Mapped[str] = mapped_column(String(30), nullable=False, default="free_and_guests")
    device_targeting: Mapped[str] = mapped_column(String(20), nullable=False, default="all")
    max_impressions_per_session: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_impressions_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_impressions_per_user: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    dismissal_cooldown_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=24)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )


class CampaignEvent(Base):
    """Real tracked campaign impressions, dismissals, clicks, claims, and conversions."""

    __tablename__ = "campaign_events"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    campaign_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("marketing_campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    guest_session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_sessions.id", ondelete="SET NULL"), nullable=True
    )
    event_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    revenue_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    discount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    metadata_json: Mapped[Dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True
    )


class BillingSetting(Base):
    """Singleton billing & quota configuration editable from Admin Panel."""

    __tablename__ = "billing_settings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    default_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    tax_rate_bps: Mapped[int] = mapped_column(Integer, nullable=False, default=1800)  # 18% GST
    tax_label: Mapped[str] = mapped_column(String(40), nullable=False, default="GST")
    free_default_hourly_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    global_worker_concurrency: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    invoice_prefix: Mapped[str] = mapped_column(String(20), nullable=False, default="PDFN-")
    support_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

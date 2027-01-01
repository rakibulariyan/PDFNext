import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Boolean, BigInteger, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    plan_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("plans.id"), nullable=False, index=True
    )
    provider: Mapped[str] = mapped_column(String(30), default="razorpay", nullable=False)
    provider_subscription_id: Mapped[str] = mapped_column(
        String(120), unique=True, index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(30), default="created", nullable=False
    )  # created, authenticated, active, pending, halted, cancelled, completed, expired, complimentary, payment_failed, refunded, revoked
    source_type: Mapped[str | None] = mapped_column(
        String(30), nullable=True, default="razorpay_order"
    )  # razorpay_order, razorpay_subscription, complimentary, coupon
    auto_renew: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=False)
    billing_interval: Mapped[str | None] = mapped_column(String(20), nullable=True, default="month")
    original_amount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    discount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True, default=0)
    paid_amount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    coupon_code: Mapped[str | None] = mapped_column(String(64), nullable=True)

    current_period_start: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancel_at_period_end: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Relationships
    user = relationship("User", back_populates="subscriptions")
    plan = relationship("Plan", back_populates="subscriptions")
    payments = relationship("Payment", back_populates="subscription")

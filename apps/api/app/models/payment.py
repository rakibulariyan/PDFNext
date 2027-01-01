import uuid
from datetime import datetime, timezone
from sqlalchemy import String, BigInteger, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True
    )
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("subscriptions.id"), nullable=True, index=True
    )
    provider: Mapped[str] = mapped_column(String(30), default="razorpay", nullable=False)
    provider_payment_id: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)
    provider_order_id: Mapped[str | None] = mapped_column(String(120), index=True, nullable=True)

    # Authoritative monetary amounts (integer minor currency units, e.g. paise)
    original_amount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    discount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True, default=0)
    tax_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True, default=0)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)

    # Coupon & source metadata
    coupon_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="SET NULL"), nullable=True, index=True
    )
    coupon_code: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    billing_interval: Mapped[str | None] = mapped_column(String(20), nullable=True)
    source_type: Mapped[str | None] = mapped_column(String(30), nullable=True, default="order")

    # Payment state & verification
    payment_method: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), nullable=False
    )  # created, pending, authorized, captured, failed, cancelled, expired, partially_refunded, refunded
    verification_status: Mapped[str | None] = mapped_column(
        String(30), nullable=True, default="unverified"
    )  # unverified, signature_verified, webhook_verified, api_reconciled, failed
    invoice_number: Mapped[str | None] = mapped_column(String(60), nullable=True)
    error_description: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Refund & settlement metadata
    refund_amount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True, default=0)
    refund_status: Mapped[str | None] = mapped_column(String(30), nullable=True, default="none")
    gateway_fee_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    gateway_tax_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    settlement_amount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    # Relationships
    user = relationship("User")
    subscription = relationship("Subscription", back_populates="payments")

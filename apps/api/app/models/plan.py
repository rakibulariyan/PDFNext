import uuid
from typing import Dict, Any, List
from sqlalchemy import String, Boolean, BigInteger, Integer, JSON, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base

class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    monthly_price_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    quarterly_price_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    annual_price_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    currency: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)
    billing_interval: Mapped[str] = mapped_column(String(20), default="month", nullable=False)
    provider_plan_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    entitlements: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    features: Mapped[List[str] | None] = mapped_column(JSON, default=list, nullable=True)
    trial_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_recommended: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_public: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Relationships
    subscriptions = relationship("Subscription", back_populates="plan")

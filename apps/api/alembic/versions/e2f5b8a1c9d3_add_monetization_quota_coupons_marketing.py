"""add monetization, quota, coupons, and marketing tables

Revision ID: e2f5b8a1c9d3
Revises: d9a4c7e1b2f0
Create Date: 2027-01-01 12:10:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "e2f5b8a1c9d3"
down_revision: Union[str, None] = "d9a4c7e1b2f0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Extend plans safely
    op.add_column("plans", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("plans", sa.Column("monthly_price_minor", sa.BigInteger(), nullable=True))
    op.add_column("plans", sa.Column("quarterly_price_minor", sa.BigInteger(), nullable=True))
    op.add_column("plans", sa.Column("annual_price_minor", sa.BigInteger(), nullable=True))
    op.add_column("plans", sa.Column("features", sa.JSON(), nullable=True))
    op.add_column("plans", sa.Column("trial_days", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("plans", sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("plans", sa.Column("is_recommended", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("plans", sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("plans", sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()))

    # Extend tools safely
    op.add_column("tools", sa.Column("free_hourly_limit", sa.Integer(), nullable=False, server_default="4"))
    op.add_column("tools", sa.Column("pro_hourly_limit", sa.Integer(), nullable=True))
    op.add_column("tools", sa.Column("batch_limit", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("tools", sa.Column("concurrent_job_limit", sa.Integer(), nullable=False, server_default="2"))
    op.add_column("tools", sa.Column("priority", sa.Integer(), nullable=False, server_default="0"))

    op.create_table(
        "usage_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("guest_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tool_slug", sa.String(length=100), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
        sa.Column("reserved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finalized_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("window_expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("(user_id IS NOT NULL) OR (guest_session_id IS NOT NULL)", name="chk_usage_event_owner"),
        sa.ForeignKeyConstraint(["guest_session_id"], ["guest_sessions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_usage_events_tool_slug", "usage_events", ["tool_slug"])
    op.create_index("ix_usage_events_window_expires_at", "usage_events", ["window_expires_at"])
    op.create_index("idx_usage_tool_status_window", "usage_events", ["tool_slug", "status", "window_expires_at"])

    op.create_table(
        "coupons",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("internal_description", sa.Text(), nullable=True),
        sa.Column("public_description", sa.Text(), nullable=True),
        sa.Column("discount_type", sa.String(length=30), nullable=False),
        sa.Column("discount_value", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("applicable_plans", sa.JSON(), nullable=True),
        sa.Column("applicable_intervals", sa.JSON(), nullable=True),
        sa.Column("min_purchase_minor", sa.BigInteger(), nullable=False),
        sa.Column("max_discount_minor", sa.BigInteger(), nullable=True),
        sa.Column("total_redemption_limit", sa.Integer(), nullable=True),
        sa.Column("per_user_redemption_limit", sa.Integer(), nullable=False),
        sa.Column("redemption_count", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("eligible_segment", sa.String(length=30), nullable=False),
        sa.Column("duration", sa.String(length=30), nullable=False),
        sa.Column("is_stackable", sa.Boolean(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("ix_coupons_code", "coupons", ["code"])

    op.create_table(
        "marketing_campaigns",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("campaign_type", sa.String(length=40), nullable=False),
        sa.Column("headline", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("discount_label", sa.String(length=80), nullable=True),
        sa.Column("discount_type", sa.String(length=30), nullable=True),
        sa.Column("discount_value", sa.BigInteger(), nullable=True),
        sa.Column("cta_text", sa.String(length=60), nullable=False),
        sa.Column("cta_url", sa.String(length=255), nullable=False),
        sa.Column("terms_text", sa.Text(), nullable=True),
        sa.Column("coupon_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("applicable_plans", sa.JSON(), nullable=True),
        sa.Column("auto_apply_discount", sa.Boolean(), nullable=False),
        sa.Column("trigger_type", sa.String(length=30), nullable=False),
        sa.Column("trigger_delay_seconds", sa.Integer(), nullable=False),
        sa.Column("trigger_page_count", sa.Integer(), nullable=False),
        sa.Column("page_targeting", sa.JSON(), nullable=True),
        sa.Column("user_targeting", sa.String(length=30), nullable=False),
        sa.Column("device_targeting", sa.String(length=20), nullable=False),
        sa.Column("max_impressions_per_session", sa.Integer(), nullable=False),
        sa.Column("max_impressions_per_day", sa.Integer(), nullable=False),
        sa.Column("max_impressions_per_user", sa.Integer(), nullable=False),
        sa.Column("dismissal_cooldown_hours", sa.Integer(), nullable=False),
        sa.Column("priority", sa.Integer(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_public", sa.Boolean(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["coupon_id"], ["coupons.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "coupon_claims",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("coupon_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("campaign_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("guest_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["campaign_id"], ["marketing_campaigns.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["coupon_id"], ["coupons.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["guest_session_id"], ["guest_sessions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "coupon_redemptions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("coupon_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("subscription_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("payment_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("original_minor", sa.BigInteger(), nullable=False),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False),
        sa.Column("final_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("redeemed_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["coupon_id"], ["coupons.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["payment_id"], ["payments.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["subscription_id"], ["subscriptions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "campaign_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("campaign_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("guest_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("event_type", sa.String(length=30), nullable=False),
        sa.Column("revenue_minor", sa.BigInteger(), nullable=False),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["campaign_id"], ["marketing_campaigns.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["guest_session_id"], ["guest_sessions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "billing_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("default_currency", sa.String(length=3), nullable=False),
        sa.Column("tax_rate_bps", sa.Integer(), nullable=False),
        sa.Column("tax_label", sa.String(length=40), nullable=False),
        sa.Column("free_default_hourly_limit", sa.Integer(), nullable=False),
        sa.Column("global_worker_concurrency", sa.Integer(), nullable=False),
        sa.Column("invoice_prefix", sa.String(length=20), nullable=False),
        sa.Column("support_email", sa.String(length=255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("billing_settings")
    op.drop_table("campaign_events")
    op.drop_table("coupon_redemptions")
    op.drop_table("coupon_claims")
    op.drop_table("marketing_campaigns")
    op.drop_table("coupons")
    op.drop_table("usage_events")

    for col in ("priority", "concurrent_job_limit", "batch_limit", "pro_hourly_limit", "free_hourly_limit"):
        op.drop_column("tools", col)

    for col in (
        "is_archived",
        "is_public",
        "is_recommended",
        "sort_order",
        "trial_days",
        "features",
        "annual_price_minor",
        "quarterly_price_minor",
        "monthly_price_minor",
        "description",
    ):
        op.drop_column("plans", col)

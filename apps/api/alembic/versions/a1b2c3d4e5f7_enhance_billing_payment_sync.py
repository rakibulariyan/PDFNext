"""enhance billing payment and subscription sync fields

Revision ID: a1b2c3d4e5f7
Revises: f1a2b3c4d5e6
Create Date: 2027-01-01 20:05:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "a1b2c3d4e5f7"
down_revision: Union[str, None] = "f1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Additive, backward-compatible columns on payments
    op.add_column("payments", sa.Column("original_amount_minor", sa.BigInteger(), nullable=True))
    op.add_column("payments", sa.Column("discount_minor", sa.BigInteger(), nullable=True, server_default="0"))
    op.add_column("payments", sa.Column("tax_minor", sa.BigInteger(), nullable=True, server_default="0"))
    op.add_column("payments", sa.Column("coupon_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.add_column("payments", sa.Column("coupon_code", sa.String(length=64), nullable=True))
    op.add_column("payments", sa.Column("billing_interval", sa.String(length=20), nullable=True))
    op.add_column("payments", sa.Column("source_type", sa.String(length=30), nullable=True, server_default="order"))
    op.add_column("payments", sa.Column("payment_method", sa.String(length=40), nullable=True))
    op.add_column("payments", sa.Column("verification_status", sa.String(length=30), nullable=True, server_default="unverified"))
    op.add_column("payments", sa.Column("error_description", sa.String(length=255), nullable=True))
    op.add_column("payments", sa.Column("refund_amount_minor", sa.BigInteger(), nullable=True, server_default="0"))
    op.add_column("payments", sa.Column("refund_status", sa.String(length=30), nullable=True, server_default="none"))
    op.add_column("payments", sa.Column("gateway_fee_minor", sa.BigInteger(), nullable=True))
    op.add_column("payments", sa.Column("gateway_tax_minor", sa.BigInteger(), nullable=True))
    op.add_column("payments", sa.Column("settlement_amount_minor", sa.BigInteger(), nullable=True))
    op.add_column("payments", sa.Column("captured_at", sa.DateTime(timezone=True), nullable=True))

    op.create_index("ix_payments_provider_order_id", "payments", ["provider_order_id"], unique=False)
    op.create_index("ix_payments_coupon_id", "payments", ["coupon_id"], unique=False)
    op.create_index("ix_payments_coupon_code", "payments", ["coupon_code"], unique=False)
    op.create_foreign_key(
        "fk_payments_coupon_id_coupons",
        "payments",
        "coupons",
        ["coupon_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Additive, backward-compatible columns on subscriptions
    op.add_column("subscriptions", sa.Column("source_type", sa.String(length=30), nullable=True, server_default="razorpay_order"))
    op.add_column("subscriptions", sa.Column("auto_renew", sa.Boolean(), nullable=True, server_default=sa.text("false")))
    op.add_column("subscriptions", sa.Column("billing_interval", sa.String(length=20), nullable=True, server_default="month"))
    op.add_column("subscriptions", sa.Column("original_amount_minor", sa.BigInteger(), nullable=True))
    op.add_column("subscriptions", sa.Column("discount_minor", sa.BigInteger(), nullable=True, server_default="0"))
    op.add_column("subscriptions", sa.Column("paid_amount_minor", sa.BigInteger(), nullable=True))
    op.add_column("subscriptions", sa.Column("coupon_code", sa.String(length=64), nullable=True))

    # Safe backfill for existing rows
    op.execute("UPDATE payments SET original_amount_minor = amount_minor WHERE original_amount_minor IS NULL")
    op.execute("UPDATE payments SET captured_at = created_at WHERE status = 'captured' AND captured_at IS NULL")
    op.execute(
        "UPDATE subscriptions SET source_type = 'complimentary', auto_renew = false "
        "WHERE provider IN ('complimentary', 'admin_grant') AND source_type = 'razorpay_order'"
    )
    op.execute(
        "UPDATE subscriptions SET source_type = 'coupon', auto_renew = false "
        "WHERE provider = 'coupon' AND source_type = 'razorpay_order'"
    )


def downgrade() -> None:
    op.drop_column("subscriptions", "coupon_code")
    op.drop_column("subscriptions", "paid_amount_minor")
    op.drop_column("subscriptions", "discount_minor")
    op.drop_column("subscriptions", "original_amount_minor")
    op.drop_column("subscriptions", "billing_interval")
    op.drop_column("subscriptions", "auto_renew")
    op.drop_column("subscriptions", "source_type")

    op.drop_constraint("fk_payments_coupon_id_coupons", "payments", type_="foreignkey")
    op.drop_index("ix_payments_coupon_code", table_name="payments")
    op.drop_index("ix_payments_coupon_id", table_name="payments")
    op.drop_index("ix_payments_provider_order_id", table_name="payments")

    op.drop_column("payments", "captured_at")
    op.drop_column("payments", "settlement_amount_minor")
    op.drop_column("payments", "gateway_tax_minor")
    op.drop_column("payments", "gateway_fee_minor")
    op.drop_column("payments", "refund_status")
    op.drop_column("payments", "refund_amount_minor")
    op.drop_column("payments", "error_description")
    op.drop_column("payments", "verification_status")
    op.drop_column("payments", "payment_method")
    op.drop_column("payments", "source_type")
    op.drop_column("payments", "billing_interval")
    op.drop_column("payments", "coupon_code")
    op.drop_column("payments", "coupon_id")
    op.drop_column("payments", "tax_minor")
    op.drop_column("payments", "discount_minor")
    op.drop_column("payments", "original_amount_minor")

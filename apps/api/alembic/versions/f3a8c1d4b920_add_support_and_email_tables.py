"""add support and email tables

Revision ID: f3a8c1d4b920
Revises: e71c0d2ce05a
Create Date: 2026-11-26 22:37:30.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "f3a8c1d4b920"
down_revision: Union[str, None] = "e71c0d2ce05a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "contact_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("ticket_number", sa.String(length=32), nullable=False),
        sa.Column("full_name", sa.String(length=150), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=200), nullable=False),
        sa.Column("inquiry_type", sa.String(length=50), nullable=False),
        sa.Column("related_tool", sa.String(length=80), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("attachment_path", sa.String(length=500), nullable=True),
        sa.Column("attachment_original_name", sa.String(length=255), nullable=True),
        sa.Column("attachment_size_bytes", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("assigned_admin_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("admin_notes", sa.Text(), nullable=True),
        sa.Column("ip_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["assigned_admin_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_contact_messages_ticket_number", "contact_messages", ["ticket_number"], unique=True)
    op.create_index("ix_contact_messages_email", "contact_messages", ["email"], unique=False)
    op.create_index("ix_contact_messages_inquiry_type", "contact_messages", ["inquiry_type"], unique=False)
    op.create_index("ix_contact_messages_status", "contact_messages", ["status"], unique=False)
    op.create_index("ix_contact_messages_priority", "contact_messages", ["priority"], unique=False)
    op.create_index("ix_contact_messages_assigned_admin_id", "contact_messages", ["assigned_admin_id"], unique=False)
    op.create_index("ix_contact_messages_created_at", "contact_messages", ["created_at"], unique=False)
    op.create_index("idx_contact_messages_status_created", "contact_messages", ["status", "created_at"], unique=False)

    op.create_table(
        "contact_replies",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("sender_type", sa.String(length=20), nullable=False),
        sa.Column("sender_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("sender_name", sa.String(length=150), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("email_sent", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["message_id"], ["contact_messages.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["sender_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_contact_replies_message_id", "contact_replies", ["message_id"], unique=False)

    op.create_table(
        "email_templates",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("identifier", sa.String(length=80), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("html_body", sa.Text(), nullable=False),
        sa.Column("text_body", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )
    op.create_index("ix_email_templates_identifier", "email_templates", ["identifier"], unique=True)

    op.create_table(
        "email_settings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("smtp_host", sa.String(length=255), nullable=True),
        sa.Column("smtp_port", sa.Integer(), nullable=False),
        sa.Column("encryption_mode", sa.String(length=20), nullable=False),
        sa.Column("smtp_username", sa.String(length=255), nullable=True),
        sa.Column("smtp_password_encrypted", sa.Text(), nullable=True),
        sa.Column("sender_name", sa.String(length=150), nullable=False),
        sa.Column("sender_email", sa.String(length=255), nullable=True),
        sa.Column("admin_notification_email", sa.String(length=255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "notification_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("template_identifier", sa.String(length=80), nullable=True),
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["message_id"], ["contact_messages.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_notification_logs_message_id", "notification_logs", ["message_id"], unique=False)
    op.create_index("ix_notification_logs_recipient_email", "notification_logs", ["recipient_email"], unique=False)
    op.create_index("ix_notification_logs_status", "notification_logs", ["status"], unique=False)
    op.create_index("ix_notification_logs_created_at", "notification_logs", ["created_at"], unique=False)
    op.create_index("idx_notification_logs_status_created", "notification_logs", ["status", "created_at"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_notification_logs_status_created", table_name="notification_logs")
    op.drop_index("ix_notification_logs_created_at", table_name="notification_logs")
    op.drop_index("ix_notification_logs_status", table_name="notification_logs")
    op.drop_index("ix_notification_logs_recipient_email", table_name="notification_logs")
    op.drop_index("ix_notification_logs_message_id", table_name="notification_logs")
    op.drop_table("notification_logs")

    op.drop_table("email_settings")

    op.drop_index("ix_email_templates_identifier", table_name="email_templates")
    op.drop_table("email_templates")

    op.drop_index("ix_contact_replies_message_id", table_name="contact_replies")
    op.drop_table("contact_replies")

    op.drop_index("idx_contact_messages_status_created", table_name="contact_messages")
    op.drop_index("ix_contact_messages_created_at", table_name="contact_messages")
    op.drop_index("ix_contact_messages_assigned_admin_id", table_name="contact_messages")
    op.drop_index("ix_contact_messages_priority", table_name="contact_messages")
    op.drop_index("ix_contact_messages_status", table_name="contact_messages")
    op.drop_index("ix_contact_messages_inquiry_type", table_name="contact_messages")
    op.drop_index("ix_contact_messages_email", table_name="contact_messages")
    op.drop_index("ix_contact_messages_ticket_number", table_name="contact_messages")
    op.drop_table("contact_messages")

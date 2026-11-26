import uuid
from datetime import datetime
from typing import List, Optional, Literal
from pydantic import BaseModel, EmailStr, Field

INQUIRY_TYPES = (
    "General Inquiry",
    "Technical Support",
    "Bug Report",
    "Feature Request",
    "Billing & Pricing",
    "Business Inquiry",
    "Other",
)

TICKET_STATUSES = (
    "New",
    "Open",
    "In Progress",
    "Waiting for User",
    "Resolved",
    "Closed",
)

TICKET_PRIORITIES = ("Low", "Normal", "High", "Urgent")

ENCRYPTION_MODES = ("none", "starttls", "ssl")


class ContactSubmitResponse(BaseModel):
    ticket_number: str
    status: str
    message: str
    created_at: datetime


class ContactReplyResponse(BaseModel):
    id: uuid.UUID
    message_id: uuid.UUID
    sender_type: str
    sender_user_id: Optional[uuid.UUID] = None
    sender_name: str
    body: str
    email_sent: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ContactMessageSummary(BaseModel):
    id: uuid.UUID
    ticket_number: str
    full_name: str
    email: str
    subject: str
    inquiry_type: str
    related_tool: Optional[str] = None
    status: str
    priority: str
    assigned_admin_id: Optional[uuid.UUID] = None
    has_attachment: bool = False
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None


class NotificationLogResponse(BaseModel):
    id: uuid.UUID
    message_id: Optional[uuid.UUID] = None
    template_identifier: Optional[str] = None
    recipient_email: str
    subject: str
    status: str
    error_message: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class ContactMessageDetail(BaseModel):
    id: uuid.UUID
    ticket_number: str
    full_name: str
    email: str
    subject: str
    inquiry_type: str
    related_tool: Optional[str] = None
    message: str
    attachment_original_name: Optional[str] = None
    attachment_size_bytes: Optional[int] = None
    has_attachment: bool = False
    status: str
    priority: str
    assigned_admin_id: Optional[uuid.UUID] = None
    admin_notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    replies: List[ContactReplyResponse] = []
    notification_logs: List[NotificationLogResponse] = []


class ContactMessageListResponse(BaseModel):
    items: List[ContactMessageSummary]
    total: int
    page: int
    page_size: int


class ContactStatsResponse(BaseModel):
    total: int
    new: int
    open: int
    in_progress: int
    waiting_for_user: int
    resolved: int
    closed: int


class UpdateContactMessageRequest(BaseModel):
    status: Optional[Literal["New", "Open", "In Progress", "Waiting for User", "Resolved", "Closed"]] = None
    priority: Optional[Literal["Low", "Normal", "High", "Urgent"]] = None
    assigned_admin_id: Optional[uuid.UUID] = None
    clear_assignee: bool = False
    admin_notes: Optional[str] = Field(default=None, max_length=5000)
    notify_user_on_status_change: bool = True


class CreateContactReplyRequest(BaseModel):
    body: str = Field(..., min_length=2, max_length=10000)
    update_status: Optional[Literal["Open", "In Progress", "Waiting for User", "Resolved", "Closed"]] = None


class EmailTemplateResponse(BaseModel):
    id: uuid.UUID
    name: str
    identifier: str
    subject: str
    html_body: str
    text_body: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CreateEmailTemplateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    identifier: str = Field(..., min_length=2, max_length=80, pattern=r"^[a-z0-9_]+$")
    subject: str = Field(..., min_length=2, max_length=255)
    html_body: str = Field(..., min_length=5)
    text_body: str = Field(..., min_length=5)
    is_active: bool = True


class UpdateEmailTemplateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    subject: Optional[str] = Field(default=None, min_length=2, max_length=255)
    html_body: Optional[str] = Field(default=None, min_length=5)
    text_body: Optional[str] = Field(default=None, min_length=5)
    is_active: Optional[bool] = None


class PreviewEmailTemplateRequest(BaseModel):
    subject: Optional[str] = None
    html_body: Optional[str] = None
    text_body: Optional[str] = None


class PreviewEmailTemplateResponse(BaseModel):
    subject: str
    html_body: str
    text_body: str
    unknown_variables: List[str] = []


class TestEmailRequest(BaseModel):
    recipient_email: EmailStr


class EmailSettingsResponse(BaseModel):
    smtp_host: str = ""
    smtp_port: int = 587
    encryption_mode: str = "starttls"
    smtp_username: str = ""
    has_password: bool = False
    sender_name: str = "PDFFlow Support"
    sender_email: str = ""
    admin_notification_email: str = ""
    is_configured: bool = False
    updated_at: Optional[datetime] = None


class UpdateEmailSettingsRequest(BaseModel):
    smtp_host: str = Field(default="", max_length=255)
    smtp_port: int = Field(default=587, ge=1, le=65535)
    encryption_mode: Literal["none", "starttls", "ssl"] = "starttls"
    smtp_username: str = Field(default="", max_length=255)
    smtp_password: Optional[str] = Field(default=None, max_length=255)
    clear_password: bool = False
    sender_name: str = Field(default="PDFFlow Support", min_length=1, max_length=150)
    sender_email: str = Field(default="", max_length=255)
    admin_notification_email: str = Field(default="", max_length=255)


class NotificationLogListResponse(BaseModel):
    items: List[NotificationLogResponse]
    total: int
    page: int
    page_size: int

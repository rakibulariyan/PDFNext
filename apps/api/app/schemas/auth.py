import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(
        ...,
        min_length=8,
        max_length=128,
        description="Password must be at least 8 characters long",
    )
    name: Optional[str] = Field(None, max_length=150)
    accept_terms: bool = Field(default=True)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: Optional[str] = None
    avatar_url: Optional[str] = None
    auth_provider: str = "email"
    email_verified: bool = False
    email_verified_at: Optional[datetime] = None
    role: str
    status: str
    totp_enabled: bool = False
    has_password: bool = False
    connected_providers: List[str] = Field(default_factory=list)
    preferences: Optional[Dict[str, Any]] = None
    created_at: datetime
    last_login_at: Optional[datetime] = None


class LinkGuestResponse(BaseModel):
    linked_jobs_count: int
    message: str


class MessageResponse(BaseModel):
    message: str
    status: Optional[str] = None


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)


class ResendVerificationRequest(BaseModel):
    email: Optional[EmailStr] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)


class UpdateProfileRequest(BaseModel):
    name: Optional[str] = Field(None, max_length=150)
    preferences: Optional[Dict[str, Any]] = None


class ChangePasswordRequest(BaseModel):
    current_password: Optional[str] = None
    new_password: str = Field(..., min_length=8, max_length=128)


class SessionItemResponse(BaseModel):
    id: uuid.UUID
    device_label: Optional[str] = None
    auth_scope: str = "user"
    remember_me: bool = False
    is_current: bool = False
    created_at: datetime
    last_active_at: Optional[datetime] = None
    expires_at: datetime


class LoginActivityResponse(BaseModel):
    id: uuid.UUID
    provider: str
    event_type: str
    failure_reason: Optional[str] = None
    created_at: datetime


class DeleteAccountRequest(BaseModel):
    password: Optional[str] = None
    confirmation: str = Field(..., min_length=1, max_length=32)


class AuthProvidersStatusResponse(BaseModel):
    google_enabled: bool
    smtp_configured: bool = False

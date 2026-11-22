import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, ConfigDict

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

class AdminAuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    admin_user_id: uuid.UUID
    action: str
    target_entity: str
    target_id: str
    changes: Optional[Dict[str, Any]] = None
    created_at: datetime

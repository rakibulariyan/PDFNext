import uuid
from datetime import datetime
from typing import List, Optional, Literal
from pydantic import BaseModel, Field

LEGAL_SLUGS = ("privacy-policy", "terms-of-service", "refund-policy")


class LegalSectionSchema(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    title: str = Field(..., min_length=2, max_length=200)
    paragraphs: List[str] = Field(default_factory=list)
    bullets: List[str] = Field(default_factory=list)


class LegalDocumentPublicResponse(BaseModel):
    slug: str
    title: str
    description: str
    last_updated_label: str
    sections: List[LegalSectionSchema]
    version: int
    updated_at: datetime


class LegalDocumentRevisionResponse(BaseModel):
    id: uuid.UUID
    version: int
    title: str
    description: str
    last_updated_label: str
    sections: List[LegalSectionSchema]
    is_published: bool
    change_note: Optional[str] = None
    created_at: datetime


class LegalDocumentAdminSummary(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    last_updated_label: str
    is_published: bool
    version: int
    updated_at: datetime


class LegalDocumentAdminDetail(BaseModel):
    id: uuid.UUID
    slug: str
    title: str
    description: str
    last_updated_label: str
    sections: List[LegalSectionSchema]
    is_published: bool
    version: int
    updated_at: datetime
    revisions: List[LegalDocumentRevisionResponse] = []


class UpdateLegalDocumentRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(..., min_length=2, max_length=500)
    last_updated_label: str = Field(..., min_length=2, max_length=100)
    sections: List[LegalSectionSchema] = Field(..., min_length=1)
    is_published: bool = True
    change_note: Optional[str] = Field(default=None, max_length=255)

import json
import uuid
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.core.admin_security import log_admin_action, require_admin
from app.db.session import get_db
from app.models.legal_document import LegalDocument, LegalDocumentRevision
from app.models.user import User
from app.schemas.legal import (
    LEGAL_SLUGS,
    LegalDocumentAdminDetail,
    LegalDocumentAdminSummary,
    LegalDocumentPublicResponse,
    LegalDocumentRevisionResponse,
    LegalSectionSchema,
    UpdateLegalDocumentRequest,
)
from app.services.legal_defaults import ensure_default_legal_documents

public_router = APIRouter()
admin_router = APIRouter()


def _parse_sections(raw_json: str) -> List[LegalSectionSchema]:
    data = json.loads(raw_json)
    return [LegalSectionSchema(**item) for item in data]


@public_router.get("/{slug}", response_model=LegalDocumentPublicResponse)
def get_public_legal_document(slug: str, db: Session = Depends(get_db)):
    if slug not in LEGAL_SLUGS:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Legal document not found."}})

    ensure_default_legal_documents(db)
    doc = (
        db.query(LegalDocument)
        .filter(LegalDocument.slug == slug, LegalDocument.is_published.is_(True))
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail={"error": {"code": "UNPUBLISHED", "message": "Document is currently unavailable."}})

    return LegalDocumentPublicResponse(
        slug=doc.slug,
        title=doc.title,
        description=doc.description,
        last_updated_label=doc.last_updated_label,
        sections=_parse_sections(doc.sections_json),
        version=doc.version,
        updated_at=doc.updated_at,
    )


@admin_router.get("", response_model=List[LegalDocumentAdminSummary])
def list_admin_legal_documents(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_default_legal_documents(db)
    docs = db.query(LegalDocument).order_by(LegalDocument.slug.asc()).all()
    return [
        LegalDocumentAdminSummary(
            id=d.id,
            slug=d.slug,
            title=d.title,
            last_updated_label=d.last_updated_label,
            is_published=d.is_published,
            version=d.version,
            updated_at=d.updated_at,
        )
        for d in docs
    ]


@admin_router.get("/{slug}", response_model=LegalDocumentAdminDetail)
def get_admin_legal_document(
    slug: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_default_legal_documents(db)
    doc = db.query(LegalDocument).filter(LegalDocument.slug == slug).first()
    if not doc:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Legal document not found."}})

    return LegalDocumentAdminDetail(
        id=doc.id,
        slug=doc.slug,
        title=doc.title,
        description=doc.description,
        last_updated_label=doc.last_updated_label,
        sections=_parse_sections(doc.sections_json),
        is_published=doc.is_published,
        version=doc.version,
        updated_at=doc.updated_at,
        revisions=[
            LegalDocumentRevisionResponse(
                id=r.id,
                version=r.version,
                title=r.title,
                description=r.description,
                last_updated_label=r.last_updated_label,
                sections=_parse_sections(r.sections_json),
                is_published=r.is_published,
                change_note=r.change_note,
                created_at=r.created_at,
            )
            for r in doc.revisions
        ],
    )


@admin_router.put("/{slug}", response_model=LegalDocumentAdminDetail)
def update_admin_legal_document(
    slug: str,
    req: UpdateLegalDocumentRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ensure_default_legal_documents(db)
    doc = db.query(LegalDocument).filter(LegalDocument.slug == slug).first()
    if not doc:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Legal document not found."}})

    sections_str = json.dumps([s.model_dump() for s in req.sections], ensure_ascii=False)
    next_version = doc.version + 1

    doc.title = req.title.strip()
    doc.description = req.description.strip()
    doc.last_updated_label = req.last_updated_label.strip()
    doc.sections_json = sections_str
    doc.is_published = req.is_published
    doc.version = next_version
    doc.updated_by_id = admin.id
    doc.updated_at = datetime.now(timezone.utc)

    rev = LegalDocumentRevision(
        document_id=doc.id,
        version=next_version,
        title=doc.title,
        description=doc.description,
        last_updated_label=doc.last_updated_label,
        sections_json=sections_str,
        is_published=doc.is_published,
        edited_by_id=admin.id,
        change_note=(req.change_note or f"Updated to v{next_version}").strip(),
    )
    db.add(rev)
    db.commit()
    db.refresh(doc)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="update_legal_document",
        target_entity="legal_document",
        target_id=doc.slug,
        changes={"version": next_version, "is_published": doc.is_published},
        request=request,
    )
    return get_admin_legal_document(slug=slug, admin=admin, db=db)


@admin_router.post("/{slug}/restore/{revision_id}", response_model=LegalDocumentAdminDetail)
def restore_legal_document_revision(
    slug: str,
    revision_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(LegalDocument).filter(LegalDocument.slug == slug).first()
    if not doc:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Legal document not found."}})

    rev = (
        db.query(LegalDocumentRevision)
        .filter(LegalDocumentRevision.id == revision_id, LegalDocumentRevision.document_id == doc.id)
        .first()
    )
    if not rev:
        raise HTTPException(status_code=404, detail={"error": {"code": "REVISION_NOT_FOUND", "message": "Revision not found."}})

    next_version = doc.version + 1
    doc.title = rev.title
    doc.description = rev.description
    doc.last_updated_label = rev.last_updated_label
    doc.sections_json = rev.sections_json
    doc.is_published = rev.is_published
    doc.version = next_version
    doc.updated_by_id = admin.id
    doc.updated_at = datetime.now(timezone.utc)

    new_rev = LegalDocumentRevision(
        document_id=doc.id,
        version=next_version,
        title=doc.title,
        description=doc.description,
        last_updated_label=doc.last_updated_label,
        sections_json=doc.sections_json,
        is_published=doc.is_published,
        edited_by_id=admin.id,
        change_note=f"Restored from v{rev.version}",
    )
    db.add(new_rev)
    db.commit()
    db.refresh(doc)

    log_admin_action(
        db=db,
        admin_user=admin,
        action="restore_legal_document",
        target_entity="legal_document",
        target_id=doc.slug,
        changes={"restored_from_version": rev.version, "new_version": next_version},
        request=request,
    )
    return get_admin_legal_document(slug=slug, admin=admin, db=db)

import hashlib
import hmac
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.admin_security import log_admin_action, require_admin
from app.core.auth_security import get_current_user
from app.core.config import settings
from app.core.security import hash_token
from app.db.session import get_db
from app.models.email_hub import (
    EmailAutomationRule,
    EmailPreference,
    EmailQueueItem,
    EmailSuppression,
)
from app.models.notification_log import NotificationLog
from app.models.user import User
from app.services.email_hub import (
    enqueue_email,
    ensure_default_automation_rules,
    get_or_create_email_preferences,
    get_segment_recipients,
    process_due_emails,
    process_single_queued_email,
    render_pdfnext_email,
    rotate_unsubscribe_token,
)

public_router = APIRouter()
admin_router = APIRouter()


class EmailPreferencesUpdate(BaseModel):
    promotional_offers: Optional[bool] = None
    product_announcements: Optional[bool] = None
    usage_tips: Optional[bool] = None
    feature_updates: Optional[bool] = None
    newsletters: Optional[bool] = None
    subscription_offers: Optional[bool] = None
    unsubscribed_all: Optional[bool] = None


class UnsubscribeRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)


class AutomationUpdateRequest(BaseModel):
    is_enabled: Optional[bool] = None
    delay_minutes: Optional[int] = Field(None, ge=0, le=100800)
    cooldown_hours: Optional[int] = Field(None, ge=0, le=8760)


class SuppressionCreateRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    reason: str = Field(default="manual", max_length=40)


class SendCampaignEmailRequest(BaseModel):
    segment: str = Field(default="free_users")
    subject: str = Field(..., min_length=2, max_length=200)
    headline: str = Field(..., min_length=2, max_length=200)
    body_text: str = Field(..., min_length=5, max_length=5000)
    cta_label: str = Field(default="View Plans", max_length=60)
    cta_url: str = Field(default="/pricing", max_length=255)
    campaign_key: Optional[str] = None


# ---------------- Public / Authenticated User ----------------

@public_router.get("/preferences")
def get_my_email_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref, _ = get_or_create_email_preferences(db, current_user.id)
    return {
        "promotional_offers": pref.promotional_offers,
        "product_announcements": pref.product_announcements,
        "usage_tips": pref.usage_tips,
        "feature_updates": pref.feature_updates,
        "newsletters": pref.newsletters,
        "subscription_offers": pref.subscription_offers,
        "unsubscribed_all": pref.unsubscribed_all,
        "consent_source": pref.consent_source,
        "consented_at": pref.consented_at.isoformat() if pref.consented_at else None,
        "updated_at": pref.updated_at.isoformat() if pref.updated_at else None,
    }


@public_router.patch("/preferences")
def update_my_email_preferences(
    req: EmailPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref, _ = get_or_create_email_preferences(db, current_user.id)
    updates = req.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(pref, k, v)
    pref.consent_source = "account_settings"
    pref.consented_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(pref)
    return {"status": "updated", "unsubscribed_all": pref.unsubscribed_all}


@public_router.post("/unsubscribe")
def unsubscribe_by_token(
    req: UnsubscribeRequest,
    db: Session = Depends(get_db),
):
    """One-click marketing unsubscribe using hashed token (no login required)."""
    t_hash = hash_token(req.token.strip())
    pref = db.query(EmailPreference).filter(EmailPreference.unsubscribe_token_hash == t_hash).first()
    if not pref:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_UNSUBSCRIBE_TOKEN", "message": "This unsubscribe link is invalid."}},
        )

    pref.unsubscribed_all = True
    pref.promotional_offers = False
    pref.product_announcements = False
    pref.usage_tips = False
    pref.feature_updates = False
    pref.newsletters = False
    pref.subscription_offers = False
    pref.updated_at = datetime.now(timezone.utc)

    user = db.query(User).filter(User.id == pref.user_id).first()
    if user:
        existing_sup = db.query(EmailSuppression).filter(EmailSuppression.email == user.email.lower()).first()
        if not existing_sup:
            db.add(EmailSuppression(email=user.email.lower(), reason="unsubscribed", source="one_click_link"))
    db.commit()
    return {"status": "unsubscribed", "message": "You have been unsubscribed from optional PDFNext marketing emails."}


@public_router.post("/webhooks/provider")
async def email_provider_webhook(
    request: Request,
    db: Session = Depends(get_db),
):
    """Signed webhook handler for bounces and spam complaints."""
    secret = settings.EMAIL_WEBHOOK_SECRET
    raw_body = await request.body()
    if secret:
        sig = request.headers.get("x-email-signature") or request.headers.get("svix-signature") or ""
        expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise HTTPException(status_code=400, detail={"error": {"code": "INVALID_SIGNATURE", "message": "Invalid webhook signature."}})

    payload = await request.json()
    ev_type = str(payload.get("type", "")).lower()
    email = str(payload.get("email") or payload.get("data", {}).get("to", [""])[0] if isinstance(payload.get("data", {}).get("to"), list) else "").strip().lower()

    if email and any(k in ev_type for k in ("bounce", "complaint", "spam")):
        reason = "complaint" if "complaint" in ev_type or "spam" in ev_type else "bounce"
        if not db.query(EmailSuppression).filter(EmailSuppression.email == email).first():
            db.add(EmailSuppression(email=email, reason=reason, source="provider_webhook"))
            db.commit()
        return {"status": "suppressed", "reason": reason}
    return {"status": "acknowledged"}


# ---------------- Admin Email Hub ----------------

@admin_router.get("/overview")
def admin_email_overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    status_counts = dict(
        db.query(EmailQueueItem.status, func.count(EmailQueueItem.id))
        .group_by(EmailQueueItem.status)
        .all()
    )
    return {
        "queued": int(status_counts.get("pending", 0)),
        "sent": int(status_counts.get("sent", 0)),
        "failed": int(status_counts.get("failed", 0)),
        "skipped_unconfigured": int(status_counts.get("skipped_unconfigured", 0)),
        "skipped_suppressed": int(status_counts.get("skipped_suppressed", 0)),
        "suppressions_count": db.query(EmailSuppression).count(),
        "notification_logs_count": db.query(NotificationLog).count(),
        "provider": (settings.EMAIL_PROVIDER or "smtp").lower(),
    }


@admin_router.get("/queue")
def admin_list_email_queue(
    limit: int = Query(default=50, ge=1, le=200),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(EmailQueueItem).order_by(EmailQueueItem.created_at.desc()).limit(limit).all()
    return [
        {
            "id": str(r.id),
            "recipient_email": r.recipient_email,
            "template_identifier": r.template_identifier,
            "category": r.category,
            "subject": r.subject,
            "status": r.status,
            "attempts": r.attempts,
            "max_attempts": r.max_attempts,
            "last_error": r.last_error,
            "scheduled_for": r.scheduled_for.isoformat(),
            "sent_at": r.sent_at.isoformat() if r.sent_at else None,
        }
        for r in rows
    ]


@admin_router.post("/queue/process")
def admin_process_email_queue(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return process_due_emails(db, limit=50)


@admin_router.post("/queue/{item_id}/retry")
def admin_retry_email(
    item_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(EmailQueueItem).filter(EmailQueueItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail={"error": {"code": "EMAIL_NOT_FOUND", "message": "Queued email not found."}})
    item.status = "pending"
    item.attempts = 0
    item.last_error = None
    db.commit()
    process_single_queued_email(db, item)
    log_admin_action(db, admin, "retry_email", "email_queue", str(item.id), {"status": item.status}, request)
    return {"id": str(item.id), "status": item.status, "last_error": item.last_error}


@admin_router.get("/automations")
def admin_list_automations(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rules = ensure_default_automation_rules(db)
    return [
        {
            "id": str(r.id),
            "rule_key": r.rule_key,
            "name": r.name,
            "category": r.category,
            "template_identifier": r.template_identifier,
            "is_enabled": r.is_enabled,
            "is_mandatory": r.is_mandatory,
            "delay_minutes": r.delay_minutes,
            "cooldown_hours": r.cooldown_hours,
        }
        for r in rules
    ]


@admin_router.patch("/automations/{rule_id}")
def admin_update_automation(
    rule_id: uuid.UUID,
    req: AutomationUpdateRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rule = db.query(EmailAutomationRule).filter(EmailAutomationRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail={"error": {"code": "RULE_NOT_FOUND", "message": "Automation rule not found."}})
    if rule.is_mandatory and req.is_enabled is False:
        raise HTTPException(
            status_code=400,
            detail={
                "error": {
                    "code": "MANDATORY_RULE_PROTECTED",
                    "message": "Mandatory security and billing notifications cannot be disabled.",
                }
            },
        )
    updates = req.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(rule, k, v)
    db.commit()
    log_admin_action(db, admin, "update_email_automation", "email_automation_rule", str(rule.id), updates, request)
    return {"id": str(rule.id), "status": "updated"}


@admin_router.get("/suppressions")
def admin_list_suppressions(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(EmailSuppression).order_by(EmailSuppression.created_at.desc()).limit(200).all()
    return [
        {"id": str(r.id), "email": r.email, "reason": r.reason, "source": r.source, "created_at": r.created_at.isoformat()}
        for r in rows
    ]


@admin_router.post("/suppressions", status_code=status.HTTP_201_CREATED)
def admin_add_suppression(
    req: SuppressionCreateRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email_clean = req.email.strip().lower()
    if db.query(EmailSuppression).filter(EmailSuppression.email == email_clean).first():
        raise HTTPException(status_code=409, detail={"error": {"code": "ALREADY_SUPPRESSED", "message": "Email is already suppressed."}})
    row = EmailSuppression(email=email_clean, reason=req.reason, source="admin_manual")
    db.add(row)
    db.commit()
    db.refresh(row)
    log_admin_action(db, admin, "add_email_suppression", "email_suppression", str(row.id), {"reason": req.reason}, request)
    return {"id": str(row.id), "email": row.email}


@admin_router.delete("/suppressions/{suppression_id}")
def admin_remove_suppression(
    suppression_id: uuid.UUID,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.query(EmailSuppression).filter(EmailSuppression.id == suppression_id).first()
    if not row:
        raise HTTPException(status_code=404, detail={"error": {"code": "NOT_FOUND", "message": "Suppression entry not found."}})
    db.delete(row)
    db.commit()
    log_admin_action(db, admin, "remove_email_suppression", "email_suppression", str(suppression_id), {}, request)
    return {"status": "removed"}


@admin_router.get("/segments/preview")
def admin_preview_segment(
    segment: str = Query(default="free_users"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    recipients = get_segment_recipients(db, segment)
    return {"segment": segment, "recipient_count": len(recipients)}


@admin_router.post("/campaigns/send")
def admin_send_campaign_email(
    req: SendCampaignEmailRequest,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    import html as _html
    recipients = get_segment_recipients(db, req.segment)
    base = (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "http://localhost:3000").rstrip("/")
    cta_url = req.cta_url if req.cta_url.startswith("http") else f"{base}{req.cta_url}"
    ckey = req.campaign_key or uuid.uuid4().hex[:12]

    queued = 0
    for u in recipients:
        unsub_raw = rotate_unsubscribe_token(db, u.id)
        unsub_url = f"{base}/unsubscribe?token={unsub_raw}"
        body_html = f"""
          <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">{_html.escape(req.headline)}</h1>
          <p style="margin:0;white-space:pre-line;">{_html.escape(req.body_text)}</p>
        """
        html_out = render_pdfnext_email(
            title=req.subject,
            preheader=req.headline,
            body_html=body_html,
            cta_label=req.cta_label,
            cta_url=cta_url,
            category="marketing",
            unsubscribe_url=unsub_url,
            badge_label="Offer",
        )
        enqueue_email(
            db=db,
            recipient_email=u.email,
            template_identifier=f"campaign_{ckey}",
            subject=req.subject,
            html_body=html_out,
            text_body=f"{req.headline}\n\n{req.body_text}\n\n{cta_url}\n\nUnsubscribe: {unsub_url}",
            category="marketing",
            user_id=u.id,
            idempotency_key=f"campaign:{ckey}:{u.id}",
        )
        queued += 1

    log_admin_action(db, admin, "queue_email_campaign", "email_campaign", ckey, {"segment": req.segment, "queued": queued}, request)
    return {"campaign_key": ckey, "queued_count": queued}

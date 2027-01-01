import html
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.core.config import settings
from app.core.security import hash_token
from app.models.email_hub import (
    EmailAutomationRule,
    EmailPreference,
    EmailQueueItem,
    EmailSuppression,
)
from app.models.subscription import Subscription
from app.models.user import User
from app.services.email_service import dispatch_smtp_email


DEFAULT_AUTOMATION_RULES: List[Dict[str, Any]] = [
    {"rule_key": "welcome_email", "name": "Welcome Email", "category": "transactional", "template_identifier": "welcome", "is_enabled": True, "is_mandatory": False, "delay_minutes": 0, "cooldown_hours": 24},
    {"rule_key": "email_verification", "name": "Email Verification", "category": "security", "template_identifier": "auth_email_verification", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "password_reset", "name": "Password Reset", "category": "security", "template_identifier": "auth_password_reset", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "pro_activation", "name": "Pro Subscription Activation", "category": "billing", "template_identifier": "pro_activated", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "payment_receipt", "name": "Payment Receipt & Invoice", "category": "billing", "template_identifier": "payment_receipt", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "payment_failed", "name": "Payment Failure Notice", "category": "billing", "template_identifier": "payment_failed", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "subscription_cancelled", "name": "Subscription Cancellation", "category": "billing", "template_identifier": "subscription_cancelled", "is_enabled": True, "is_mandatory": True, "delay_minutes": 0, "cooldown_hours": 0},
    {"rule_key": "renewal_reminder_7d", "name": "Renewal Reminder (7 days)", "category": "billing", "template_identifier": "renewal_reminder", "is_enabled": True, "is_mandatory": False, "delay_minutes": 0, "cooldown_hours": 168},
    {"rule_key": "expiration_reminder_3d", "name": "Expiration Reminder (3 days)", "category": "billing", "template_identifier": "subscription_expiring", "is_enabled": True, "is_mandatory": False, "delay_minutes": 0, "cooldown_hours": 72},
    {"rule_key": "coupon_claimed", "name": "Coupon Claim Confirmation", "category": "marketing", "template_identifier": "coupon_claimed", "is_enabled": True, "is_mandatory": False, "delay_minutes": 0, "cooldown_hours": 24},
    {"rule_key": "coupon_expiring_24h", "name": "Coupon Expiration Reminder (24h)", "category": "marketing", "template_identifier": "coupon_expiring", "is_enabled": True, "is_mandatory": False, "delay_minutes": 0, "cooldown_hours": 24},
    {"rule_key": "abandoned_checkout_24h", "name": "Abandoned Checkout Reminder (24h)", "category": "marketing", "template_identifier": "abandoned_checkout", "is_enabled": False, "is_mandatory": False, "delay_minutes": 1440, "cooldown_hours": 72},
    {"rule_key": "winback_7d", "name": "Win-Back Campaign (7d post-expiry)", "category": "marketing", "template_identifier": "winback_offer", "is_enabled": False, "is_mandatory": False, "delay_minutes": 10080, "cooldown_hours": 168},
]


def _base_url() -> str:
    return (settings.NEXT_PUBLIC_APP_URL or settings.SITE_URL or "http://localhost:3000").rstrip("/")


def ensure_default_automation_rules(db: Session) -> List[EmailAutomationRule]:
    for item in DEFAULT_AUTOMATION_RULES:
        existing = db.query(EmailAutomationRule).filter(EmailAutomationRule.rule_key == item["rule_key"]).first()
        if not existing:
            db.add(EmailAutomationRule(**item))
    db.commit()
    return db.query(EmailAutomationRule).order_by(EmailAutomationRule.category.asc(), EmailAutomationRule.name.asc()).all()


def get_or_create_email_preferences(db: Session, user_id: uuid.UUID) -> Tuple[EmailPreference, Optional[str]]:
    pref = db.query(EmailPreference).filter(EmailPreference.user_id == user_id).first()
    if pref:
        return pref, None
    raw_unsub = secrets.token_urlsafe(32)
    pref = EmailPreference(
        user_id=user_id,
        consent_source="account_created",
        consented_at=datetime.now(timezone.utc),
        unsubscribe_token_hash=hash_token(raw_unsub),
    )
    db.add(pref)
    db.commit()
    db.refresh(pref)
    return pref, raw_unsub


def rotate_unsubscribe_token(db: Session, user_id: uuid.UUID) -> str:
    pref, _ = get_or_create_email_preferences(db, user_id)
    raw = secrets.token_urlsafe(32)
    pref.unsubscribe_token_hash = hash_token(raw)
    db.commit()
    return raw


def is_email_suppressed(db: Session, email: str) -> bool:
    return (
        db.query(EmailSuppression)
        .filter(EmailSuppression.email == (email or "").strip().lower())
        .first()
        is not None
    )


def render_pdfnext_email(
    title: str,
    preheader: str,
    body_html: str,
    cta_label: Optional[str] = None,
    cta_url: Optional[str] = None,
    category: str = "transactional",
    unsubscribe_url: Optional[str] = None,
    badge_label: str = "PDFNext",
) -> str:
    """Unified, dark-mode-safe, responsive PDFNext HTML email layout."""
    base = _base_url()
    cta_html = ""
    if cta_label and cta_url:
        cta_html = f"""
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;">
          <tr>
            <td style="border-radius:8px;background-color:#2563EB;">
              <a href="{html.escape(cta_url, quote=True)}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">{html.escape(cta_label)}</a>
            </td>
          </tr>
        </table>"""

    unsub_html = ""
    if category == "marketing" and unsubscribe_url:
        unsub_html = f' &middot; <a href="{html.escape(unsubscribe_url, quote=True)}" style="color:#64748B;text-decoration:underline;">Unsubscribe</a>'

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>{html.escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">{html.escape(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:22px 32px;background-color:#0F172A;color:#FFFFFF;">
              <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;">PDFNext</span>
              <span style="display:inline-block;margin-left:10px;font-size:11px;font-weight:600;color:#BFDBFE;background-color:#1E3A8A;border-radius:999px;padding:2px 9px;vertical-align:middle;">{html.escape(badge_label)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;font-size:14px;line-height:1.65;color:#334155;">
              {body_html}
              {cta_html}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.65;color:#64748B;">
              <strong style="color:#0F172A;">PDFNext</strong> &middot; Your Documents. Smarter. Faster.<br />
              <a href="{base}" style="color:#2563EB;text-decoration:none;">Website</a> &middot;
              <a href="{base}/contact" style="color:#2563EB;text-decoration:none;">Support</a> &middot;
              <a href="{base}/privacy-policy" style="color:#2563EB;text-decoration:none;">Privacy Policy</a> &middot;
              <a href="{base}/terms-of-service" style="color:#2563EB;text-decoration:none;">Terms</a> &middot;
              <a href="{base}/account?tab=settings" style="color:#2563EB;text-decoration:none;">Preferences</a>{unsub_html}<br />
              Developed by Barak Websoft
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _deliver_via_provider(
    db: Session,
    item: EmailQueueItem,
) -> Tuple[bool, str, Optional[str]]:
    provider = (settings.EMAIL_PROVIDER or "smtp").lower()
    if provider == "resend" and settings.EMAIL_API_KEY:
        from_addr = settings.EMAIL_FROM_ADDRESS or settings.SMTP_FROM_EMAIL
        if not from_addr:
            return False, "skipped_unconfigured", "EMAIL_FROM_ADDRESS is not configured for Resend."
        try:
            with httpx.Client(timeout=15.0) as client:
                res = client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.EMAIL_API_KEY}"},
                    json={
                        "from": f"{settings.EMAIL_FROM_NAME} <{from_addr}>",
                        "to": [item.recipient_email],
                        "subject": item.subject,
                        "html": item.html_body,
                        "text": item.text_body,
                        "reply_to": settings.EMAIL_REPLY_TO or None,
                    },
                )
            if 200 <= res.status_code < 300:
                return True, "sent", None
            return False, "failed", f"Resend HTTP {res.status_code}"
        except Exception as exc:
            return False, "failed", str(exc)[:300]

    return dispatch_smtp_email(
        db=db,
        recipient_email=item.recipient_email,
        subject=item.subject,
        html_body=item.html_body,
        text_body=item.text_body,
        template_identifier=item.template_identifier,
    )


def enqueue_email(
    db: Session,
    recipient_email: str,
    template_identifier: str,
    subject: str,
    html_body: str,
    text_body: str,
    category: str = "transactional",
    user_id: Optional[uuid.UUID] = None,
    idempotency_key: Optional[str] = None,
    scheduled_for: Optional[datetime] = None,
    deliver_immediately: bool = False,
) -> Optional[EmailQueueItem]:
    """
    Persists an email to email_queue with idempotency and marketing suppression checks.
    Never raises to block core registration/billing flows.
    """
    email_clean = (recipient_email or "").strip().lower()
    if not email_clean:
        return None

    if idempotency_key:
        existing = db.query(EmailQueueItem).filter(EmailQueueItem.idempotency_key == idempotency_key).first()
        if existing:
            return existing

    # Respect suppression list & marketing consent for optional marketing emails ONLY
    status_initial = "pending"
    if category == "marketing":
        if is_email_suppressed(db, email_clean):
            status_initial = "skipped_suppressed"
        elif user_id is not None:
            pref = db.query(EmailPreference).filter(EmailPreference.user_id == user_id).first()
            if pref and pref.unsubscribed_all:
                status_initial = "skipped_suppressed"

    item = EmailQueueItem(
        idempotency_key=idempotency_key,
        user_id=user_id,
        recipient_email=email_clean,
        template_identifier=template_identifier,
        category=category,
        subject=subject[:255],
        html_body=html_body,
        text_body=text_body,
        status=status_initial,
        scheduled_for=scheduled_for or datetime.now(timezone.utc),
        provider=(settings.EMAIL_PROVIDER or "smtp").lower(),
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except IntegrityError:
        db.rollback()
        if idempotency_key:
            return db.query(EmailQueueItem).filter(EmailQueueItem.idempotency_key == idempotency_key).first()
        return None

    if deliver_immediately and status_initial == "pending":
        process_single_queued_email(db, item)
    return item


def process_single_queued_email(db: Session, item: EmailQueueItem) -> EmailQueueItem:
    if item.status != "pending":
        return item
    now = datetime.now(timezone.utc)
    item.attempts += 1
    sent, delivery_status, err = _deliver_via_provider(db, item)
    if sent:
        item.status = "sent"
        item.sent_at = now
        item.last_error = None
    elif delivery_status == "skipped_unconfigured":
        item.status = "skipped_unconfigured"
        item.last_error = err
    else:
        item.last_error = err
        if item.attempts >= item.max_attempts:
            item.status = "failed"
        else:
            backoff_minutes = (2 ** item.attempts) * 5
            item.next_retry_at = now + timedelta(minutes=backoff_minutes)
            item.scheduled_for = item.next_retry_at
    db.commit()
    db.refresh(item)
    return item


def process_due_emails(db: Session, limit: int = 50) -> Dict[str, int]:
    now = datetime.now(timezone.utc)
    due = (
        db.query(EmailQueueItem)
        .filter(EmailQueueItem.status == "pending", EmailQueueItem.scheduled_for <= now)
        .order_by(EmailQueueItem.scheduled_for.asc())
        .limit(limit)
        .all()
    )
    summary = {"processed": 0, "sent": 0, "failed": 0, "skipped_unconfigured": 0}
    for item in due:
        process_single_queued_email(db, item)
        summary["processed"] += 1
        if item.status in summary:
            summary[item.status] += 1
    return summary


def cancel_pending_emails_for_user(db: Session, user_id: uuid.UUID, template_identifier: Optional[str] = None) -> int:
    q = db.query(EmailQueueItem).filter(EmailQueueItem.user_id == user_id, EmailQueueItem.status == "pending")
    if template_identifier:
        q = q.filter(EmailQueueItem.template_identifier == template_identifier)
    items = q.all()
    for it in items:
        it.status = "cancelled"
    if items:
        db.commit()
    return len(items)


def queue_welcome_email(db: Session, user: User, provider: str = "email") -> None:
    name = html.escape((user.name or "there").strip() or "there")
    base = _base_url()
    body = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Welcome to PDFNext</h1>
      <p style="margin:0 0 14px;">Hi {name}, your account is ready. Edit, merge, split, compress, and convert your PDFs with privacy-first tools.</p>
      <p style="margin:0;color:#64748B;font-size:13px;">Sign-in method: {html.escape(provider.title())}</p>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="welcome",
        subject="Welcome to PDFNext",
        html_body=render_pdfnext_email("Welcome to PDFNext", "Your PDFNext account is ready.", body, "Open PDFNext", f"{base}/tools", category="transactional", badge_label="Welcome"),
        text_body=f"Hi {user.name or 'there'}, welcome to PDFNext! Open {base}/tools to get started.",
        category="transactional",
        user_id=user.id,
        idempotency_key=f"welcome:{user.id}",
    )


def queue_pro_activated_email(
    db: Session,
    user: User,
    plan_name: str,
    interval: str,
    original_amount_label: str,
    discount_label: str,
    final_amount_label: str,
    period_end_label: str,
    idempotency_key: str,
) -> None:
    name = html.escape((user.name or "there").strip() or "there")
    base = _base_url()
    body = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Your PDFNext Pro plan is active</h1>
      <p style="margin:0 0 16px;">Hi {name}, thank you for upgrading. Here is your subscription summary:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;color:#334155;">
        <tr><td><strong>Plan</strong></td><td align="right">{html.escape(plan_name)} ({html.escape(interval)})</td></tr>
        <tr><td><strong>Original price</strong></td><td align="right">{html.escape(original_amount_label)}</td></tr>
        <tr><td><strong>Discount</strong></td><td align="right">{html.escape(discount_label)}</td></tr>
        <tr><td><strong>Final paid</strong></td><td align="right"><strong>{html.escape(final_amount_label)}</strong></td></tr>
        <tr><td><strong>Valid until / renewal</strong></td><td align="right">{html.escape(period_end_label)}</td></tr>
      </table>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="pro_activated",
        subject=f"Your {plan_name} subscription is active",
        html_body=render_pdfnext_email("PDFNext Pro Activated", "Your Pro plan is now active.", body, "Manage Subscription", f"{base}/account?tab=billing", category="billing", badge_label="Pro Active"),
        text_body=f"Hi {user.name or 'there'}, your {plan_name} ({interval}) plan is active. Final paid: {final_amount_label}. Manage: {base}/account?tab=billing",
        category="billing",
        user_id=user.id,
        idempotency_key=idempotency_key,
    )


def queue_account_status_email(db: Session, user: User, new_status: str) -> None:
    name = html.escape((user.name or "there").strip() or "there")
    subject = "Your PDFNext account has been suspended" if new_status == "suspended" else "Your PDFNext account has been reactivated"
    detail = "Your account has been suspended by an administrator. If you believe this is an error, contact support." if new_status == "suspended" else "Your PDFNext account is active again and ready to use."
    body = f"""
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">{html.escape(subject)}</h1>
      <p style="margin:0;">Hi {name}, {html.escape(detail)}</p>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier=f"account_{new_status}",
        subject=subject,
        html_body=render_pdfnext_email(subject, detail, body, "Contact Support", f"{_base_url()}/contact", category="security", badge_label="Security"),
        text_body=f"Hi {user.name or 'there'}, {detail}",
        category="security",
        user_id=user.id,
        idempotency_key=f"account-status:{user.id}:{new_status}:{datetime.now(timezone.utc).strftime('%Y%m%d%H')}",
    )


def queue_coupon_claimed_email(db: Session, user: User, coupon_code: str, coupon_name: str) -> None:
    base = _base_url()
    name = html.escape((user.name or "there").strip() or "there")
    body = f"""
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">Offer claimed: {html.escape(coupon_code)}</h1>
      <p style="margin:0 0 12px;">Hi {name}, your coupon <strong>{html.escape(coupon_code)}</strong> ({html.escape(coupon_name)}) is saved to your account and ready to apply at checkout.</p>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="coupon_claimed",
        subject=f"Your PDFNext offer {coupon_code} is ready",
        html_body=render_pdfnext_email("Coupon Claimed", f"Coupon {coupon_code} saved.", body, "View Plans", f"{base}/pricing", category="marketing", badge_label="Offer"),
        text_body=f"Hi {user.name or 'there'}, your coupon {coupon_code} ({coupon_name}) is saved. Visit {base}/pricing to apply it.",
        category="marketing",
        user_id=user.id,
        idempotency_key=f"coupon-claimed:{user.id}:{coupon_code}",
    )


def queue_payment_receipt_email(
    db: Session,
    user: User,
    invoice_number: str,
    amount_minor: int,
    currency: str,
    plan_name: str,
    transaction_id: str,
    idempotency_key: str,
) -> None:
    base = _base_url()
    name = html.escape((user.name or "there").strip() or "there")
    amount_label = f"{currency.upper()} {amount_minor / 100:.2f}"
    body = f"""
      <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#0F172A;">Payment received</h1>
      <p style="margin:0 0 16px;">Hi {name}, thank you for your payment. Here is your receipt summary:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;font-size:13px;color:#334155;">
        <tr><td><strong>Invoice</strong></td><td align="right">{html.escape(invoice_number)}</td></tr>
        <tr><td><strong>Transaction ID</strong></td><td align="right">{html.escape(transaction_id)}</td></tr>
        <tr><td><strong>Plan</strong></td><td align="right">{html.escape(plan_name)}</td></tr>
        <tr><td><strong>Total paid</strong></td><td align="right"><strong>{html.escape(amount_label)}</strong></td></tr>
      </table>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="payment_receipt",
        subject=f"PDFNext payment receipt ({invoice_number})",
        html_body=render_pdfnext_email("Payment Receipt", f"Receipt for {amount_label}.", body, "Manage Billing", f"{base}/account?tab=billing", category="billing", badge_label="Receipt"),
        text_body=f"Hi {user.name or 'there'}, payment of {amount_label} received. Invoice: {invoice_number}. Transaction: {transaction_id}.",
        category="billing",
        user_id=user.id,
        idempotency_key=idempotency_key,
    )


def queue_payment_failed_email(
    db: Session,
    user: User,
    amount_minor: int,
    currency: str,
    idempotency_key: str,
) -> None:
    base = _base_url()
    name = html.escape((user.name or "there").strip() or "there")
    amount_label = f"{currency.upper()} {amount_minor / 100:.2f}"
    body = f"""
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">Payment unsuccessful</h1>
      <p style="margin:0;">Hi {name}, your recent payment attempt of <strong>{html.escape(amount_label)}</strong> could not be completed. Please review your billing details or try again.</p>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="payment_failed",
        subject="Action required: PDFNext payment failed",
        html_body=render_pdfnext_email("Payment Failed", "Your payment could not be processed.", body, "Review Billing", f"{base}/account?tab=billing", category="billing", badge_label="Billing"),
        text_body=f"Hi {user.name or 'there'}, your payment of {amount_label} failed. Please review billing at {base}/account?tab=billing",
        category="billing",
        user_id=user.id,
        idempotency_key=idempotency_key,
    )


def queue_subscription_cancelled_email(
    db: Session,
    user: User,
    plan_name: str,
    end_date_label: str,
    idempotency_key: str,
) -> None:
    base = _base_url()
    name = html.escape((user.name or "there").strip() or "there")
    body = f"""
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">Subscription cancelled</h1>
      <p style="margin:0;">Hi {name}, your <strong>{html.escape(plan_name)}</strong> subscription has been cancelled. You will retain access until <strong>{html.escape(end_date_label or 'the end of your billing period')}</strong>.</p>
    """
    enqueue_email(
        db=db,
        recipient_email=user.email,
        template_identifier="subscription_cancelled",
        subject=f"Your {plan_name} subscription has been cancelled",
        html_body=render_pdfnext_email("Subscription Cancelled", "Your cancellation is confirmed.", body, "View Plans", f"{base}/pricing", category="billing", badge_label="Billing"),
        text_body=f"Hi {user.name or 'there'}, your {plan_name} subscription is cancelled. Access continues until {end_date_label or 'period end'}.",
        category="billing",
        user_id=user.id,
        idempotency_key=idempotency_key,
    )


def queue_account_deleted_email(db: Session, email: str, name: Optional[str], user_id: uuid.UUID) -> None:
    display = html.escape((name or "there").strip() or "there")
    body = f"""
      <h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#0F172A;">Account deleted</h1>
      <p style="margin:0;">Hi {display}, your PDFNext account and sign-in methods have been permanently deleted as requested. Thank you for using PDFNext.</p>
    """
    enqueue_email(
        db=db,
        recipient_email=email,
        template_identifier="account_deleted",
        subject="Your PDFNext account has been deleted",
        html_body=render_pdfnext_email("Account Deleted", "Your account deletion is complete.", body, category="security", badge_label="Security"),
        text_body=f"Hi {name or 'there'}, your PDFNext account has been permanently deleted.",
        category="security",
        user_id=None,
        idempotency_key=f"account-deleted:{user_id}",
    )


def get_segment_recipients(db: Session, segment: str) -> List[User]:
    """Returns marketing-eligible users excluding unsubscribed, suppressed, and deleted accounts."""
    base_users = (
        db.query(User)
        .filter(User.status == "active", User.deleted_at.is_(None))
        .all()
    )
    suppressed = {s.email for s in db.query(EmailSuppression.email).all()}
    unsub_user_ids = {
        p.user_id for p in db.query(EmailPreference).filter(EmailPreference.unsubscribed_all.is_(True)).all()
    }
    pro_user_ids = {
        s.user_id for s in db.query(Subscription.user_id).filter(Subscription.status.in_(["active", "authenticated"])).all()
    }

    result: List[User] = []
    for u in base_users:
        if u.email.lower() in suppressed or u.id in unsub_user_ids:
            continue
        if segment == "free_users" and u.id in pro_user_ids:
            continue
        if segment == "pro_users" and u.id not in pro_user_ids:
            continue
        result.append(u)
    return result

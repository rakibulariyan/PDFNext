# PDFNext — Transactional Email, Billing Notifications & Email Marketing

## Architecture
- **Models**: `email_queue`, `email_preferences`, `email_suppressions`, `email_automation_rules` (migration `f1a2b3c4d5e6`).
- **Service**: `apps/api/app/services/email_hub.py` wraps existing `dispatch_smtp_email` and adds optional `Resend` HTTP API delivery (`EMAIL_PROVIDER=resend`).
- **Non-blocking**: Email failures never block user registration, payment processing, subscription activation, or PDF jobs.
- **Deduplication**: Every automated email uses a unique `idempotency_key` (e.g., `welcome:{user_id}`, `pro-activated:{sub_id}`).
- **Suppressions & Consent**: Optional marketing emails check both `email_suppressions` and `email_preferences.unsubscribed_all`. Security and billing emails are always delivered and protected from disabling.

## Environment Variables
```env
EMAIL_PROVIDER=smtp        # smtp | resend
EMAIL_FROM_NAME=PDFNext
EMAIL_FROM_ADDRESS=no-reply@yourdomain.com
EMAIL_REPLY_TO=support@yourdomain.com
EMAIL_API_KEY=             # required only for resend
EMAIL_WEBHOOK_SECRET=      # HMAC SHA-256 secret for bounce/complaint webhooks

SMTP_HOST=
SMTP_PORT=587
SMTP_ENCRYPTION=starttls
SMTP_USERNAME=
SMTP_PASSWORD=
```

> Never commit or expose `SMTP_PASSWORD`, `EMAIL_API_KEY`, or `EMAIL_WEBHOOK_SECRET` in frontend bundles or API responses.

## Domain Authentication Checklist (DNS)
1. **SPF**: Add a `TXT` record authorizing your SMTP host or Resend (`v=spf1 include:... ~all`).
2. **DKIM**: Publish the provider-supplied DKIM `TXT`/`CNAME` selector records.
3. **DMARC**: Add `_dmarc.yourdomain.com` `TXT` record starting with `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com`, then move to `p=quarantine`/`p=reject` after verifying alignment.
4. **Webhooks**: Point bounce/complaint webhooks to `POST https://yourdomain.com/api/v1/email/webhooks/provider` with HMAC SHA-256 header `x-email-signature`.

## Default Automation Rules
| Rule | Category | Mandatory | Default Delay |
|---|---|---|---|
| Welcome Email | transactional | No | 0 min |
| Email Verification | security | Yes | 0 min |
| Password Reset | security | Yes | 0 min |
| Pro Subscription Activation | billing | Yes | 0 min |
| Payment Receipt & Invoice | billing | Yes | 0 min |
| Payment Failure Notice | billing | Yes | 0 min |
| Subscription Cancellation | billing | Yes | 0 min |
| Renewal Reminder (7d) | billing | No | 0 min |
| Expiration Reminder (3d) | billing | No | 0 min |
| Coupon Claim Confirmation | marketing | No | 0 min |
| Coupon Expiration Reminder (24h) | marketing | No | 0 min |
| Abandoned Checkout (24h) | marketing | No | 1440 min |
| Win-Back Campaign (7d) | marketing | No | 10080 min |

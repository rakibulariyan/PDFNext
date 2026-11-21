# PDFFlow API Specification

Base path: `/api/v1`  
Content type: JSON except streamed/multipart file upload.

## 1. Health
- `GET /health`
Returns application health. A separate readiness endpoint may check DB/Redis availability without exposing credentials or infrastructure internals.

## 2. Tools and guest
- `GET /tools`
- `GET /tools/{slug}`
- `POST /guest/session`
- `GET /usage`

Guest session endpoint sets a high-entropy signed/random token in a Secure, HttpOnly, SameSite cookie. Never return a reusable raw secret in ordinary JSON.

## 3. Uploads and jobs
- `POST /uploads`
- `POST /jobs`
- `GET /jobs/{job_id}`
- `GET /jobs/{job_id}/events`
- `GET /jobs/{job_id}/download`
- `DELETE /jobs/{job_id}`

Upload contract:
- Stream to private temporary storage.
- Enforce request size and per-tool limits.
- Validate file signature, MIME, page count and parser result.
- Use random storage names.
- Return opaque file reference, not storage path.

Job creation:
- Validate tool enabled and server-side mode.
- Validate file references belong to current identity.
- Validate options against tool-specific schema.
- Check quota and concurrency.
- Create job and enqueue safely.
- Handle enqueue/DB failure without orphaned jobs.

Job status response should include:
- id
- tool
- status
- progress or stage
- safe error_code/message when failed
- created_at
- expires_at
Never return local paths or raw converter errors.

## 4. Authentication
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`
- `GET /auth/google/start` and callback, or a vetted OAuth library flow
- `POST /auth/password/forgot`
- `POST /auth/password/reset`

Use server-managed sessions, secure cookie flags, CSRF protection and session rotation. Rate-limit login and reset endpoints.

## 5. Billing
- `GET /plans`
- `POST /billing/subscriptions`
- `GET /billing/subscriptions/current`
- `POST /billing/subscriptions/cancel`
- `GET /billing/payments`
- `POST /webhooks/razorpay`

The server determines plan amount and provider plan ID. Never accept amount from client as authoritative.

Webhook processing:
1. Read raw request body.
2. Verify provider signature.
3. Insert provider/event ID under unique constraint.
4. Return safe success for already-processed duplicate.
5. Process event transactionally.
6. Update subscription/payment/entitlement state.
7. Record processing result.
8. Support retry/reconciliation for failed processing.

## 6. Admin
- `GET /admin/dashboard`
- `GET /admin/users`
- `PATCH /admin/users/{id}`
- `GET /admin/jobs`
- `POST /admin/jobs/{id}/cancel`
- `GET /admin/payments`
- `GET /admin/subscriptions`
- `GET /admin/tools`
- `PATCH /admin/tools/{id}`
- `GET /admin/settings`
- `PATCH /admin/settings`
- `GET /admin/audit-logs`

Every admin endpoint must enforce server-side role/permission checks. All writes are audit logged.

## 7. Error format
Use a consistent response:
{
  "error": {
    "code": "FILE_TOO_LARGE",
    "message": "The selected file exceeds the allowed size."
  }
}

Suggested codes:
- INVALID_FILE
- UNSUPPORTED_FILE
- FILE_TOO_LARGE
- PAGE_LIMIT_EXCEEDED
- PASSWORD_REQUIRED
- INVALID_PASSWORD
- LIMIT_REACHED
- TOOL_DISABLED
- JOB_NOT_FOUND
- JOB_NOT_ACCESSIBLE
- JOB_EXPIRED
- PROCESSING_TIMEOUT
- PROCESSING_FAILED
- PAYMENT_VERIFICATION_FAILED
- SUBSCRIPTION_REQUIRED
- RATE_LIMITED

Do not expose stack traces, filesystem paths, SQL errors or secrets.

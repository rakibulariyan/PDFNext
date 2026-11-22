# PDFFlow Database Design

Database: PostgreSQL  
ORM: SQLAlchemy 2.x  
Migrations: Alembic  
IDs: UUID  
Time: UTC timestamps  
Flexible configuration: JSONB only where appropriate

## 1. MVP tables

### users
- id UUID PK
- name VARCHAR(150) NULL
- email VARCHAR(255) UNIQUE NOT NULL
- password_hash TEXT NULL
- auth_provider VARCHAR(30) NOT NULL
- email_verified_at TIMESTAMPTZ NULL
- role VARCHAR(30) NOT NULL DEFAULT 'user'
- status VARCHAR(20) NOT NULL DEFAULT 'active'
- country CHAR(2) NULL
- created_at, updated_at TIMESTAMPTZ

### guest_sessions
- id UUID PK
- token_hash TEXT UNIQUE NOT NULL
- ip_hash TEXT NULL
- ua_hash TEXT NULL
- first_seen TIMESTAMPTZ NOT NULL
- last_seen TIMESTAMPTZ NOT NULL
- expires_at TIMESTAMPTZ NOT NULL
Do not store the raw guest token.

### plans
- id UUID PK
- code VARCHAR(50) UNIQUE NOT NULL
- name VARCHAR(100) NOT NULL
- amount_minor BIGINT NOT NULL
- currency CHAR(3) NOT NULL
- billing_interval VARCHAR(20) NOT NULL
- provider_plan_id VARCHAR(120) NULL
- entitlements JSONB NOT NULL
- is_active BOOLEAN NOT NULL DEFAULT TRUE
Use integer minor currency units rather than floating-point money.

### subscriptions
- id UUID PK
- user_id UUID FK users NOT NULL
- plan_id UUID FK plans NOT NULL
- provider VARCHAR(30) NOT NULL
- provider_subscription_id VARCHAR(120) UNIQUE NOT NULL
- status VARCHAR(30) NOT NULL
- current_period_start TIMESTAMPTZ NULL
- current_period_end TIMESTAMPTZ NULL
- cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE
- created_at, updated_at TIMESTAMPTZ

### payments
- id UUID PK
- user_id UUID FK users NOT NULL
- subscription_id UUID FK subscriptions NULL
- provider VARCHAR(30) NOT NULL
- provider_payment_id VARCHAR(120) NULL
- provider_order_id VARCHAR(120) NULL
- amount_minor BIGINT NOT NULL
- currency CHAR(3) NOT NULL
- status VARCHAR(30) NOT NULL
- invoice_number VARCHAR(60) NULL
- created_at TIMESTAMPTZ
Use provider-scoped uniqueness for non-null provider IDs.

### webhook_events
- id UUID PK
- provider VARCHAR(30) NOT NULL
- event_id VARCHAR(160) NOT NULL
- event_type VARCHAR(100) NOT NULL
- payload JSONB NOT NULL, access restricted
- processing_status VARCHAR(20) NOT NULL
- received_at TIMESTAMPTZ NOT NULL
- processed_at TIMESTAMPTZ NULL
UNIQUE(provider, event_id).

### tools
- id UUID PK
- slug VARCHAR(100) UNIQUE NOT NULL
- name VARCHAR(150) NOT NULL
- category VARCHAR(80) NOT NULL
- processing_mode VARCHAR(20) NOT NULL
- enabled BOOLEAN NOT NULL DEFAULT TRUE
- max_file_mb INTEGER NOT NULL
- max_files INTEGER NOT NULL
- max_pages INTEGER NULL
- timeout_seconds INTEGER NOT NULL
- seo_title TEXT NULL
- seo_description TEXT NULL
- sort_order INTEGER NOT NULL DEFAULT 0

### jobs
- id UUID PK
- tool_id UUID FK tools NOT NULL
- user_id UUID FK users NULL
- guest_session_id UUID FK guest_sessions NULL
- status VARCHAR(20) NOT NULL
- progress SMALLINT NOT NULL DEFAULT 0
- error_code VARCHAR(100) NULL
- input_bytes BIGINT NOT NULL DEFAULT 0
- output_bytes BIGINT NOT NULL DEFAULT 0
- queue_job_id VARCHAR(160) NULL
- started_at, finished_at, expires_at TIMESTAMPTZ NULL
- created_at TIMESTAMPTZ NOT NULL
CHECK exactly one of user_id and guest_session_id is non-null.
Add CHECK progress BETWEEN 0 AND 100.

### job_files
- id UUID PK
- job_id UUID FK jobs NOT NULL
- role VARCHAR(20) NOT NULL
- storage_path TEXT NOT NULL
- original_name TEXT NULL
- mime_type VARCHAR(100) NOT NULL
- size_bytes BIGINT NOT NULL
- sha256 CHAR(64) NULL
- deleted_at TIMESTAMPTZ NULL

### usage_events
- id UUID PK
- job_id UUID FK jobs NOT NULL
- user_id UUID FK users NULL
- guest_session_id UUID FK guest_sessions NULL
- event_type VARCHAR(30) NOT NULL
- created_at TIMESTAMPTZ NOT NULL
Only record billable usage after successful server-side completion. Make event creation idempotent per job/event type.

### Supporting tables
- login_attempts
- site_settings
- admin_logs
- contact_messages

Add OTP, coupon and workflow tables only when those features enter an approved milestone.

## 2. Indexes
- jobs(user_id, created_at DESC)
- jobs(guest_session_id, created_at DESC)
- jobs(status, created_at)
- jobs(expires_at) WHERE expires_at IS NOT NULL
- subscriptions(user_id, status)
- payments(user_id, created_at DESC)
- webhook_events(provider, event_id) UNIQUE
- job_files(job_id)
- usage_events(user_id, created_at DESC)
- usage_events(guest_session_id, created_at DESC)

## 3. Data integrity
- Use foreign keys and deliberate delete behavior.
- Do not cascade-delete payment/legal records without review.
- Job ownership is exactly one identity.
- Payment provider IDs are unique in provider scope.
- Subscription state and entitlement changes are transactional.
- Webhook processing is idempotent.
- File deletion state must be reconciled with actual storage.
- Use migrations for all schema changes.

## 4. Rolling quota
Count successful billable server jobs in the previous 24 hours for the authenticated user or guest identity. Do not reset counters using cron. Protect concurrent job creation with a transaction/locking strategy or atomic quota reservation to prevent parallel requests bypassing the limit.

## 5. Future Data Requirements — Advanced PDF Text Editing Engine (Planned V2)

*Note: In accordance with project policy, these schema requirements are documented for architectural planning only and must not be implemented until technical feasibility and design approval are finalized.*

### Planned Entity Requirements:
1. **pdf_edit_sessions:**
   - Tracks active editing workflows, associated document file reference, page count, and expiration timestamp.
2. **text_edit_operations:**
   - Records discrete edit operations (page index, original text, replacement text, bounding box coordinates `[x, y, width, height]`).
   - Stores undo/redo state sequence numbers.
3. **font_style_metadata (JSONB):**
   - Stores captured original font attributes: font family, postscript name, font size, font weight, italic/bold flags, color (RGB/HEX/CMYK), character spacing, text matrix transforms, and original text baseline.
4. **font_substitutions:**
   - Logs whether the replacement text required font fallback substitution (e.g. subset font missing glyphs), recording the original font name, fallback font used, and missing character codes.
5. **Storage Constraint:**
   - Do not store raw document text contents or entire PDF stream binaries inside the database. Store references to private temporary file storage paths and minimal operational metadata only.


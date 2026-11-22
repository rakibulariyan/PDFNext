# PDFFlow Development Roadmap

This is a dependency-ordered plan, not a promise that each phase fits a fixed number of calendar days.

## Phase 0 — Foundation
- Inspect repository and toolchain.
- Establish monorepo.
- Initialize Next.js and FastAPI.
- Configure PostgreSQL, Redis, SQLAlchemy and Alembic.
- Add health/readiness checks.
- Establish linting, formatting and tests.
- Document local development.

Exit gate: web, API, database and Redis run locally and checks pass.

## Phase 1 — Design system and browser pipeline
- Brand/design tokens.
- Responsive shell/navigation.
- Homepage and tool directory.
- Reusable tool page.
- File picker/dropzone.
- PDF preview.
- Merge PDF end-to-end.

Exit gate: guest merges multiple PDFs locally and downloads a valid result.

## Phase 2 — Browser tools
- Split/extract.
- Reorder/delete/rotate.
- Watermark.
- JPG/PNG to PDF.
- PDF to JPG.
- Page numbers and metadata.

Exit gate: test fixtures cover normal, malformed, encrypted and boundary documents.

## Phase 3 — Server job pipeline
- Guest session.
- Streamed upload.
- File validation.
- Job records.
- Redis/RQ.
- Worker isolation.
- Status polling/SSE.
- Authorized downloads.
- Cleanup.

Exit gate: worker restart, duplicate enqueue, timeout and cleanup tests pass.

## Phase 4 — Server PDF tools
- Compress.
- Protect.
- Unlock.
- Per-tool limits and concurrency.
- Resource monitoring.

Exit gate: load test within 4 GB RAM and no unauthorized file access.

## Phase 5 — Accounts
- Registration/login.
- Email verification.
- Secure sessions.
- Google OAuth if credentials and callback setup are ready.
- Account page.
- Guest-to-account association with proof of guest cookie ownership.

Exit gate: session rotation, revocation, CSRF and account access tests pass.

## Phase 6 — Billing
- Razorpay monthly plan.
- Checkout.
- Webhook verification/idempotency.
- Subscription state mapping.
- Entitlement service.
- Billing history and cancellation.
- Reconciliation.

Exit gate: sandbox tests for success, failure, duplicate webhook, delayed webhook, cancellation and renewal.

## Phase 7 — Admin
- Admin role/permissions.
- TOTP 2FA.
- Dashboard.
- Users, jobs, tools, billing and settings.
- Audit logs.

Exit gate: permission matrix tests pass; every write is audited.

## Phase 8 — SEO, legal and launch
- Unique tool landing pages.
- Metadata/canonical/sitemap.
- Structured data where valid.
- Privacy, terms, refund and contact pages.
- Analytics with privacy safeguards.
- Sentry/Uptime Kuma.
- Security/load/browser tests.
- Private beta.

## Deferred Post-MVP Roadmap (V1 & V2)

### V1 — Basic Annotation & Overlay Editor
- Basic PDF editor.
- Add text overlays.
- Add images.
- Freehand drawing and shapes.
- Highlight, underline, and strikeout annotations.
- Basic document editing.

### V2 — Advanced PDF Editor (Existing Text Editing Engine)
- Existing text selection and text block detection.
- Original font and style metadata detection (family, size, weight, color, matrix).
- Existing text replacement in content streams.
- Font preservation and transparent fallback substitution.
- Layout-aware text editing with overflow detection.
- Advanced text formatting toolbar.
- Scanned document detection (explaining OCR requirement).
- OCR-based scanned document editing (separate workflow).
- Genuine content removal and cryptographic redaction (no white box overlays).
- Office conversions (Word, Excel, PowerPoint).
- Cloud Drive integrations.


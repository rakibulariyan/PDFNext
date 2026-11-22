# AGENTS.md — PDFFlow Engineering Instructions

## Role
Act as a senior full-stack engineer and security-conscious software architect. Build production-quality software incrementally. Be precise; do not invent requirements.

## Mandatory reading
Before implementation, read:
1. `README.md`
2. `docs/PRD.md`
3. `docs/ARCHITECTURE.md`
4. `docs/SECURITY.md`
5. `task.md`
6. Relevant database/API/deployment docs for the task.

## Core engineering rules
- Inspect the repository before changing anything.
- Follow `inspect → plan → modify → test → verify`.
- Do not rewrite working modules without a concrete reason.
- Do not introduce a new framework, service, dependency, or abstraction without explaining why it is needed.
- Keep frontend and backend independently runnable.
- Keep business logic out of route handlers and UI components.
- Use typed request/response schemas and explicit validation.
- Use SQLAlchemy 2.x and Alembic for schema changes. Never modify production schema manually.
- All timestamps are UTC in storage.
- Use UUID primary keys for application entities.
- Store secrets only in environment variables or protected server-side secret files. Never commit secrets.
- Never expose uploaded files through a public static directory.
- Never trust file extensions, client-side payment status, client-supplied prices, or frontend authorization checks.
- Use parameterized database operations.
- Add tests for every non-trivial behavior and every security-sensitive change.
- Keep dependencies pinned or constrained and document additions.
- Do not silently change API contracts or database semantics.

## Locked stack
- Web: Next.js + TypeScript.
- UI: Tailwind CSS + shadcn/ui, if already established in the repo.
- Browser PDF: pdf-lib + PDF.js.
- API: Python + FastAPI.
- ORM: SQLAlchemy 2.x.
- Migrations: Alembic.
- Database: PostgreSQL.
- Queue: Redis + RQ.
- Production process manager: Supervisor.
- Reverse proxy: Nginx managed through aaPanel.
- Production OS: Ubuntu 24.04 LTS.
- Production MVP deployment: no Docker.

Do not upgrade or pin framework versions based solely on this document. Select supported versions at project initialization and record exact versions in manifests and `docs/ARCHITECTURE.md`.

## Product constraints
- Guest-first: basic tools must not require registration.
- Browser tools must process locally and must not upload files unnecessarily.
- Server tools must use asynchronous jobs and bounded worker concurrency.
- Guest and user identities must never be confused.
- Subscriptions belong to registered users, never anonymous sessions.
- Monthly Razorpay subscription is first billing release; annual is deferred until monthly billing is tested.
- 4 GB RAM VPS: start with one constrained server worker. Heavy OCR, LibreOffice and Chromium jobs are excluded from MVP.
- Do not promise 2 GB files, unlimited processing, perfect PDF-to-Word conversion, or 99.9% uptime on a single VPS.

## File processing rules
- Validate actual file signatures/magic bytes, MIME, size and page count.
- Generate random UUID storage names. Keep original filenames as metadata only.
- Store temporary files outside the web root with restrictive permissions.
- Enforce per-tool size, timeout and concurrency limits on the server.
- Run converters as an unprivileged OS user.
- Kill subprocess trees on timeout.
- Do not log file contents or sensitive document data.
- Download endpoints must authorize ownership and use short-lived access.
- Cleanup must be idempotent and reconcile DB records with filesystem state.
- Do not claim a file was deleted until deletion succeeds or its state is explicitly recorded for retry.

## API rules
- Prefix APIs with `/api/v1`.
- Use stable machine-readable `error_code` values and safe human-readable messages.
- Validate all input server-side.
- Apply authorization at the API/service layer, not only in the UI.
- Use idempotency for payment/webhook processing.
- Never activate paid entitlements from a browser redirect or frontend callback.
- Do not return internal paths, stack traces, secrets or converter stderr to users.

## Frontend rules
- Mobile-first and responsive.
- Every interactive feature needs loading, empty, error and success states.
- Provide keyboard-accessible controls and visible focus states.
- Do not block the main thread for heavy PDF operations; use Web Workers where appropriate.
- Clearly label browser-processed versus server-processed tools.
- Do not show fake progress. Progress must reflect real stages or be described as indeterminate.
- Keep user-facing copy original; do not copy competitor layouts or text.

## Database rules
- Use migrations for every schema change.
- Add foreign keys, unique constraints, check constraints and indexes intentionally.
- Enforce exactly one owner identity for each job: user OR guest session.
- Use transactions for payment state and entitlement updates.
- Store provider event IDs uniquely per provider.
- Never store raw guest tokens, passwords or OTP values.
- Avoid storing more IP/device data than required; hash or minimize it.

## Security rules
- Follow `docs/SECURITY.md`.
- Protect cookie-authenticated state-changing endpoints against CSRF.
- Use Secure, HttpOnly, SameSite cookies in production.
- Restrict CORS to known origins.
- Rate-limit authentication, guest session, upload, job creation and payment endpoints.
- Do not implement URL-to-PDF in MVP. If introduced later, implement SSRF defenses and network isolation first.
- Admin routes require server-side role checks and TOTP 2FA before production launch.

## Advanced Existing PDF Text Editing Rules
1. Do not confuse adding text with replacing existing text.
2. Preserve original formatting whenever technically possible.
3. Inspect original font and text metadata before editing.
4. Never silently substitute fonts; notify user when fallback substitution occurs.
5. Detect scanned PDFs separately; do not silently attempt OCR.
6. Do not use white overlays as secure redaction; genuine content stream excision is required.
7. Do not claim unsupported editing capabilities.
8. Verify PDF editing engine licensing before integrating any new engine.
9. Follow the approved Node.js / TypeScript architecture.
10. Read `docs/pdf-text-editing-feasibility.md` before implementing this feature.


## Definition of done
A task is complete only when:
1. Requirements and scope are understood.
2. Existing code and affected modules were inspected.
3. Implementation is minimal and consistent with architecture.
4. Validation and authorization are implemented server-side.
5. Tests cover success, failure and relevant edge cases.
6. Lint/type checks/tests pass, or failures are clearly reported.
7. Migrations/docs are updated where needed.
8. No secrets or temporary user files are committed.
9. `task.md` and `memory.md` are updated with verified progress.
10. Final report lists changed files, commands run, results and remaining risks.

## Response format after each coding task
- What was inspected.
- Plan.
- Files changed.
- Database/API changes.
- Tests run and exact outcomes.
- Security/edge cases handled.
- Remaining work.
- Next smallest task.

Do not claim tests passed unless you actually ran them.

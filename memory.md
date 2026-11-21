# PDFFlow — Project Memory

## Product
PDFFlow is a guest-first online PDF toolkit. Core product principle: result first, privacy honesty, browser-first processing, affordable server operations and original branding.

## Locked decisions
- VPS: 2 vCPU / 4 GB RAM.
- OS: Ubuntu 24.04 LTS.
- Production deployment: aaPanel + Nginx + Supervisor; no Docker in MVP.
- Frontend: Next.js + TypeScript.
- Backend: FastAPI + Python.
- Database: PostgreSQL.
- ORM: SQLAlchemy 2.x.
- Migrations: Alembic.
- Queue: Redis + RQ.
- Browser processing: pdf-lib + PDF.js.
- Server engines: qpdf, Ghostscript, PyMuPDF, selectively enabled.
- Authentication: guest-first, optional account.
- Payments: Razorpay subscriptions; monthly first, annual later.
- Temporary storage: private local filesystem.
- Monitoring: Sentry + Uptime Kuma.
- DNS/CDN/security: Cloudflare.
- Backups: offsite database/configuration backups.

## Resource constraints
- One constrained server worker initially.
- No heavy OCR, LibreOffice or Chromium processing in MVP.
- No 2 GB upload promise.
- Enforce upload size, page count, timeouts, concurrency and memory limits.
- Browser processing should be used whenever technically appropriate.

## Product rules
- Basic browser tools do not require login.
- Subscription ownership requires a registered user.
- Client-side jobs do not consume server processing quota.
- Only successful billable server jobs count toward usage quota.
- Never trust frontend payment status.
- Files are private and temporary; default guest retention maximum is 60 minutes.
- No URL-to-PDF in MVP.

## Progress log
- [2026-11-21] Initial documentation audit and PRD review completed.
- [2026-11-21] Git repository initialized with production `.gitignore`.
- [2026-11-21] Phase 0 Foundations established:
  - `apps/web`: Next.js 14, TypeScript, Tailwind CSS, shadcn/ui primitives.
  - `apps/api`: FastAPI, Pydantic, SQLAlchemy 2.x, Alembic, PostgreSQL driver (`psycopg`), Redis/RQ.
  - Verified backend: `pytest tests/test_health.py` (2 passed).
- [2026-11-21] Phase 1 Design System & Browser Merge Pipeline established:
  - Design tokens with precision slate-cobalt palette.
  - Responsive navigation and footer with zero-upload indicators.
  - Homepage with categorized directory of 11 tools.
  - Client-side `MergePdfTool` using `pdf-lib` fully operational with local memory processing.
- [2026-11-21] Phase 2 Browser Tools Suite completed:
  - Built `SplitPdfTool`: Range parser, page subset extraction.
  - Built `OrganizePagesTool`: Visual page thumbnail grid, rotation (90° / 180° / 270°), reordering, deletion.
  - Built `WatermarkPdfTool`: Embedded vector watermark stamping, customizable opacity, rotation, and color.
  - Built `ImageToPdfTool`: Multi-image conversion with auto-fit and standard A4 portrait/landscape options.
  - Built `PdfToImageTool`: Browser-based canvas rendering via PDF.js to high-resolution JPEG (2x scale).
  - Built `PageNumbersTool`: Dynamic page numbering with configurable placement, formats, and fonts.
  - Built `EditMetadataTool`: Real-time inspection and updating of PDF Title, Author, Subject, Keywords, Creator, and Producer.
  - Created test fixtures in `apps/web/tests/fixtures/` covering valid, multi-page, rotated, malformed/truncated, and non-PDF files.
  - Executed `npm run test:engines`: 9/9 acceptance tests passed.
  - Executed `npm run typecheck` and `npm run build`: 16 static pages generated successfully with zero errors.

# Current Task

## Project phase
Phase 2 — Browser tools completed.

## Status
- [x] Phase 0 — Repository and application foundations:
  - [x] Git repository initialized with comprehensive `.gitignore`.
  - [x] `apps/web`: Next.js 14 + TypeScript + Tailwind CSS + shadcn/ui.
  - [x] `apps/api`: FastAPI + Pydantic + SQLAlchemy 2.x + Alembic + Redis/RQ.
  - [x] Health routes: `/health` in web and `/health` + `/api/v1/health` in FastAPI.
  - [x] Backend tests executed: `pytest` passed (2/2).
  - [x] Frontend checks executed: `tsc --noEmit` passed, `next build` passed.
  - [x] Safe environment configuration templates (`.env.example`) added.
- [x] Phase 1 — Design system and browser pipeline:
  - [x] Three-layer design tokens and CSS variables established (`globals.css`).
  - [x] Responsive layout shell (`Navbar`, `Footer`).
  - [x] Homepage with hero, value propositions, and tools directory categorizing browser vs server engines.
  - [x] Accessible file upload `Dropzone` with drag-and-drop, MIME validation, and size constraints.
  - [x] Dynamic tool wrapper route (`/tools/[slug]`).
  - [x] Merge PDF tool (`MergePdfTool.tsx`).
- [x] Phase 2 — Browser tools (Full Client-Side Suite):
  - [x] Split PDF (`SplitPdfTool.tsx`): custom page ranges (e.g. `1-3, 5`), syntax validation, and sub-document extraction.
  - [x] Organize Pages (`OrganizePagesTool.tsx`): visual card grid, 90° clockwise/counter-clockwise rotation, page reordering, page deletion, and multi-page batch rotation.
  - [x] Watermark PDF (`WatermarkPdfTool.tsx`): text stamping, color palettes, opacity slider, rotation angle (45°, 90°, etc.), and centered positioning.
  - [x] JPG/PNG to PDF (`ImageToPdfTool.tsx`): multi-image conversion, image sequencing, page dimension fitting (fit to image, portrait A4, landscape A4).
  - [x] PDF to JPG (`PdfToImageTool.tsx`): high-resolution canvas rendering (2x viewport scaling), white canvas background fill, and individual/batch image download.
  - [x] Page Numbers (`PageNumbersTool.tsx`): standard ISO formats ("Page X of Y", "X / Y", etc.), positional placements (bottom-center, bottom-right, etc.), and font sizing.
  - [x] Edit Metadata (`EditMetadataTool.tsx`): view and modify Title, Author, Subject, Keywords, Creator, and Producer.
  - [x] Fixture Suite & Engine Tests: created standard fixtures in `apps/web/tests/fixtures/` and verified all 9 acceptance test scenarios (valid 1-page, multi-page, rotation, merge, split, watermark, page numbers, metadata, malformed/truncated rejection, and non-PDF rejection).

## Next Milestone
Phase 3 — Server Job Pipeline:
- Guest session issuance (`POST /api/v1/guest/session`) with SHA-256 token hashing and secure cookie flags.
- Streamed/chunked file upload (`POST /api/v1/uploads`) to private temporary storage outside the web root (`storage/tmp`).
- Job records in PostgreSQL (`jobs`, `job_files`, `guest_sessions`).
- Redis queue and RQ worker infrastructure.
- Worker process isolation, timeouts, and automated 60-minute file cleanup.
- Job status polling (`GET /api/v1/jobs/{job_id}`) and authorized tokenized downloads.

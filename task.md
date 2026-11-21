# Current Task

## Project phase
Phase 1 — Design system and browser pipeline.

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
  - [x] End-to-end client-side `MergePdfTool` using `pdf-lib`:
    - Local file reading via `ArrayBuffer` without network upload.
    - Document reordering (up/down) and deletion controls.
    - Page count and file size display.
    - Multi-document merge into single PDF.
    - Object URL blob generation and secure browser download.

## Next Milestone
Phase 2 — Browser tools:
- Split / extract pages.
- Reorder / delete / rotate pages.
- Watermark text/image.
- JPG/PNG to PDF.
- PDF to JPG.
- Page numbers.
- Edit metadata.

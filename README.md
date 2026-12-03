# PDFNext — Engineering Documentation Pack

This repository is the source of truth for building PDFNext (formerly PDFFlow). Read `AGENTS.md` first, then `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/BRANDING.md`, `docs/SEO.md`, and the current task in `task.md`.

## Locked product decisions

- Product: PDFNext, an all-in-one online PDF productivity platform ("Your Documents. Smarter. Faster.").
- VPS: 2 vCPU / 4 GB RAM.
- Deployment: Ubuntu 24.04 + aaPanel + Nginx + Supervisor; no Docker in production MVP.
- Frontend: Next.js + TypeScript.
- Backend: Python + FastAPI.
- Database: PostgreSQL.
- ORM/migrations: SQLAlchemy 2.x + Alembic.
- Queue: Redis + RQ.
- Browser PDF processing: `pdf-lib` + `PDF.js` (Merge, Split, Organize, Watermark, Page Numbers, Edit Metadata, Edit/Redact PDF, PDF to JPG/PNG, PNG/JPG to PDF).
- Server PDF & conversion processing:
  - Core PDF security/repair/compression: `pypdf`, `pypdfium2`, `qpdf`
  - Document & spreadsheet conversions: `pdfplumber`, `python-docx`, `python-pptx`, `openpyxl`, `reportlab`, `xhtml2pdf`, `Pillow`, plus `LibreOffice` headless (`writer`/`calc`/`impress`) for high-fidelity Office rendering
  - HTML to PDF: Headless `Chromium` (with `xhtml2pdf` fallback) + SSRF-safe URL validation
  - OCR PDF (Free Standard & Pro Advanced tiers): `OCRmyPDF` + `Tesseract OCR` + `unpaper` + `Pillow` preprocessing
- Authentication: guest-first; optional registered account.
- Payments: Razorpay subscriptions; monthly first, annual later.
- Storage: private local filesystem for temporary files; offsite backups for database/configuration.

## Production System Packages (Ubuntu 24.04 LTS)

Install the required OS binaries on the production VPS (see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the full guide):

```bash
sudo apt-get update && sudo apt-get install -y \
  qpdf \
  tesseract-ocr tesseract-ocr-eng ocrmypdf unpaper \
  libreoffice-writer libreoffice-calc libreoffice-impress \
  chromium fonts-liberation fonts-dejavu-core
```

## Documentation map

| File | Purpose |
|---|---|
| `AGENTS.md` | Mandatory coding-agent rules |
| `task.md` | Current task and acceptance checklist |
| `memory.md` | Durable implementation decisions and progress |
| `docs/PRD.md` | Product requirements and MVP scope |
| `docs/ARCHITECTURE.md` | System boundaries and runtime design |
| `docs/DATABASE.md` | Data model, constraints and migrations |
| `docs/API_SPECIFICATION.md` | API contracts and error conventions |
| `docs/SECURITY.md` | Security and privacy requirements |
| `docs/DEPLOYMENT.md` | aaPanel production deployment |
| `docs/DEVELOPMENT_ROADMAP.md` | Milestones and release gates |
| `docs/TESTING.md` | Test strategy and acceptance criteria |
| `docs/SEO.md` | Technical SEO architecture, metadata, sitemap, and GSC setup |
| `docs/BRANDING.md` | PDFNext brand identity, colors, and SVG logo system |
| `docs/DECISIONS.md` | Rebranding and SEO architecture decisions |
| `docs/pdf-text-editing-feasibility.md` | Feasibility analysis for in-place PDF text editing engine |
| `docs/decisions/ADR-001-architecture.md` | Architecture decision record |

## Working rule

Do not implement the whole platform in one prompt. Work one milestone or one small task at a time. Inspect the existing repository before editing. Preserve working code and existing conventions. Run relevant tests and report exact results.

# PDFFlow — Vibe Coding Documentation Pack

This repository is the source of truth for building PDFFlow. Read `AGENTS.md` first, then `docs/PRD.md`, `docs/ARCHITECTURE.md`, and the current task in `task.md`.

## Locked product decisions

- Product: PDFFlow, an online PDF toolkit.
- VPS: 2 vCPU / 4 GB RAM.
- Deployment: Ubuntu 24.04 + aaPanel + Nginx + Supervisor; no Docker in production MVP.
- Frontend: Next.js + TypeScript.
- Backend: Python + FastAPI.
- Database: PostgreSQL.
- ORM/migrations: SQLAlchemy 2.x + Alembic.
- Queue: Redis + RQ.
- Browser PDF processing: pdf-lib + PDF.js.
- Server PDF processing: qpdf, Ghostscript, PyMuPDF as needed.
- Authentication: guest-first; optional registered account.
- Payments: Razorpay subscriptions; monthly first, annual later.
- Storage: private local filesystem for temporary files; offsite backups for database/configuration.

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
| `docs/pdf-text-editing-feasibility.md` | Feasibility analysis for in-place PDF text editing engine |
| `docs/decisions/ADR-001-architecture.md` | Architecture decision record |

## Working rule

Do not implement the whole platform in one prompt. Work one milestone or one small task at a time. Inspect the existing repository before editing. Preserve working code and existing conventions. Run relevant tests and report exact results.

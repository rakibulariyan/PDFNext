# ADR-001: PDFFlow MVP Architecture

Status: Accepted  
Date: 2026-11-21

## Context
PDFFlow is being developed by a solo developer and must support a guest-first PDF toolkit with browser and server processing. Initial production infrastructure is limited to 2 vCPU / 4 GB RAM.

## Decision
- Next.js + TypeScript frontend.
- FastAPI backend.
- PostgreSQL persistence.
- SQLAlchemy 2.x + Alembic.
- Redis + RQ background jobs.
- pdf-lib + PDF.js for browser tools.
- qpdf, Ghostscript and PyMuPDF selectively for server tools.
- aaPanel + Nginx + Supervisor on Ubuntu 24.04.
- No Docker in production MVP.
- Guest-first optional authentication.
- Razorpay monthly subscription first.

## Consequences
Positive:
- Clear frontend/backend separation.
- Browser processing reduces server cost and file exposure.
- Python ecosystem supports PDF processing.
- PostgreSQL provides durable application state.
- RQ is simpler than a heavier task orchestration platform.

Trade-offs:
- Two application runtimes increase operational complexity.
- Single VPS is a single point of failure.
- 4 GB RAM restricts server processing concurrency.
- aaPanel-managed host deployment requires careful configuration and backups.
- Subscription billing requires webhook reconciliation and support procedures.

## Deferred
OCR, LibreOffice, Chromium, URL-to-PDF, large files, multiple workers, object storage for active files and Docker production deployment.

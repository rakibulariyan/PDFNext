# PDFFlow System Architecture

## 1. Architecture summary
Use a monorepo containing two deployable applications:
- `apps/web`: Next.js frontend.
- `apps/api`: FastAPI backend and workers.

Shared packages may contain generated API types and static tool configuration. Avoid creating shared abstractions until repeated use justifies them.

## 2. Runtime components

### Web
- Next.js + TypeScript.
- SEO pages rendered using suitable server rendering/static generation.
- Browser processing via pdf-lib and PDF.js.
- Web Workers for expensive browser operations.
- Calls backend APIs for guest sessions, server jobs, accounts and billing.

### API
- FastAPI.
- Pydantic request/response schemas.
- SQLAlchemy 2.x.
- PostgreSQL.
- Redis + RQ.
- Service layer separates business logic from routes.
- Repository/data-access layer isolates database operations.

### Workers
- RQ worker initially constrained to one concurrent heavy job.
- Separate queues may be introduced for light/heavy work, but do not run resource-heavy parallel jobs on 4 GB RAM.
- Worker validates job ownership/state before processing.
- Worker uses a temporary working directory and cleans it in `finally` plus scheduled cleanup.

## 3. Data flow
Browser-only job:
Browser file selection → local validation → pdf-lib operation → preview/download. No backend upload.

Server job:
Browser → Nginx → FastAPI streamed upload → private storage → PostgreSQL job row → Redis queue → RQ worker → output storage → job status → authorized download → cleanup.

## 4. Deployment topology
- Ubuntu 24.04 LTS.
- aaPanel manages Nginx/site and server administration.
- Nginx public ports 80/443.
- Next.js listens on 127.0.0.1:3000.
- FastAPI listens on 127.0.0.1:8000.
- PostgreSQL and Redis bind to localhost or Unix sockets.
- Supervisor manages Next.js, API, worker and cleanup processes.
- Temporary files live under `/var/lib/pdfflow`, outside web root.
- Environment files live under `/etc/pdfflow`, restricted permissions.

## 5. Resource strategy for 2 vCPU / 4 GB RAM
- Browser-first processing.
- One constrained server worker at launch.
- Do not enable OCR, LibreOffice or Chromium in MVP.
- Limit upload size and PDF page count.
- Use streamed/chunked uploads; do not load entire large uploads into API memory.
- Configure subprocess timeouts and memory/process limits.
- Monitor RAM, swap, disk, CPU and queue depth.
- Disable a tool automatically or manually when resource thresholds are exceeded.

## 6. Job state machine
Allowed states:
- queued
- processing
- completed
- failed
- cancelled
- expired

Only backend services/workers may change job state. Use conditional updates/transactions to prevent invalid transitions and duplicate execution.

## 7. Tool configuration
Store operational configuration in the `tools` table:
- slug
- processing mode
- enabled
- max file size
- max files
- max pages
- timeout
- concurrency class
- SEO fields

Code still owns the processor implementation. Admin configuration must not be able to execute arbitrary commands or supply arbitrary filesystem paths.

## 8. Authentication model
- Guest identity: high-entropy random token in Secure, HttpOnly, SameSite cookie; store only token hash server-side.
- Registered identity: server-managed session with rotation and revocation.
- Guest and user ownership must be explicit.
- A job must have exactly one owner identity.
- Subscription entitlement belongs to a registered user only.

## 9. Observability
Track:
- API latency and error rate.
- Queue depth and job age.
- Job success/failure by tool.
- Processing duration.
- CPU/RAM/disk.
- Cleanup failures.
- Payment webhook failures.
Do not log document contents, passwords, raw tokens or payment secrets.

## 10. Advanced Existing PDF Text Editing Feasibility & Technical Architecture

### 10.1 Technical Feasibility & Library Assessment
Genuine existing PDF text editing requires replacing text within low-level PDF content streams while preserving font dictionaries, character encodings, and layout geometry.

Critical technical distinctions:
1. **PDF.js is a renderer, not a writer:** `pdfjs-dist` excels at rendering pages onto HTML5 canvas and extracting text layout bounding boxes via `getTextContent()`. However, PDF.js cannot mutate or serialize PDF content streams. Furthermore, its text layer does not provide low-level font program binaries or character spacing instructions.
2. **pdf-lib does not support in-place text replacement:** While `pdf-lib` is an excellent library for assembly, merging, stamping watermarks, and adding annotations, it cannot search, parse, or replace arbitrary existing text in content streams. Using `page.drawText()` naively places an opaque string over existing text, which leaves the original text underneath, duplicates searchable text, and fails security redaction.
3. **qpdf Role:** `qpdf` is utilized for low-level structural linearization, object stream decompression, and encryption/decryption inspection, but does not provide high-level font subset re-encoding or text reflow logic.
4. **Feasibility Reference:** Detailed engine evaluations, subset font dilemmas, and proof-of-concept requirements are documented in `docs/pdf-text-editing-feasibility.md`.

### 10.2 Architectural Implementation Strategy (TypeScript Stack)
To maintain the approved Node.js / TypeScript architecture without introducing unauthorized commercial dependencies or heavy unvetted C++ addons:
- **Client (Next.js):** PDF.js renders high-resolution pages and an interactive selection layer with bounding box overlays. The user edits text in a focused floating toolbar.
- **Server (NestJS / Node.js Worker):** Operates on decompressed content stream tokens, locates exact text operators (`Tj`/`TJ`), excises original glyph streams, checks glyph availability in the font table (via `fontkit`), and injects replacement text with identical baseline coordinates.
- **Font Subsetting & Fallbacks:** If the replacement text contains characters absent from an embedded subset font, the engine falls back to a compatible open-source font and notifies the user with a transparent substitution warning.
- **Scanned Document Detection:** Pages with image-only payloads are detected and routed with explicit notifications that OCR is required rather than direct text editing.


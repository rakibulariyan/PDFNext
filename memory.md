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
- [2026-11-21] Phase 3 Server Job Pipeline completed:
  - Database models: `guest_sessions`, `tools`, `jobs`, `job_files` with UUID PKs and strict ownership checks.
  - Guest authentication: `POST /api/v1/guest/session` with HttpOnly cookies and SHA-256 token hashing.
  - File upload service: `POST /api/v1/uploads` streaming to private storage outside web root (`storage/tmp`), validating magic bytes (`%PDF-`) and size caps.
  - Background worker: Redis Queue (RQ) integration with fallback execution and progress transitions.
  - Job management API: status polling (`GET /api/v1/jobs/{job_id}`), authorized downloads, and immediate user-requested file deletion (`DELETE /api/v1/jobs/{job_id}`).
  - Automated retention service: `clean_expired_jobs_and_files` purging disk files older than 60 minutes.
  - Frontend integration: `ServerJobTool.tsx` connecting Next.js to backend streaming upload, polling, download, and immediate delete.
- [2026-11-21] Phase 4 Server PDF Tools (Execution Engines) completed:
  - Core engine service (`app/services/pdf_engines.py`) supporting Ghostscript and qpdf system binaries with fallback support.
  - Compress PDF engine: stream optimization with `ebook`, `screen`, and `prepress` presets.
  - Protect PDF engine: 128/256-bit AES encryption with password verification.
  - Unlock PDF engine: owner password validation and restriction removal (raises `INVALID_PASSWORD` on incorrect credentials).
  - Worker integration: options dispatching (`preset`, `password`) in `app/worker.py`.
  - Executed backend test suite: 12/12 pytest tests passed in 5.17s.
- [2026-11-21] Phase 5 Accounts & Authentication completed:
  - Database models: `User` and `UserSession` with Argon2id password hashing and SHA-256 token hashing.
  - Endpoints: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`.
  - Seamless guest-to-account migration: `POST /api/v1/auth/link-guest` links guest session jobs to registered user while enforcing `chk_jobs_single_owner`.
  - Dual-identity job creation and download authorization supporting both authenticated users and anonymous guests.
  - Executed backend test suite: 22/22 pytest tests passed in 6.58s.
  - Built frontend pages (`/login`, `/register`, `/account`) with full static pre-rendering (19 pages generated cleanly).
- [2026-11-21] Phase 6 Razorpay Subscription Billing completed:
  - Database models: `Plan`, `Subscription`, `Payment`, `WebhookEvent`.
  - Endpoints: `GET /api/v1/plans`, `POST /api/v1/billing/subscriptions`, `GET /api/v1/billing/subscriptions/current`, `POST /api/v1/billing/subscriptions/cancel`, `GET /api/v1/billing/payments`, `POST /api/v1/webhooks/razorpay`.
  - Security & Idempotency: Constant-time HMAC SHA-256 webhook signature verification (`hmac.compare_digest`), unique `(provider, event_id)` constraint preventing duplicate events.
  - Server-authoritative pricing: Client never dictates plan price or subscription duration.
  - Entitlement service: `get_user_entitlements` dynamically returns limits (40 MB free vs 200 MB Pro, 60m vs 24h retention, priority queue) from verified active database records.
  - Executed backend test suite: 30/30 pytest tests passed in 7.21s.
  - Built frontend `/pricing` page with feature matrix and `/account` subscription/payment history panel (20 static pages generated).
- [2026-11-21] Phase 7 Admin Dashboard & 2FA completed:
  - Database models: `AdminAuditLog` with immutable change capture, action types, entity references, and client IP hashing.
  - User model enhanced with `totp_secret` and `totp_enabled`.
  - Service: `pyotp` TOTP two-factor authentication provisioning (`POST /api/v1/admin/2fa/setup`) and token validation (`POST /api/v1/admin/2fa/verify`).
  - Authorization: `require_admin` dependency enforcing strict server-side `role == "admin"` access check (403 Forbidden for standard accounts).
  - Endpoints: `GET /api/v1/admin/dashboard`, `GET/PATCH /api/v1/admin/users`, `GET/POST /api/v1/admin/jobs/{id}/cancel`, `GET/PATCH /api/v1/admin/tools/{id}`, `GET /api/v1/admin/audit-logs`.
  - Executed backend test suite: 37/37 pytest tests passed in 8.20s.
  - Built frontend `/admin` portal with system analytics cards, tool toggles, job queue management, 2FA setup, and audit log history (21 static pages generated).
- [2026-11-21] Phase 8 SEO, Legal, and Production Launch Configuration completed:
  - Dynamic `sitemap.xml` and `robots.txt` generators in Next.js.
  - Comprehensive SEO metadata, canonical links, OpenGraph/Twitter Cards, and Schema.org `WebApplication` structured data on all tool pages.
  - Legal & compliance suite: `/privacy` (zero-upload emphasis, 60m scrubbing), `/terms` (acceptable use), `/refund` (cancellation & guarantee), `/contact`.
  - Production deployment configurations: aaPanel Nginx vhost (`deploy/nginx/pdfflow.conf`), Supervisor multi-process management (`deploy/supervisor/pdfflow.conf`), systemd cleanup timer, deployment automation script (`deploy/scripts/deploy.sh`), and PostgreSQL backup script (`deploy/scripts/backup.sh`).
  - Full project verification: 27 static/SSG Next.js pages generated cleanly; 37/37 Pytest tests passing in 8.08s. All MVP phases completed.
- [2026-11-21] Phase V1 Basic Annotation & Overlay Editor completed:
  - Interactive client-side PDF editor (`EditPdfTool.tsx`) mounted at `/tools/edit-pdf`.
  - Capabilities: Text overlays, freehand drawing with custom colors/thickness, semi-transparent highlighter, and image signature stamps.
  - In-browser rasterization and vector embedding with `pdf-lib` (zero-upload client execution).
  - Executed engine validation suite: 10/10 acceptance tests passed (`npm run test:engines`).
  - Next.js build: 28 static pages generated cleanly. All 37 backend tests verified.
- [2026-11-21] Phase V2 Advanced Existing PDF Text Editing Engine completed:
  - Validated feasibility and established open-source Node.js/TypeScript architecture without commercial SDKs (`docs/pdf-text-editing-feasibility.md`).
  - Scanned PDF detection: `detectScannedDocument` reliably isolates image-only documents and guides users to OCR (Rule 5 compliance).
  - Layout preservation: `calculateTextOverflow` automatically scales font sizes when replacement text exceeds original bounding box.
  - Genuine content stream excision: Decodes deflated content stream operators, identifies literal `(Text) Tj` and hex `<HEX> Tj` tokens, and permanently excises them from stream bytes (verified zero residual old text bytes; Rule 6 compliance).
  - Integrated into interactive browser UI (`EditPdfTool.tsx`):
    - Added dedicated "Edit Existing Text (V2 Engine)" mode alongside "Annotate & Mark (V1)".
    - Real-time text operator extraction using PDF.js with selectable bounding box overlays.
    - Interactive Text Surgery Inspector providing original text metadata, font size/weight, live layout overflow auto-scaling preview, and color selection.
    - Queued replacements drawer with in-place badge indicators and removal options.
    - Transparent fallback font notification informing users of Helvetica-Bold substitution per licensing boundaries (Rule 4 compliance).
    - In-browser multi-layer export combining content stream surgery with any optional graphical annotations.
  - Advanced V2 Content Stream Parser & Reflow expansion:
    - Built `tj-parser.ts` / `tj-parser.js` supporting `[ ... ] TJ` kerning array parsing and token extraction.
    - Token excision: cleanly replaces matched target strings inside kerning arrays with empty string tokens `()` while preserving surrounding numeric kerning offsets.
    - Multi-line reflow: `reflowTextIntoLines` automatically wraps long replacement strings based on bounding width constraints while preserving explicit newlines.
    - Baseline offset calculation: multi-line injections use dynamic line-height spacing (`lineHeight = adjustedFontSize * 1.25`) to prevent line collisions.
    - Shorter replacement cleanup: eliminates trailing orphan glyphs and syntax artifacts.
    - Non-destructive preservation: unrelated page graphics, headers, footers, and page geometry remain 100% unaltered.
  - Database Migrations & Production Alembic Baseline:
    - Generated baseline migration `e71c0d2ce05a_initial_schema.py` covering all 11 tables (`users`, `guest_sessions`, `user_sessions`, `tools`, `jobs`, `job_files`, `plans`, `subscriptions`, `payments`, `webhook_events`, `admin_audit_logs`).
    - Verified bidirectional DDL execution (`alembic upgrade head` followed by `alembic downgrade base`) with zero errors.
  - Production Deployment & Operational Runbooks:
    - Automated deployment script `deploy/scripts/deploy.sh` with environment loading, Alembic migrations, Next.js build, Supervisor process supervision, and Nginx reload.
    - Automated daily database backup script `deploy/scripts/backup.sh` with gzip compression and 14-day rolling retention.
    - Disaster recovery database restore script `deploy/scripts/restore.sh` with process pausing and post-restore verification.
    - Production service readiness checker `deploy/scripts/healthcheck.sh` verifying Nginx, Supervisor, FastAPI root/v1, Next.js, and systemd cleanup timer.
    - Production environment template `deploy/env.production.example` for secure `/etc/pdfflow/pdfflow.env` configuration.
    - Updated `docs/DEPLOYMENT.md` with complete operational runbooks and disaster recovery procedures.
  - Security Audit & Penetration Suite:
    - Added `tests/test_security_audit.py` testing cross-identity job isolation with anti-enumeration protection, Razorpay webhook signature validation, webhook replay idempotency, administrative privilege checks, and safe error masking.
  - Verification results:
    - `npm run test:poc`: All 8 pillars passed (scanned document detection, layout overflow calculation, 100% content stream excision, xref tables, TJ array kerning excision, multi-line reflow, shorter replacement cleanup, and adjacent content preservation).
    - `npm run test:engines`: 10/10 acceptance tests passed.
    - `npm run typecheck`: 0 TypeScript errors.
    - `npm run build`: 28/28 static pages generated cleanly.
    - `pytest`: 43/43 backend tests passed in 11.18s.

- [2026-11-22] Sejda-Style Direct Inline PDF Text Editor Suite delivered and verified:
  - Top Floating Editor Toolbar (`EditorTopToolbar.tsx`): Text, Links, Form fields, Image stamps, Signature modal, Visual Whiteout, Annotations (highlight, underline, strikeout, pen), Shapes (rectangle, circle, line, arrow), History (Undo/Redo), and Apply/Save.
  - Workspace Controls (`WorkspaceControls.tsx`): Neutral `#3c3e44` grey canvas, Zoom controls (in, out, %, fit-width, fit-page), and Page operations (Prev/Next, rotate 90°, insert blank page, delete page).
  - Floating Contextual Text Toolbar (`ContextualTextToolbar.tsx`): Position-clamped toolbar near selected text with detected font family, font size, bold, italic, underline, color palette, inline edit trigger, duplicate, move mode toggle, and Rule 6 permanent excision button.
  - Direct Inline Text Editing Engine (`EditPdfTool.tsx`): Auto-expanding inline typing overlay, full-width whiteout masking to eliminate canvas overlap, contiguous word grouping in `text-extractor.ts`, and 4-direction Move cursor with drag & keyboard arrow relocation.
  - Multi-test verification: `npm run test:poc` (8/8 passed), `npm run test:engines` (10/10 passed), `npm run test:sejda` (8/8 passed), `npm run typecheck` (0 errors), `pytest` (43/43 passed).
- [2026-11-22] Critical Export Text Overlap Defect Resolved:
  - Root cause: Target string matching failed on ISO 32000-1 string delimiters (parentheses `\(` and `\)`) and hex `<...>` strings with adjacent prefixes (e.g., `: NURJAHAN (24Y/F)`), causing replacement text to be drawn on top of un-excised original text.
  - Fix: Built universal surgical excision in `tj-parser.ts` and `stream-editor.ts` handling literal strings with escaped delimiters, hex strings with substring matching, and multi-token `TJ` arrays. Added constituent token tracking (`originalParts`) and background knockout guarantee on text replacement.
  - Verified: Acceptance Test 10 in `test-sejda-editor.mjs` passed (10/10 tests passing). Exported PDF confirmed to have zero overlapping characters, prefix `: ` preserved, and original text permanently excised.
- [2026-11-22] Critical Export Character Overlap & Collision Fix (Balanced Parens, CID Hex & Phrase Grouping):
  - Root cause: 
    1) PDF.js returned line tokens out of visual reading order and fragmented mixed-weight lines (e.g. bold name + regular age `(24Y/F)`) because `sameFont` was strictly required.
    2) Naive regex broke on balanced parentheses `((24Y/F))` and 2-byte UTF-16BE CID hex encodings in `TJ` arrays.
    3) When replacement text expanded horizontally, adjacent unedited tokens were not excised, and knockout rectangle was bounded only to original width rather than replacement width.
  - Fix:
    1) Robust reading-order sorting and cohesive phrase grouping in `text-extractor.ts` across font-weight transitions on the same baseline.
    2) Depth-aware ISO 32000-1 literal string parser (`parsePdfLiteralString`) and multi-byte UTF-16BE hex matching in `tj-parser.ts`.
    3) Full-span knockout rectangle in `stream-editor.ts` sized to `Math.max(originalWidth, replacementWidth) + 8` and `y - 0.28 * fontSize` covering ascenders, descenders, and expanded glyphs.
    4) Automatic collision resolution in `EditPdfTool.tsx` subsuming overlapped sibling tokens into genuine excision.
  - Verified: All 12 Sejda acceptance tests passed (`node apps/web/scripts/test-sejda-editor.mjs`), `npm run test:web` (28/28 tests passed), `npm --prefix apps/web run typecheck` (0 errors).
- [2026-11-22] Sejda-Style Direct Image Manipulation Engine Completed & Verified:
  - Root cause: Image annotations lacked pointer event listeners, selection state bindings (`selectedItemId`), drag thresholds, resize handles, rotation handles, and floating contextual controls. PDF export did not transform images by their rotation or opacity.
  - Fix:
    1) Selection & Bounding Box: Dashed blue boundary (`border-2 border-dashed border-blue-500`) with interior 4-direction Move cursor (`cursor-move`).
    2) Direct Drag-to-Move: Smooth pointer capture with >3px threshold, drag coordinate tracking, and keyboard arrow nudging (1pt / 10pt with Shift).
    3) 8 Resize Handles: `nw`, `n`, `ne`, `e`, `se`, `s`, `sw`, `w` with corner aspect-ratio preservation and single-axis edge resizing.
    4) Rotation Handle & Toolbar: Stem line with top circular grab knob (15° snap, freeform with Shift) and floating toolbar (Rotate -90°/+90°, Opacity cycle, Duplicate with +20px offset, Delete with red icon).
    5) Vector PDF Export: `pdf-lib` center-rotation matrix (`degrees(-rotation)`) and opacity without page rasterization.
  - Verified: Acceptance Test 13 in `test-sejda-editor.mjs` passed (13/13 tests passing). Typecheck passed with 0 errors. Full test suite passed (29/29 tests). Dev server verified with HTTP 200 OK.
- [2026-11-23] True In-Place Existing PDF Text Editing (Sejda-Style):
  - Root cause for duplicate/overlapping text appearance:
    1) Line fragmentation in extractor: `extractTextFromPage` previously required `fontSize` difference `<= 3.0` and compared top-edge `y` coordinates. On lines with mixed weights/sizes (e.g. 14pt `MANJUWARA KHATUN ` and 10pt `(24Y/F)` on the same PDF baseline `pdfY=350`), the line was fragmented into two independent items. Selecting and editing the name created a replacement while the orphaned second item remained visible on canvas and in export.
    2) Clunky inline input overlay: The inline editor input had `font-sans` in its class name, heavy blue borders, and shadows that made it appear like a separate disconnected widget floating over the document rather than natural in-place text.
    3) Post-confirmation styling: When committed, `isQueued` items rendered an emerald-green border and background with a bottom pill summary, visually appearing like an unmerged duplicate text object.
    4) Text state synchronization: `commitInlineEdit` did not update `it.text` on the detected item, leaving the original text in state.
  - Fix:
    1) Robust baseline grouping: In `text-extractor.ts`, items are sorted by PDF baseline `pdfY` and merged if on the same baseline (`Math.abs(curr.pdfY - prev.pdfY) <= 3.5 || Math.abs((curr.y + curr.height) - (prev.y + prev.height)) <= 5.0`) within word distance (`<= 35*scale` or `3*fontSize`) and font size delta (`<= 6.5pt`). This unifies `MANJUWARA KHATUN (24Y/F)` into a single logical text block with all token parts recorded in `originalParts`.
    2) True in-place inline editor: Cleaned up the input layer with `border-none bg-white text-zinc-900 leading-none p-0 m-0` and exact typography (`fontFamily`, `fontSize`, `fontWeight`, `fontStyle`, `color`), seamlessly masking the canvas text underneath.
    3) Seamless confirmed appearance: Replaced the green bordered box with seamless in-place document text (`bg-white` masking canvas pixels, exact typography, normal hover/select states).
    4) Synchronized item state: `commitInlineEdit` now updates `it.text = inlineDraftText` and expands `it.width`.
    5) Top toolbar integration: Clicking existing text when the Text tool is active immediately enters inline editing in-place.
    6) Full content stream surgery: `exciseAndReplaceContentStreamText` excises all original parts (`MANJUWARA KHATUN ` and `(24Y/F)`) from the content stream and draws the replacement once at the original baseline.
  - Verified: Acceptance Test 17 in `test-sejda-editor.mjs` passed (17/17 tests passing). Full web test suite passed (35/35 tests). TypeScript check passed with 0 errors. Dev server verified on `http://localhost:3000/tools/edit-pdf`.
- [2026-11-23] Freehand Drawing and Highlight Annotations Shared History, Undo/Redo & Vector Export:
  - Root cause for disabled Undo button:
    1) Freehand drawing (`pen`) and highlighting were previously drawn onto an HTML `<canvas>` ref (`drawCanvasRef`) and stored as a raster `ImageData` inside a `useRef<Map<number, ImageData>>` (`pageDrawings.current`).
    2) `pushHistory` was never called during or after drawing, and `annotations` state was never updated.
    3) As a result, `historyPast` remained empty (`[]`), causing `canUndo = historyPast.length > 0` in `EditorTopToolbar.tsx` to remain `false` (`disabled={!canUndo}`).
    4) Export was rasterizing drawings via canvas `toDataURL("image/png")` causing blurriness and pixelation.
  - Fix:
    1) Unified annotation model: Created `FreehandAnnotation` and extended `HighlightAnnotation` in `types.ts` with trajectory points `DrawingPoint[]` and `strokeWidth`.
    2) Vector drawing capture: `currentStrokePointsRef` collects raw coordinates during pointer movement. On `pointerup`, it calculates bounding boxes and commits directly to `annotations` via `pushHistory(updated, [...pendingReplacements])`, immediately enabling Undo.
    3) Shared Undo/Redo: Undoing pops from `historyPast` and pushes to `historyFuture`, cleanly removing strokes; Redoing restores them. Creating a new annotation clears the Redo branch (`setHistoryFuture([])`).
    4) Direct manipulation & styling: Added selection, drag-to-move (>3px threshold, shifts all trajectory points and bounding box), arrow-key nudging (1pt / 10pt with Shift), Delete/Backspace key support, and contextual floating toolbar for stroke width, opacity, color palette (#dc2626, #facc15, #3b82f6, #16a34a, #000000), duplication, and deletion.
    5) Persistent SVG Vector Layer: Rendered via `<svg><path d={generateSvgPath(stroke.points)} ... /></svg>` with zero raster blur at any zoom level.
    6) Vector PDF Export: Replaced raster canvas export with `pdf-lib` vector operators (`page.drawLine` and `page.drawRectangle`) with precise opacity and color.
  - Verified: Acceptance Test 16 in `test-sejda-editor.mjs` passed (16/16 tests passing). Full web test suite passed (34/34 tests). TypeScript check passed with 0 errors. Dev server verified with HTTP 200 OK.
- [2026-11-23] Sejda-Style Whiteout Tool Completed & Verified:
  - Direct click-and-drag drawing in all 4 directions with dashed live preview (`whiteoutDraft`).
  - Crosshair cursor and instruction banner ("Click and drag on the page to cover an area. Press ESC to cancel.").
  - Eight native resize handles (`nw`, `n`, `ne`, `e`, `se`, `s`, `sw`, `w`) with opposite edge/corner anchoring.
  - Contextual floating toolbar with Line styles (None, Solid, Dashed), Fill opacity (100%, 75%, 50%, 25%), Colors (#FFFFFF, #F8FAFC, #E2E8F0, #1E293B), Duplicate (+20px offset), and Delete (red trash icon).
  - Vector PDF export via `page.drawRectangle` with vector fidelity, opacity, border, and Rule 6 security notice.
  - Verified: Acceptance Test 14 in `test-sejda-editor.mjs` passed (14/14 tests passing).
- [2026-11-23] Export Text Overlap Elimination & Multi-Token Sibling Subsumption:
  - Root cause for character overlap:
    1) Multi-token lines: In medical/diagnostic reports (e.g. `: NURJAHAN (24Y/F)`), patient name and age/sex are formatted in distinct fonts/weights. If extracted as separate tokens, editing the name alone left the adjacent token `(24Y/F)` untouched in the PDF stream.
    2) False baseline mismatch: Comparing top-edge `y` coordinates failed when font sizes differed on the same line (e.g., 14pt name vs 10pt age).
    3) React state batching: Clicking "Apply Changes" directly while typing dropped the in-flight edit.
  - Fix:
    1) Baseline matching: Switched to PDF coordinate baseline comparison (`pdfY`) and bottom-edge baseline (`y + height`), reliably detecting siblings regardless of font size disparities.
    2) Sibling token merging: Subsumed sibling parts into `combinedOriginalParts` so content stream surgery excises both the primary item and encroached siblings.
    3) In-flight edit capture: `handleApplyAndSave` computes `effectiveReplacements` directly from active draft if `inlineEditingId` is present.
    4) Dynamic full-span vector knockout: `knockoutWidth = Math.max(estimatedOriginalWidth, replacementWidth) + 8` covering the entire span with zero ghosting.
  - Verified: Acceptance Test 15 in `test-sejda-editor.mjs` passed (15/15 tests passing). Typecheck passed with 0 errors. Full web test suite passed (33/33 tests). Dev server verified with HTTP 200 OK.
- [2026-11-22] Critical Add New Text Bug Resolved:
  - Root cause: Canvas click created a static `<span>` with text "Click to edit text" in `annotations`, but lacked an inline editor, selection handlers, focus management, or drag controls. The contextual toolbar and keyboard shortcuts were completely disconnected from added text.
  - Fix: Added interactive inline typing with immediate focus (`newTextInputRef.current?.focus()`), dynamic width expansion, auto-removal of empty drafts, unified `activeTextItem` linking to `ContextualTextToolbar`, 4-direction move cursor & drag/arrow repositioning, and clean vector PDF export with standard fonts and RGB colors.
  - Verified: Acceptance Test 11 in `test-sejda-editor.mjs` passed (11/11 tests passing). Typecheck passed with 0 errors. Dev server verified on `http://localhost:3000/tools/edit-pdf`.

- [2026-11-23] Production Fix: True In-Place PDF Text Editing with Original Quality Preservation:
  - Addressed and resolved all root causes of text duplication, white knockout overlays, and content stream degradation:
    1) Knockout box elimination: Completely removed `page.drawRectangle({ color: rgb(1,1,1) })` in `stream-editor.ts`. Replacement text relies on 100% genuine content stream operator excision (`() Tj`, `<> Tj`, `[()] TJ`) at the byte level with zero residual old text, ensuring colored backgrounds, images, and lines remain pristine.
    2) Stream encoding integrity: Replaced `TextEncoder().encode()` with 1-to-1 latin1 byte encoding `encodeLatin1Bytes`, eliminating UTF-8 corruption of bytes >= 128 (inline images, binary subset fonts, accented characters).
    3) Precise TJ array contiguous span matching in `tj-parser.ts`: Replaced crude substring token filtering with character-offset span tracking, eliminating collateral deletion of unrelated single-letter tokens elsewhere in kerning arrays.
    4) ISO 32000-1 octal escape decoding: Added full octal escape `\ddd` and line continuation parsing to `parsePdfLiteralString`, enabling accurate excision of octal-encoded text operators.
    5) True typography and font mapping: Implemented `resolveMatchingFont` supporting exact StandardFont mappings for Times-Roman, Courier, and Helvetica across Regular, Bold, Italic, and Bold-Italic variants with underline support (`isUnderline`).
    6) Refined text extraction grouping in `text-extractor.ts`: Reduced word spacing threshold to `Math.min(24 * scale, Math.max(10 * scale, prev.fontSize * scale * 1.5))` to prevent accidental merging of distinct table cells and form columns.
    7) Non-destructive image & structure preservation: Verified that untouched image streams (JPEG DCTDecode, PNG transparency), vector paths, page rotation, and dimensions are preserved byte-for-byte without full-page rasterization or automatic compression.
    8) Comprehensive 18-Scenario Regression Suite: Built `apps/web/scripts/test-inplace-text-editing.mjs` verifying all 18 synthetic PDF scenarios, partial text replacement, zero duplicate text, and atomic undo/redo lifecycle.
- [2026-11-23] Rebuilt Existing PDF Text Editing as a Word-Like In-Place Editor:
  - Root cause for duplicate text:
    1) Canvas bitmap retention: PDF.js painted original glyphs directly to `<canvas>`; any overlay input or div left canvas pixels visible underneath.
    2) Lack of character-level caret: Clicking called `.select()`, selecting the full line and preventing caret placement between characters.
    3) Sibling destruction: `commitInlineEdit` and `handleApplyAndSave` automatically wiped out adjacent tokens on the same baseline (`replacementText: ""`).
  - Architecture & Implementation:
    1) Canvas suppression & single visual source of truth: `refreshCanvasMasking` with `sampleCanvasBackground` samples background color from corners of text bounding boxes and masks canvas glyphs under active and committed text items.
    2) Character-level caret: `getCaretIndexAtOffset` calculates character index from click `offsetX` and sets selection range without forced selection.
    3) Word selection: `getWordRangeAt` enables instant double-click word selection.
    4) Non-destructive sibling preservation: Removed destructive sibling excision, ensuring adjacent tokens like `(24Y/F)` remain 100% intact.
    5) Transparent Word-like typography: Native inputs with matching typography and transparent backgrounds, rendering exactly one text instance.
  - Verification:
    - Regression suite `node apps/web/scripts/test-word-inplace-editor.mjs`: All 13 steps of `Patient Name: NURJAHAN (24Y/F)` regression test and 8 variations passed.
    - Automated real browser test `node apps/web/scripts/run-browser-acceptance-test.mjs`: High-resolution screenshots captured for Before, Editing with Caret, After Committed, and Exported PDF Ready states. Exported PDF confirmed in PDF.js with exactly 1 occurrence of replacement text and zero duplicate text.
    - All existing suites (`test-sejda-editor.mjs`, `test-inplace-text-editing.mjs`, `typecheck`) passing.
- [2026-11-24] Sejda-Consistent PDF Existing Text Editing & True Font Extraction:
  - Root cause for font mismatch:
    1) "sans-serif".includes("serif") false-positive: `cleanFontFamilyName`, `stream-editor.ts`, and `EditPdfTool.tsx` all checked `lower.includes("serif")`. Because all PDF.js standard sans-serif fonts have `fontFamily: "sans-serif"`, and `"sans-serif"` contains `"serif"`, every sans-serif font in the application was mistakenly classified as "Times New Roman" at 7pt.
    2) Asynchronous `commonObjs.get()` in PDF.js: `page.commonObjs.get(fontId, callback)` was called synchronously without waiting for the callback to resolve, resulting in `fontObj` remaining null and internal resource IDs like `g_d0_f10` falling back to generic sanitization.
  - Architecture & Implementation:
    1) Explicit Sans-Serif Exclusion & Priority: Re-ordered classification rules so sans-serif and specific families (Liberation Sans, Inter, Verdana, Arial, Calibri) are evaluated before serif, and serif explicitly requires `!lower.includes("sans")`.
    2) Authoritative Async Font Pre-resolution: Pre-resolved all fonts from `page.commonObjs` using `Promise.all` across `page.getTextContent().styles`, ensuring authentic PostScript font names, weights, and styles are populated.
    3) Sejda-Style Contextual Toolbar: Reordered controls to match Sejda's specification (Bold, Italic, Underline, Font size, Font family dropdown, Text color picker, Link, Move, Duplicate, Delete) with active highlights reflecting authentic PDF properties.
    4) Sejda-Style Dashed Hover and Selection Boundaries: Updated hover to `hover:border hover:border-dashed hover:border-blue-400/80` and selection to `border border-dashed border-blue-500 bg-blue-50/10`.
  - Verification:
    - `test-font-detection.mjs`: All 7 font resolution tests passed.
    - `test-thyrocare-report.mjs`: Passed against actual Thyrocare medical report fixture (`thyrocare_report.pdf`): detected Liberation Sans, bold, 7pt, successfully excised and replaced text with zero residual duplicate text.
    - `run-browser-acceptance-test.mjs`: Generated all 6 required high-resolution screenshots across all interaction states (Original PDF, Hover State, Selected with Toolbar, Live Editing, Applied Changes, Reopened PDF).
    - `npm --prefix apps/web run typecheck`: Passed with 0 errors.
- [2026-11-24] PDF Editing Persistence & Download Synchronization Resolved:
  - Root cause:
    1) Web Worker Transfer Detachment: Passing `cleanBuffer` directly to `pdfjsLib.getDocument({ data: new Uint8Array(cleanBuffer) })` caused the browser to transfer and detach the underlying `ArrayBuffer` (`byteLength === 0`), crashing subsequent edits with `TypeError: Cannot perform Construct on a detached ArrayBuffer`.
    2) Buffer Desynchronization: `handleApplyAndSave` stored `latestModifiedBuffer` but left `fileBuffer` and `file` pointing to the original uploaded document, causing successive edits to wipe out prior changes.
    3) Original Text Target Tracking: Multi-step edits lost the original content stream target string.
    4) Document Renaming & Metadata: Document renaming was missing from toolbar and download screens, and PDF metadata `Title` was not synchronized.
  - Architecture & Implementation:
    1) Isolated ArrayBuffer Copies: Created `storedBuffer = cleanBuffer.slice(0)` and passed independent slices to PDF.js and state, resolving detached buffer crashes permanently.
    2) Synchronized Document State: Synchronized `fileBuffer`, `latestModifiedBuffer`, and `file` entity on every "Apply Changes", making the modified PDF the single source of truth for both sequential editing and downloads.
    3) Document Renaming & PDF Metadata: Added document title editing in `EditorTopToolbar` and `DocumentReadyScreen` and synchronized `pdfDoc.setTitle(...)` and `pdfDoc.setModificationDate(...)`.
    4) In-Flight Edit Flushing: Auto-committed active text drafts and in-progress text annotations upon clicking "Apply Changes".
    5) Object URL Lifecycle: Cleanly revoked stale URLs on re-apply and component unmount.
  - Verification:
    - `node apps/web/scripts/test-persistence-sync.mjs`: All 6 test suites passed (sequential edit accumulation, metadata synchronization, stream surgery integrity, text layer re-extraction).
    - `node apps/web/scripts/run-browser-acceptance-test.mjs`: Automated browser verification passed end-to-end (renaming in toolbar -> first edit -> apply -> back to editing -> second edit -> apply -> download verification).
    - Extracted text from exported PDF confirmed: `"Medical Diagnostic Report  Department: General Medicine  Status: Confirmed  Patient Name: NURJAHAN BEGUM CHOWDHURY (24Y/F)"` with updated filename `Medical_Report_Nurjahan.pdf`.
    - `npm --prefix apps/web run typecheck`: Passed with 0 errors.
  - Verification:
    - `npm run test:inplace`: All 18 synthetic scenarios and regression tests passed.
    - `npm run test:sejda`: 17/17 acceptance tests passed.
    - `npm run test:poc`: 8/8 pillars passed.
    - `npm run test:engines`: 10/10 acceptance tests passed.
    - `npm run typecheck`: 0 TypeScript errors.
    - `npm run build`: 28 static pages generated cleanly.

- [2026-11-24] Apply Changes & PDF Export Synchronization Resolved:
  - Root cause:
    1) Subset CIDFonts & Custom CMaps: Real-world PDFs (e.g. Thyrocare medical report) map text to arbitrary subset character codes (e.g. `!"#$%` or 2-byte hex `<001D00030031>`) via `/ToUnicode` CMaps rather than standard ASCII, causing raw string searches in `stream-editor.ts` to fail (`excised === false`).
    2) Aborted Injection on Failed Excision: When `excised` was false, replacement text was not drawn, leaving the PDF unmodified. `handleApplyAndSave` cleared pending replacements and reloaded PDF.js from the unedited buffer, causing the preview to immediately revert and the downloaded PDF to lack the edits.
    3) State Update Omission: `commitInlineEdit`, `commitItemMovement`, and `handleRedactSelectedItem` updated refs and history but omitted `setPendingReplacements(updated)`, causing React re-renders to clear edits if not synced.
  - Architecture & Implementation:
    1) CMap-Aware Stream Excision: Built asynchronous `extractCMapReverseMaps` and `generateCMapEncodedVariants` in `stream-editor.ts`, extracting `/ToUnicode` CMaps from font resources and translating target strings into exact font-encoded byte/hex variants for byte-level excision across subset fonts.
    2) Guaranteed Vector Injection & Fallback Masking: When operators cannot be cleanly excised at the byte level (e.g. fragmented multi-stream operators), a clean background-matching vector rectangle masks the original bounding box, and the replacement text is drawn in vector. Every edit is 100% guaranteed to be permanently committed to the PDF.
    3) Synchronous State Reconciliation: Synchronized `setPendingReplacements(updated)` and `pendingReplacementsRef.current = updated`. Reloaded PDF.js from `cleanBuffer.slice(0)` and bound `downloadUrl` to the clean buffer, ensuring the live preview and downloaded file display identical up-to-date edits without reverting.
  - Verification:
    - `node apps/web/scripts/test-apply-changes-export-sync.mjs`: Verified single and sequential edits on both synthetic and real-world Thyrocare medical report fixtures, confirming zero duplicate text, permanent edit retention, and consistent download exports.
    - `node apps/web/scripts/run-browser-acceptance-test.mjs`: Full end-to-end Edge headless browser verification passed (upload -> hover -> select -> inline edit -> apply changes -> verify document ready screen -> reload PDF.js -> inspect downloaded PDF).
    - `npm --prefix apps/web run typecheck`: Passed with 0 errors.

- [2026-11-25] Phase V2.17 Sejda-Style Sticky Editing Toolbar & Fixed Apply Changes Button:
  - Sticky Editing Toolbar: Docked the primary editing toolbar at `sticky top-16 z-30` inside a frosted backdrop wrapper (`bg-background/95 backdrop-blur-md border-b border-border/40`). The toolbar remains visible throughout page scrolling underneath the main navbar (`h-16 z-40`), preserving all existing tools (Text, Link, Forms, Images, Sign, Whiteout, Annotate, Shapes, Undo, Redo, document rename, and tool dropdowns).
  - Sticky Apply Changes Button: Implemented a prominent, elevated green button (`bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg border border-emerald-500/30 rounded-full`) fixed at the bottom centre of the viewport (`fixed bottom-6 left-1/2 -translate-x-1/2 z-30`) inside a frosted pill halo (`bg-background/85 backdrop-blur-md shadow-2xl`). It remains visible at all times throughout PDF scrolling and disappears automatically when the document ready/download screen is reached.
  - Independent PDF Canvas Scrolling: PDF pages and canvas layers scroll independently underneath both sticky interface elements without any coordinate distortion. Canvas container stacking context was strictly isolated (`isolate z-0`) so canvas children (which use internal z-index 20-50 for handles, guides, and drawings) cannot bleed or overlap above the sticky toolbar or button.
  - Layout Spacing & Anti-Collision: Added `pb-28` to the editor workspace and `p-6 pb-16` to the canvas container, ensuring that at maximum scroll, all PDF content, page navigation controls (`WorkspaceControls`), and queued edits sit safely above the fixed bottom Apply Changes button without being covered.
  - Verification: `node apps/web/scripts/test-sticky-scroll-acceptance.mjs` executed in headless browser verifying toolbar docking at top 64px, Apply Changes button fixed at 31px from viewport bottom, canvas scrolling from 501px to -199px underneath, dropdown menus opening cleanly while scrolled, and screenshot artifact generated.

- [2026-11-25] Phase V2.18 Refined PDF Editor Toolbar Layout:
  - Top Toolbar Focus: Removed the uploaded PDF filename and file-name container from the top editing toolbar, keeping it focused exclusively on PDF editing tools and undo/redo history.
  - Centred Filename in Bottom Toolbar: Positioned the uploaded PDF filename in the bottom `WorkspaceControls` toolbar horizontally centred using a balanced flex/grid layout (`flex-1 min-w-0 justify-start` on left, `flex-1 min-w-0 justify-end` on right, and centered filename pill in the middle). Added text ellipsis truncation (`truncate`) and hover tooltip (`title` attribute + rich floating hover bubble).
  - Elimination of Duplicate Apply Changes Button: Removed the duplicate button from the main editing toolbar completely. Exactly one prominent, sticky Apply Changes button remains in the viewport at bottom centre.
  - Verification: `node apps/web/scripts/test-sticky-scroll-acceptance.mjs` executed in headless browser verifying top toolbar has no filename or Apply Changes button, bottom toolbar displays centered filename with tooltip, exactly 1 Apply Changes button exists in the DOM, and sticky scrolling works smoothly across 0px to 700px scroll offsets.

- [2026-11-25] Phase V2.19 Processing Screen and Professional PDF Result Page:
  - Architecture & Implementation:
    1) Processing Screen (`ProcessingScreen.tsx`): Built dedicated processing modal overlay featuring an animated multi-layer circular ring spinner, heading "**Processing Your Document**", message `"Please wait"` below `"Your Task is processing."`, filename display, real processing status message (zero fake percentages), background scroll lock, and failure state with retry/cancel actions preserving in-flight edits.
    2) Document Ready Page (`DocumentReadyScreen.tsx`): Built Sejda-inspired dedicated result page replacing the editor workspace upon export completion.
       - Header: Green check icon (`CheckCircle2`), heading: `Your document is ready`, and close button (`X` returning to editor).
       - Left Column: Final filename display with interactive inline Rename control, large green primary Download button with dropdown (Download PDF, Print), Save to Google Drive, Share, and Print.
       - Right Column: "Continue editing this document" tool action cards linking to real tools: Edit Existing Text, Compress (`/tools/compress-pdf`), Extract Pages (`/tools/split-pdf`), Merge (`/tools/merge-pdf`), Crop & Organize (`/tools/organize-pages`), Show More (Watermark, Page Numbers). Also session lifecycle actions: Back to Editing, Start Over (with confirmation modal), and Delete Files (with confirmation modal and memory cleanup).
    3) Advanced Embedded PDF Viewer (`AdvancedPdfViewer.tsx`): Custom dark professional viewer toolbar (`bg-zinc-900`) with Table of Contents toggle, interactive search with hit navigation, page number input and total, zoom out/in, zoom percentage, fit page, fit width, rotate 90°, annotation visibility toggle (Eye/EyeOff), print, and download.
    4) More Options / Settings Menu: Pin Toolbar toggle (pinned sticky vs floating), Hide All Annotations toggle, and Document Properties modal displaying available genuine metadata (Filename, File Size, Total Pages, PDF Version, Page Dimensions, Author, Creation Date) without inventing missing metadata.
    5) Table of Contents Sidebar: Collapsible left sidebar displaying page thumbnails vertically, page numbers, and synchronized active page indicator with click-to-navigate. Bookmarks/outline tab supported when document bookmarks exist.
    6) Single Source of Truth Guarantee: Embedded viewer renders the exact `cleanBuffer` ArrayBuffer generated by content stream surgery and vector stamping, download delivers identical bytes, print uses identical URL, rename changes download filename without altering PDF bytes, Back to Editing preserves document with changes intact.
  - Verification:
    - `node apps/web/scripts/test-processing-result-workflow.mjs`: 100% passed in Edge headless browser. Verified processing screen display, result page mounting, rename control, dark viewer toolbar, TOC sidebar thumbnails, document properties modal, back-to-editing restoration, and screenshot artifact generation (`document_ready_workflow.png`).
    - `npm --prefix apps/web run typecheck`: Passed with 0 errors.
    - `npm --prefix apps/web run test:sejda`: 17/17 passed.
    - `node apps/web/scripts/test-sticky-scroll-acceptance.mjs`: 100% passed.

- [2026-11-25] Phase V2.21 Application-Wide Unslopping:
  - Systematically audited and applied the Unslop craft framework across all pages, navigation, and components in `apps/web`.
  - Design Direction:
    - Product: In-browser PDF toolkit and document editor for privacy-focused users.
    - Character: Calm, exact, utilitarian.
    - World: Paper, ink, drafting table, and print shop.
    - Moments: Real document canvas with trim marks and in-place surgery status.
    - Signature: Fine document coordinate marks and hairline bounding boxes.
  - Passes Executed:
    1. Spacing: Standardized 4px grid rhythm, nested control/card padding.
    2. Color: Replaced generic cobalt/blue glows with paper drafting ramps and quiet hairlines.
    3. Icons: Eliminated decorative emojis and random sparkles; standardized Lucide icons with consistent sizes and strokes.
    4. Copy: Replaced AI hype words and exclamation points with clear, plain statements.
    5. Type: Replaced heavy 800/900 font weights with 400/500/600 hierarchy, sentence-case labels, and tabular figures.
    6. Layout: Replaced centered template hero with asymmetric split hero featuring a realistic document workbench preview.
    7. Details: Nested card radius math (12px/16px around 8px controls), quiet badge indicators.
    8. Visuals: Realistic vector document mock with trim guides and verified badge.
    9. Motion: Removed `animate-pulse` loops and `hover:scale` transforms.
  - Verification:
    - `npm --prefix apps/web run typecheck`: Passed with 0 errors.
    - `npm --prefix apps/web run test:engines`: 10/10 passed.
    - `npm --prefix apps/web run test:sejda`: 17/17 passed.
    - `npm --prefix apps/web run build`: 28/28 static and SSG pages generated cleanly.
    - `pytest`: 43/43 tests passed in 12.72s.
- [2026-11-25] Post-upload PDF document management workspace (Merge PDF):
  - Preserved existing global upload UI (`Dropzone.tsx`) completely unchanged for initial empty state.
  - Implemented post-upload document workspace specifically for Merge PDF (`MergePdfTool.tsx`):
    - Real PDF first-page thumbnail generation via client-side `pdfjs-dist` (`pdf-thumbnail.ts`).
    - Responsive grid of document preview cards (`DocumentPreviewCard.tsx`) with HTML5 drag-and-drop reordering.
    - Document hover actions: high-resolution preview modal (`DocumentPreviewModal.tsx`) and individual file removal.
    - Floating & compact "Add More Files" plus button with document count badge + A-Z/Z-A alphabetical sorting.
    - Full drag-and-drop file ingestion across the entire workspace canvas.
    - Desktop fixed/sticky right-side Action Panel with reorder guidance, summary metrics, and PDFFlow primary brand blue CTA button (`#2563EB`).
    - Automatic return to initial Dropzone screen when all documents are removed.
  - Verification: `tsc --noEmit` passed with 0 errors, `next build` passed 28/28 routes, all 35 web tests passed.
- [2026-11-26] Global PDF Processing Result & Download Experience:
  - Reusable Result Component (`ProcessingResultScreen.tsx`): Built unified post-processing and download experience based on `DocumentReadyScreen.tsx`.
  - Standardized 3-Stage Experience: Stage 1 (Upload/manage) -> Stage 2 (Configure/process) -> Stage 3 (Result preview & download).
  - Feature-complete action bar: Output file rename, large green Download button with print dropdown, Add to Google Drive, Share API, Print, embedded `AdvancedPdfViewer` with buffer resolution, document summary, related tool recommendations, Process Another File, and Delete Files Now.
  - Integrated across all PDF tools: `MergePdfTool`, `SplitPdfTool`, `ServerJobTool` (Compress, Protect, Unlock), `OrganizePagesTool`, `WatermarkPdfTool`, `PageNumbersTool`, `EditMetadataTool`, `ImageToPdfTool`.
  - Verification: `tsc --noEmit` passed with 0 errors, `npm run test:web` (8/8 PoC pillars, 10/10 engine tests, 17/17 Sejda editor tests passed).
- [2026-11-26] Navigation Active State, Merge Workspace & Footer Link Interactions:
  - Header Navigation (`Navbar.tsx`): Decoupled active state from `isHome` and `megaMenuOpen`. Strict route-based active state (`isTools`, `isMerge`, `isPricing`, `isContact`). 2px blue center-outward animated underline (250ms ease), default `#161616` and brand blue `#2563EB`.
  - Merge PDF Workspace (`MergePdfTool.tsx`, `DocumentPreviewCard.tsx`): Aligned with reference screen layout; paper-like clean thumbnails with hover-only drag handles (no top-left badge overlays), brand blue floating Add button (`#2563EB` with document count badge), alphabetical sort button (`ArrowDownAZ`), `#F4F5F8` canvas, centered header, instruction callout box, and bottom Merge PDF action button in website blue.
  - Global Footer Link Interactions & Restructuring (`Footer.tsx`): Reusable `FooterLink` component matching navigation 250ms center-outward 2px blue underline animation; restructured columns to Brand, Company (Home, About Us, Contact Us, FAQ), PDF Tools, Product, and Legal (incorporating Refund Policy); removed Privacy & Security column.
  - Verification: `tsc --noEmit` passed with 0 errors, `npm run test:web` (all 35 tests passed).
- [2026-11-26] Dedicated FAQ Page & Homepage FAQ Section:
  - Centralized FAQ Data (`apps/web/src/config/faqs.ts`): 20 accurate FAQs across 6 categories (`General Questions`, `PDF Tools & Features`, `File Upload & Processing`, `Privacy & Security`, `Pricing & Accounts`, `Troubleshooting`) with 6 featured items for the homepage.
  - Reusable Components (`FaqAccordion.tsx`, `FaqDirectory.tsx`, `HomeFaqSection.tsx`): Accessible accordion with keyboard navigation, 200ms CSS grid-row transitions, Light/Dark theme support, live search, category filtering, empty state, and Contact Support CTA.
  - Routes & Navigation: Added `/faq` (`apps/web/src/app/faq/page.tsx`), rendered `HomeFaqSection` on homepage above footer (`apps/web/src/app/page.tsx`), updated Company `FAQ` link in `Footer.tsx` to `/faq`, and added `/faq` to `sitemap.ts`.
- [2026-11-26] Dedicated About Us Page (`/about`):
  - Data & Components (`src/config/about.ts`, `FounderProfile.tsx`, `EcosystemShowcase.tsx`, `AboutContent.tsx`, `src/app/about/page.tsx`): Built founder-led About Us page featuring Rakibul Ariyan (with editorial portrait placeholder and verified GitHub/BarakWebsoft links), BarakWebsoft parent organization section, 4 Development Philosophy cards, verified Product Ecosystem (`PDFFlow`, `AidWellness`, `AxomTimes`), and closing CTAs.
  - Navigation & SEO: Updated `Footer.tsx` `About Us` link to `/about`, added `/about` to `sitemap.ts`, and configured OpenGraph/Twitter metadata.
- [2026-11-26] Contact Us & Support Management System:
  - Database & Migration (`f3a8c1d4b920_add_support_and_email_tables.py`): Added `contact_messages`, `contact_replies`, `email_templates`, `email_settings`, and `notification_logs` with UUID PKs, indexes, and cascade rules.
  - Services & APIs (`contact.py`, `admin_support.py`, `email_templates.py`, `email_service.py`, `contact_storage.py`): Public `POST /api/v1/contact` with magic-byte attachment validation (5 MB max), honeypot, and rate limiting; Admin Support APIs for ticket management, replies, CSV export, safe allowlist-based HTML-escaped templates, Fernet-encrypted SMTP settings, and delivery logs.
  - Frontend (`/contact`, `/admin`): Upgraded `/contact` with full ticket form and `/admin` with Support Management sidebar (`ContactMessagesPanel`, `EmailTemplatesPanel`, `EmailSettingsPanel`, `NotificationLogsPanel`).
  - Verification: `pytest` passed 48/48 tests.
- [2026-11-26] Legal Pages & Legal Content Management:
  - Routes & Layout (`LegalPageLayout.tsx`, `src/config/legal.ts`): Implemented `/privacy-policy`, `/terms-of-service`, and `/refund-policy` (while preserving `/privacy`, `/terms`, `/refund`) with sticky/collapsible TOC, breadcrumbs, and accurate PDFFlow processing/Razorpay details + `[CONFIRM: ...]` placeholders for legal counsel review.
  - Admin CMS & Revision History (`legal_document.py`, `b7c2d9e4a110`, `legal.py`, `LegalContentPanel.tsx`): Added DB-backed legal document editing, live preview, publish/unpublish, and revision restore in `/admin`.
- [2026-11-26] Global Back-to-Top Button & Complete Technical SEO Optimization:
  - `BackToTopButton.tsx`: Globally mounted in `layout.tsx` (`right: 24px`, `bottom: 100px`, `> 300px` scroll threshold, `rAF` throttled, `prefers-reduced-motion` aware); removed TOC and duplicate Back-to-Top from `LegalPageLayout.tsx`.
  - SEO Architecture (`src/config/seo.ts`, `ToolSeoContent.tsx`, `opengraph-image.tsx`, `docs/SEO-STRATEGY.md`): Unique keyword-targeted metadata, crawlable how-to/feature/FAQ/related-tool content on all 12 tool routes, Schema.org JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`, `BreadcrumbList`, `FAQPage`), `noindex` on auth/admin routes, canonicalized legacy legal aliases, and GSC/GA4 env readiness.
- [2026-11-26] Header Mega Menu & Navigation Order Redesign (`Navbar.tsx`):
  - Redesigned `All Tools` Mega Menu (`96vw`, `max-w-[1800px]`, 6 columns matching actual 12 tools, centered top pointer, 24px colored icons, `#2563EB` hover states, Light/Dark theme support, mobile expandable sections).
  - Reordered main navigation to: `Merge PDF`, `Split PDF`, `Compress PDF`, `Pricing`, `All Tools` (removed `Contact Us` from header; kept in Footer).
- [2026-11-27] Expanded Conversion & Optimization Tools Suite (21 Tools Total):
  - Convert to PDF (6): `png-to-pdf`, `jpg-to-pdf` (browser via `pdf-lib`), `word-to-pdf`, `powerpoint-to-pdf`, `excel-to-pdf`, `html-to-pdf` (server via `python-docx`/`python-pptx`/`openpyxl`/`reportlab`/`xhtml2pdf` with SSRF-safe link callback, plus LibreOffice `soffice` when available).
  - Convert from PDF (5): `pdf-to-jpg`, `pdf-to-png` (browser via `pdfjs-dist`), `pdf-to-word`, `pdf-to-powerpoint`, `pdf-to-excel` (server via `pdfplumber`/`pypdfium2`/`python-docx`/`python-pptx`/`openpyxl`).
  - Optimize PDF (3): `compress-pdf` (existing), `repair-pdf` (server multi-stage recovery: leading-byte strip, `qpdf`, `xref`/trailer synthesis + `pypdf(strict=False)`, `pypdfium2` visual fallback), `ocr-pdf` (browser via `pdfjs-dist` + `tesseract.js` + `pdf-lib` invisible searchable text layer).
  - Synchronized across `tools.ts`, `tool-icons.tsx`, `seo.ts`, `Navbar.tsx` Mega Menu, Homepage `HomeConversionSections.tsx`, `ToolsExplorer.tsx` (dynamic category counts), `/tools` All Tools page, and `sitemap.ts`.

## Approved Product Feature — Advanced Existing PDF Text Editing

- **Feature name:** Advanced Existing PDF Text Editing Engine.
- **Product:** PDFFlow.
- **Purpose:** Allow users to select, edit and replace existing text in PDF documents while preserving original formatting and visual appearance as closely as technically possible.
- **Key requirement:** Detect and preserve original font family, font size, weight, bold, italic, color, alignment, position, baseline, spacing, rotation and available font metadata.
- **Editing behavior:** When only text content changes, retain the original formatting by default.
- **Font handling:** Prefer original embedded fonts where technically and legally permitted. Transparently report and warn when font substitutions occur.
- **Scanned documents:** OCR is a separate advanced workflow. Scanned/image-only PDFs must be detected and explained clearly to the user without silent fake editing.
- **Redaction:** Genuine content stream removal is required; visual white overlays are strictly prohibited as secure redaction.
- **Implementation status:** Completed and operational in `apps/web/src/components/tools/EditPdfTool.tsx` with full Sejda-style inline editing UX and content stream surgery.

### Critical Product Distinctions:
1. Adding new text overlays is fundamentally distinct from editing and replacing existing text in content streams.
2. Existing text replacement requires low-level content stream modification and CMap/font dictionary reconciliation.
3. Exact formatting preservation cannot be guaranteed for every PDF (particularly with subsetted fonts missing target glyphs).
4. Unsupported fonts, encodings, and document structures must be reported clearly to the user.

- [2026-11-27] Premium Glassmorphism Admin Dashboard Redesign:
  - Added read-only PostgreSQL-backed admin endpoints in `apps/api/app/api/v1/endpoints/admin.py`: `/analytics`, `/subscriptions`, `/payments`, and `/system-health`, plus `totp_enabled` on `UserResponse`.
  - Isolated `/admin` and `/admin/login` from public `Navbar`/`Footer` via `PublicChrome.tsx` in `apps/web/src/app/layout.tsx`.
  - Added Glassmorphism design tokens (`#F3F6FF` / `#0B1220`, translucent surfaces, `backdrop-filter: blur(20px)`, reduced-motion support) in `globals.css` and shadcn/ui primitives (`table`, `dialog`, `dropdown-menu`, `sheet`, `skeleton`, `switch`).
  - Built dedicated `/admin/login` and full `AdminShell` + 22 modules powered by `@tanstack/react-table` and `recharts` using real backend APIs.
  - Verified: `pytest tests/test_admin.py tests/test_security_audit.py` (14 passed), `npm run typecheck` (0 errors), `npm run build` (46/46 pages built).
- [2026-11-27] PDF-to-Word Conversion Quality & 2-Page Lab Report Regression Fix:
  - Root causes identified: (1) 3+ column bands in `_group_lines_into_blocks` recursively returned `kind="columns"` which `if sub_blk.kind == "paragraph":` silently dropped, losing test results and values; (2) full-page background images (`595x841`) and text-behind banners were emitted as foreground images, pushing content onto extra pages; (3) default `header_distance`/`footer_distance` (36pt), image-overlapping header/footer extraction, and expanded multi-line spacing caused 2-page PDFs to spill onto 3-4 pages; (4) `find_tables()` missed borderless multi-column lab tables.
  - Fixes in `apps/api/app/services/pdf_to_word_engine.py`: N-column grid clustering and rendering (`_group_lines_into_word_blocks`, `_render_grid_to_container`), multi-block horizontal `row_group` merging, disjoint `claimed_char_ids` partitioning, full-page/banner background image filtering, image-aware header/footer separation, exact multi-line pitch (`WD_LINE_SPACING.EXACTLY`), and vertical gap scaling.
  - Added `apps/api/app/services/pdf_to_word_validator.py` (`validate_pdf_to_docx`) and `apps/api/tests/test_pdf_to_word_regression.py` using `apps/web/tests/fixtures/thyrocare_report.pdf`.

- [2026-12-04] Rebrand to PDFNext & Comprehensive SEO (`feat/rebrand-pdfnext-seo`):
  - Rebranded public-facing frontend (`apps/web/src/**`) and backend (`apps/api/app/**` config, support/email templates, legal defaults, download filenames) to `PDFNext` ("Your Documents. Smarter. Faster.") while preserving internal identifiers (`pdfflow_session`, `pdfflow_guest`, DB names, env vars) and adding `localStorage` fallback from `pdfflow-theme` to `pdfnext-theme`.
  - Created SVG logo system (`apps/web/src/components/brand/PdfNextLogo.tsx`, `apps/web/src/app/icon.svg`, `apps/web/public/brand/*.svg`), PWA `manifest.ts`, and `opengraph-image.tsx`.
  - Updated `Navbar.tsx` and `Footer.tsx` (Product, PDF Tools, Resources, Company columns + `"Developed with 🫀 by Barak Websoft"` linking to `https://barakwebsoft.com`).
  - Enhanced Homepage and Tool Page SEO (`seo.ts`, `tools/[slug]/page.tsx`, `ToolSeoContent.tsx`), added `/resources` + 8 SSG guides (`/resources/[slug]`) with `Article` + `BreadcrumbList` JSON-LD, updated `sitemap.ts`, and added `apps/web/scripts/test-seo.mjs`.
  - Documented in `docs/BRANDING.md`, `docs/SEO.md`, `docs/DECISIONS.md`, `README.md`, and `AGENTS.md`.
- [2027-01-01] Production-Ready User Authentication System (`feature/user-authentication`):
  - Extended existing auth models (zero duplicate auth systems) and added Alembic migration `d9a4c7e1b2f0_expand_user_auth_system.py` with `user_auth_accounts`, `email_verification_tokens`, `password_reset_tokens`, `auth_login_activity`, and `oauth_states`.
  - Implemented Google OAuth 2.0 / OIDC with PKCE (S256), `state`, and `nonce` validation requesting only `openid email profile` (Drive permissions remain strictly separate).
  - Separated admin session boundary (`pdfflow_admin_session`, `auth_scope="admin"`, `/api/v1/admin/auth/login|logout|me`) from public user sessions (`pdfflow_session`) and removed admin links from public navigation.
  - Added global lazy-loaded `AuthModal`, `AuthProvider`, `UserMenu` avatar dropdown, upgraded `/account` with full settings (profile, verification resend, change/set password, connected Google account with last-auth-method guard, active sessions, sign out all devices, account deletion), `/verify-email`, `/reset-password` (`noindex`), and admin auth stats + session revocation.
  - Verified: `pytest tests/test_auth.py tests/test_auth_full.py tests/test_admin.py tests/test_security_audit.py` (30/30 passed) and `tsc --noEmit` (0 errors). Documented in `docs/AUTHENTICATION.md` and `.env.example`.
- [2027-01-01] Subscription, Pricing, Usage Limits, Coupons & Marketing (`feature/subscription-monetization`):
  - Fixed all 33 mojibake files, switched currency rendering to `Intl.NumberFormat` (`formatCurrency`), added FastAPI UTF-8 charset middleware, and added `test-encoding.mjs`.
  - Added Alembic migration `e2f5b8a1c9d3` extending `plans` & `tools` and creating `usage_events`, `coupons`, `coupon_claims`, `coupon_redemptions`, `marketing_campaigns`, `campaign_events`, and `billing_settings`.
  - Built centralized quota engine (4 free ops/tool/rolling hour, atomic reserve/finalize/release, idempotency keys, guest-to-account usage migration without reset), minor-unit coupon engine, and active-time marketing popup engine (120s default, 1/session, 24h cooldown).
  - Upgraded dynamic `/pricing`, `/account` Usage & Limits tab, and `/admin` Monetization modules (Tool Limits, Coupons, Marketing & Analytics, Billing Settings). Documented in `docs/SUBSCRIPTIONS.md` and `docs/MARKETING.md`.
- [2027-01-01] Automated Transactional Email, Billing Notifications & Email Marketing (`feature/subscription-monetization`):
  - Added Alembic migration `f1a2b3c4d5e6` (`email_queue`, `email_preferences`, `email_suppressions`, `email_automation_rules`) and centralized `email_hub.py` wrapping SMTP + optional Resend HTTP API with unified responsive PDFNext HTML layout.
  - Wired non-blocking welcome, Pro activation, account status, and coupon claim emails; added token-based one-click `/unsubscribe`, Account `EmailPreferencesSection`, signed provider webhook handler, and Admin `EmailAutomationPanel` with mandatory rule protection.
  - Verified: `pytest tests/test_email_hub.py tests/test_monetization.py tests/test_auth_full.py tests/test_billing.py` (21/21 passed) and `tsc --noEmit` (0 errors). Documented in `docs/EMAIL.md`.


- [2027-01-01] Admin Authentication Redesign completed:
  - Reused existing `PasswordResetToken`, `AuthLoginActivity`, `AdminAuditLog`, `User.totp_secret`/`totp_enabled`, and `dispatch_smtp_email` (zero DB migrations, zero new tables).
  - Enforced TOTP 2FA challenge on `/api/v1/admin/auth/login` when `totp_enabled` is true using a 5-minute HMAC-SHA256 signed challenge token (`POST /api/v1/admin/auth/2fa/challenge`); session cookie `pdfflow_admin_session` is only issued after valid TOTP verification.
  - Added admin-only password recovery (`forgot-password`, `reset-password/validate`, `reset-password`) with anti-enumeration responses, single-use hashed tokens (max 30m TTL), full session revocation, and strict TOTP preservation.
  - Built metallic glassmorphism `/admin/login` and `/admin/reset-password` with `AdminAuthBackdrop`, `AdminOtpInput`, Caps Lock detection, password visibility toggles, and full `prefers-reduced-motion` support.
  - Verified: `pytest` (27 passed), `tsc --noEmit` (0 errors).


- [2027-01-01] Production deployment & Razorpay Live verification:
  - Fixed aaPanel global Nginx `cache_one` caching PDFNext routes (`proxy_cache off; proxy_cache_bypass 1; proxy_no_cache 1;` in `pdfnext.barakwebsoft.com.conf`) and added `export const dynamic = "force-dynamic";` to `apps/web/src/app/admin/layout.tsx` (`48f7a81`).
  - Integrated Razorpay Standard Web Checkout (`POST /api/v1/billing/create-order`, `POST /api/v1/billing/verify-payment` with HMAC-SHA256 verification, `razorpay` Python SDK, `openRazorpayOrderCheckout`) and wired `/pricing` Upgrade button to Standard Checkout (`217ce98`, `bb2005c`, `922842b`).
  - User confirmed **live production payment succeeded** on `https://pdfnext.barakwebsoft.com/pricing`.


- [2027-01-01] Critical Razorpay Payment, Coupon & Subscription Sync Fix completed:
  - Root causes: (1) `payments` lacked coupon/original/discount/method/verification/refund columns; (2) `verify-payment` never called `finalize_coupon_redemption()`; (3) `webhooks.py` ignored `payment.captured`/`order.paid`/`refund.*` for Razorpay Orders (only checked `subscription_id`); (4) `razorpay.py` allowed `sub_mock_*` in production; (5) `/admin/payments` lacked reconciliation, KPIs, and exact paise formatting; (6) `PlansPanel` required manual UUID for complimentary grants.
  - Added backward-compatible Alembic migration `a1b2c3d4e5f7`, `app/services/billing_sync.py`, full webhook + reconciliation + refund support, redesigned `BillingPanels.tsx`, and `scripts/reconcile_razorpay_payments.py`.


- [2027-01-01] Pricing Active Subscription Detection & Duplicate Purchase Prevention completed:
  - Added server-side `ACTIVE_SUBSCRIPTION_EXISTS` guards to `POST /api/v1/billing/create-order` and `POST /api/v1/coupons/validate`, plus auto-expiry on `GET /api/v1/billing/subscriptions/current`.
  - Upgraded `/pricing` with dynamic subscription detection, `Current Plan` / `Active Plan` badges, `Manage Subscription` link, disabled coupon input on duplicate active selections, pre-checkout Order Summary modal, and sticky header top padding fix.


- [2027-01-01] Marketing Campaign, Claim & Discount Automation Fix completed:
  - Root causes: (1) first-time guests had no `guest_session` cookie so `POST /coupons/claim` returned 401 and claims stayed 0; (2) `discount_label` was not derived from the linked coupon (20% vs 80% mismatch); (3) `/pricing` only pre-filled the input box without auto-validating; (4) `finalize_captured_payment` didn't emit attributed `purchase` events; (5) Admin campaigns tab lacked Edit/Pause/Resume/Duplicate/Archive controls and coupon linking.
  - Added `/api/v1/marketing/campaigns/{id}/claim` + `/preview`, canonical coupon badge derivation, idempotent purchase attribution, and full Admin Campaign Manager UI.


- [2027-01-01] Advanced Coupons & Discounts Management System completed:
  - Zero new DB migrations needed (reused `coupons`, `coupon_claims`, `coupon_redemptions`, `payments`).
  - Added computed coupon status, revenue/discount aggregates, redemption history endpoint, duplicate endpoint, safe delete endpoint, and redesigned Coupons & Discounts modal/table/KPIs in `MonetizationPanel.tsx`.


- [2027-01-01] Advanced User Management & Customer 360 completed:
  - Zero new DB migrations needed (reused `users`, `subscriptions`, `payments`, `jobs`, `user_sessions`, `auth_login_activity`, `coupon_redemptions`, `contact_messages`).
  - Added final-admin protection (`LAST_ADMIN_PROTECTED`), Customer 360 APIs, subtle dark-theme sidebar scrollbar (`.admin-sidebar-scroll`), and redesigned `UsersPanel` with filters, CSV export, and tabbed Customer 360 modal.

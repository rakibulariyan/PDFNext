# PDFFlow Security and Privacy Requirements

## Threat model
Treat uploaded PDFs and images as untrusted input. Threats include malformed parser input, resource exhaustion, path traversal, unauthorized downloads, guest identity abuse, CSRF, SSRF, payment spoofing, webhook replay and privilege escalation.

## Upload security
- Validate magic bytes and parseability; extension alone is insufficient.
- Enforce byte size, page count, image pixel dimensions and processing time.
- Store outside web root with restrictive permissions.
- Generate UUID-based names.
- Never execute or serve uploaded content directly.
- Use per-job isolated temporary directories.
- Consider antivirus scanning as a later defense-in-depth layer, not a substitute for sandboxing.

## Processing isolation
- Run qpdf/Ghostscript/PyMuPDF as a dedicated unprivileged OS user.
- Use subprocess argument arrays, never shell interpolation with user input.
- Apply timeouts and kill process trees.
- Limit worker concurrency, memory and CPU where supported.
- Restrict worker filesystem access to required directories.
- Keep converters and OS packages patched.
- Do not enable OCR, LibreOffice or Chromium in the 4 GB MVP.

## File access
- Every download verifies job ownership and expiry.
- Signed download tokens are short-lived and scoped to a single job/file.
- Do not reveal internal storage paths.
- Cleanup is idempotent and retries failures.
- Record deletion failures for operator review.

## Web security
- HTTPS and HSTS.
- Secure, HttpOnly, SameSite cookies.
- CSRF protection for cookie-authenticated mutations.
- Strict CORS allowlist.
- CSP and standard security headers.
- Rate limits on auth, uploads, guest session creation, jobs and billing.
- Validate all data server-side.
- Escape user-controlled display values.

## Guest identity
- High-entropy token.
- Store token hash only.
- IP and user-agent are weak abuse signals, not sole identity.
- Minimize retention and document privacy purposes.
- Do not rely on IP alone because shared networks and mobile carrier NAT can affect legitimate users.

## Authentication
- Argon2id preferred for password hashing; use a vetted library.
- Email verification before purchase.
- Progressive throttling and account recovery protections.
- Rotate sessions after login and privilege changes.
- Revoke sessions on logout/password reset.
- Admin TOTP 2FA mandatory.

## Payment security
- Server computes prices and plan IDs.
- Verify checkout signatures.
- Verify webhook signatures against raw body.
- Unique provider event ID and idempotent processing.
- Never activate entitlements from frontend callback alone.
- Reconcile with provider API when events are missing.
- Do not store card data.

## SSRF
URL-to-PDF is excluded from MVP. If added later:
- Allow only required schemes.
- Resolve DNS and reject private, loopback, link-local and metadata ranges.
- Re-check after redirects and DNS resolution.
- Block unsafe ports.
- Run browser in isolated network namespace/container/VM with egress allowlist.
- Enforce response size and time limits.
- Test DNS rebinding and redirect bypasses.

## Privacy
- Do not log document contents.
- Minimize original filename retention.
- Explain client-side versus server-side processing.
- Provide deletion controls.
- Publish retention periods.
- Retain payment/tax records only as legally required.
- Do not send document content or sensitive filenames to analytics.

## Advanced PDF Text Editing and Redaction Security

When implementing genuine in-place PDF text editing and redaction:

1. **Genuine Content Removal vs. Visual Overlays:**
   - Drawing a white rectangle over text (`drawRectangle`) or overlaying text does NOT redact content.
   - Text operators (`Tj`, `TJ`, `\'`, `\"`) in the PDF content stream must be genuinely parsed and excised.
   - The engine must verify with automated extractors that removed text is completely unextractable from the generated document.
2. **Hidden Residual Text & Ghost Layers:**
   - Replacing text must not leave duplicate, hidden, or zero-opacity searchable layers underneath.
3. **Font Embedding & Licensing Security:**
   - Extracting or re-embedding proprietary system fonts must adhere to font vendor license agreements.
   - Use vetted open-source font fallbacks (OFL / Apache 2.0) to prevent intellectual property violations.
4. **Content Stream Parser Sandboxing:**
   - Low-level stream surgery must be constrained by strict memory caps (< 256 MB per document) and execution timeouts (< 60s) to prevent parser crash exploits or infinite loops on cyclic PDF dictionary trees.
5. **Output Integrity Verification:**
   - All modified PDF outputs must pass `qpdf --check` validation to ensure xref tables, stream lengths, and object offsets remain structurally valid and untampered.


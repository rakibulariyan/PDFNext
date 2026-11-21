# PDFFlow Product Requirements Document

Version: 1.0 implementation baseline  
Status: Approved for MVP planning

## 1. Product overview
PDFFlow is a responsive web platform for common PDF operations. Visitors should reach a tool, process a document and download the result with minimal friction. Browser-capable tools process files locally. Server processing is used only when required and must be clearly disclosed.

## 2. Target users
- Students and job seekers who need merge, split, compress and convert tools.
- Small businesses and office staff handling invoices and forms.
- Professionals who need document organization, protection and watermarking.
- General users who need occasional PDF utilities.

## 3. Product principles
1. Result first: minimize steps from landing page to download.
2. Honest privacy: clearly state whether a file leaves the device.
3. Guest-first: do not force registration for basic tools.
4. Browser-first: avoid server upload when a client-side tool is sufficient.
5. Safe processing: treat every uploaded file as untrusted.
6. Original product identity: do not copy competitor wording, design or branding.

## 4. MVP scope

### Website
- Responsive homepage.
- Tool directory and categories.
- Search/filter tools.
- Individual SEO landing page for each enabled tool.
- Pricing page.
- Help, contact and legal pages.
- Light/dark theme if it does not delay core functionality.

### Browser tools
- Merge PDF.
- Split/extract pages.
- Reorder pages.
- Delete pages.
- Rotate pages.
- Watermark text/image.
- JPG/PNG to PDF.
- PDF to JPG.
- Page numbers.
- Edit PDF metadata.

### Server tools
- Compress PDF.
- Protect PDF.
- Unlock PDF when the user supplies the required password and is authorized to do so.

### Guest and account
- Create signed guest session.
- Track guest server-side usage.
- Optional registration/login.
- Account profile and subscription status.
- Transfer eligible guest history to account only after ownership is verified.
- Users can delete their account subject to legal retention requirements.

### Billing
- Razorpay monthly subscription first.
- Annual subscription deferred until monthly billing and reconciliation are stable.
- Checkout must be initiated server-side.
- Webhook is the authoritative payment event source.
- Billing and entitlement state must be auditable.

### Admin
- Dashboard with users, jobs, queue and revenue summary.
- Tool enable/disable and limits.
- User search and suspension.
- Payment/subscription lookup.
- Job inspection and cancellation.
- Site settings.
- Audit log.
- Admin TOTP 2FA.

## 5. Explicit non-goals
- Native Android/iOS apps.
- AI PDF chatbot.
- Public developer API.
- Real-time collaboration.
- Team workspaces.
- URL-to-PDF.
- OCR and Office conversion in MVP.
- 2 GB file processing.
- Lifetime plan.

## 6. User flows

### Guest browser tool
1. Visitor opens a tool page.
2. Selects files.
3. Browser validates type, size and basic structure.
4. Visitor configures options.
5. Browser processes files locally.
6. Visitor previews/downloads output.
7. Temporary browser memory is released when appropriate.

### Guest server tool
1. Visitor obtains a signed guest session.
2. Upload is validated and streamed to private storage.
3. Server creates job and queues it.
4. Worker processes within configured limits.
5. User receives job status.
6. Authorized user downloads output.
7. Files expire and cleanup runs.

### Subscription
1. User registers or signs in.
2. User chooses a plan.
3. Backend creates Razorpay subscription.
4. Checkout completes.
5. Backend verifies signature and webhook.
6. Backend updates subscription and entitlement transactionally.
7. Account page displays verified status.

## 7. MVP non-functional requirements
- Mobile-first responsive UI.
- Keyboard-accessible controls.
- Clear loading, empty, error and success states.
- Stable API error codes.
- Private file storage.
- Bounded processing concurrency.
- Automatic cleanup.
- Daily offsite database backups.
- Monitoring for disk, RAM, queue depth and failures.

## 8. Product limits
Initial suggested limits, to be validated with load testing:
- Guest server tasks: 10 successful tasks per rolling 24 hours.
- Free account server tasks: 15 successful tasks per rolling 24 hours.
- Browser-only tools: no server task quota.
- Guest file size: configurable; initial server upload cap must be tested on 4 GB VPS.
- Pro limits must be configurable and never marketed as unlimited without enforceable fair-use policy.

## 9. Release gates
A tool is launch-ready only when valid files, malformed files, boundary sizes, password-protected files where relevant, cancellation, timeout and download authorization have been tested.

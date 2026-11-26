# PDFFlow — Technical SEO & Search Strategy

## 1. Public Indexable Pages & Keyword Mapping

Each public page targets one distinct primary keyword to prevent keyword cannibalization.

| Route | Primary Keyword | Secondary Keywords | Processing Mode |
|---|---|---|---|
| `/` | `online pdf tools` | `private pdf editor`, `browser pdf suite`, `free pdf toolkit` | Brand Hub |
| `/tools/merge-pdf` | `merge pdf online` | `combine pdf files`, `join pdf documents`, `merge pdf in browser` | Browser |
| `/tools/split-pdf` | `split pdf online` | `extract pages from pdf`, `separate pdf pages`, `split pdf by range` | Browser |
| `/tools/organize-pages` | `organize pdf pages` | `reorder pdf pages`, `rotate pdf pages`, `delete pdf pages` | Browser |
| `/tools/watermark-pdf` | `watermark pdf online` | `add watermark to pdf`, `stamp pdf confidential`, `pdf watermark tool` | Browser |
| `/tools/jpg-to-pdf` | `jpg to pdf converter` | `png to pdf`, `convert images to pdf`, `photos to pdf online` | Browser |
| `/tools/pdf-to-jpg` | `pdf to jpg converter` | `convert pdf pages to jpg`, `pdf to image online`, `export pdf as jpg` | Browser |
| `/tools/page-numbers` | `add page numbers to pdf` | `pdf page numbering`, `insert page numbers pdf`, `pdf headers and footers` | Browser |
| `/tools/edit-metadata` | `edit pdf metadata` | `change pdf title author`, `pdf properties editor`, `update pdf keywords` | Browser |
| `/tools/edit-pdf` | `edit pdf online` | `redact pdf text`, `sign pdf online`, `edit existing pdf text` | Browser |
| `/tools/compress-pdf` | `compress pdf online` | `reduce pdf file size`, `shrink pdf`, `pdf compressor` | Server |
| `/tools/protect-pdf` | `protect pdf with password` | `encrypt pdf online`, `password protect pdf`, `aes pdf encryption` | Server |
| `/tools/unlock-pdf` | `unlock pdf online` | `remove pdf password`, `decrypt pdf with password`, `unlock secured pdf` | Server |
| `/pricing` | `pdfflow pricing` | `pdfflow pro plan`, `pdf tool subscription` | Commercial |
| `/faq` | `pdfflow faq` | `pdfflow help`, `pdf processing limits faq` | Support |
| `/about` | `about pdfflow` | `barakwebsoft`, `rakibul ariyan pdfflow` | Brand |
| `/contact` | `contact pdfflow` | `pdfflow support`, `report pdf bug` | Support |
| `/privacy-policy` | — (navigational) | — | Legal |
| `/terms-of-service` | — (navigational) | — | Legal |
| `/refund-policy` | — (navigational) | — | Legal |

### Non-Indexable / Excluded Routes
- `/admin`, `/login`, `/register`, `/account`: `robots: { index: false, follow: false }` + disallowed in `/robots.txt`.
- `/privacy`, `/terms`, `/refund`: Legacy aliases preserved for backward compatibility with `canonical` pointing to `/privacy-policy`, `/terms-of-service`, `/refund-policy` and `robots: { index: false, follow: true }`.

## 2. Canonical URL & Domain Strategy
- Controlled by `NEXT_PUBLIC_APP_URL` (defaults to `https://pdfflow.com`) via `getCanonicalUrl()` in `apps/web/src/config/seo.ts` and `metadataBase` in `apps/web/src/app/layout.tsx`.
- Every indexable page exports `alternates.canonical` without trailing slashes.

## 3. Structured Data (Schema.org)
- **Homepage (`/`)**: `Organization` (linked to `BarakWebsoft`) + `WebSite`.
- **Tool Pages (`/tools/[slug]`)**: `SoftwareApplication` (with accurate `INR` `0` free-tier offer, no fake ratings) + `BreadcrumbList` + `FAQPage` (matching visible tool FAQs in `ToolSeoContent.tsx`).

## 4. Internal Linking Architecture
- **Homepage (`/`)** → All 12 tools via `ToolsExplorer`, plus `HomeFaqSection` → `/faq`.
- **Tool Pages (`/tools/[slug]`)** → 4 contextual `Related PDF Tools`, `/faq`, and `/privacy-policy`.
- **Legal Pages** → Cross-links between `/privacy-policy`, `/terms-of-service`, `/refund-policy`, and `/contact`.
- **Footer** → Links to `/`, `/about`, `/contact`, `/faq`, popular tools, `/pricing`, and canonical legal pages.

## 5. Sitemap & Robots Configuration
- `/sitemap.xml` (`apps/web/src/app/sitemap.ts`): Lists `/`, `/pricing`, `/faq`, `/about`, `/contact`, `/privacy-policy`, `/terms-of-service`, `/refund-policy`, and all 12 `/tools/[slug]` routes.
- `/robots.txt` (`apps/web/src/app/robots.ts`): Allows `/` and disallows `/admin`, `/admin/*`, `/api/*`, `/account`, `/login`, `/register`, `/health`.

## 6. Google Search Console & Analytics Readiness
Set the following public environment variables in production (`apps/web/.env.local` or VPS env):
- `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
- `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=<your-gsc-verification-token>`
- `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX` (optional; GA4 script only loads when set)

### Manual Post-Deployment Steps
1. Deploy the production build and verify `https://yourdomain.com/sitemap.xml` and `https://yourdomain.com/robots.txt`.
2. Add the property in Google Search Console and verify ownership via `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` (or DNS TXT record).
3. Submit `sitemap.xml` in Google Search Console and inspect key tool URLs for indexing.
4. Monitor Core Web Vitals (LCP, INP, CLS) and Index Coverage in Search Console.

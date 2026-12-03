# PDFNext — Technical SEO Architecture

## 1. Domain & Canonical Strategy
- Base URL is controlled by `NEXT_PUBLIC_APP_URL` (defaults to `https://pdfnext.com`) in `apps/web/src/config/seo.ts` (`SITE_URL` and `getCanonicalUrl()`).
- `metadataBase` is configured in `apps/web/src/app/layout.tsx`.
- Every indexable public page exports `alternates.canonical` without trailing slashes.

## 2. Metadata & Keyword Architecture
Each public page targets a distinct search intent to avoid duplicate titles, duplicate descriptions, and keyword cannibalization:
- **Homepage (`/`):** Broad PDF productivity intent (`PDFNext — Free Online PDF Editor, Converter & PDF Tools`, H1: `Everything You Need to Work with PDF Documents`).
- **Tools Directory (`/tools`):** Complete catalog of all 23 browser and server tools.
- **Individual Tool Pages (`/tools/[slug]`):** Dynamic metadata generated from `TOOL_SEO_PROFILES` in `apps/web/src/config/seo.ts`, unique `h1Title`, step-by-step instructions, key features, use cases, supported formats & limitations (`ToolSeoContent.tsx`), tool-specific FAQs, and 4 contextual related tools.
- **Educational Resources (`/resources` & `/resources/[slug]`):** 8 original guides in `apps/web/src/config/resources.ts` covering PDF editing, PDF to Word, compression, merging, OCR, Excel to PDF, searchable PDFs, and file size reduction.
- **Support & Legal Pages:** `/about`, `/contact`, `/faq`, `/pricing`, `/privacy-policy`, `/terms-of-service`, `/refund-policy`.
- **Legacy Aliases:** `/privacy`, `/terms`, `/refund` remain accessible with canonicals pointing to their `-policy` / `-of-service` counterparts and `noindex, follow`.

## 3. Structured Data (JSON-LD)
- **Homepage (`/`):** `Organization` (with `Barak Websoft` parentOrganization) and `WebSite`.
- **Tool Pages (`/tools/[slug]`):** `SoftwareApplication` (with accurate `INR` `0` free-tier offer, no fabricated ratings), `BreadcrumbList`, and `FAQPage` matching visible FAQs.
- **Resource Index (`/resources`):** `BreadcrumbList`.
- **Resource Articles (`/resources/[slug]`):** `Article` and `BreadcrumbList`.

## 4. Sitemap & Robots Configuration
- **Sitemap (`apps/web/src/app/sitemap.ts`):** Dynamically emits `/`, `/tools`, `/pricing`, `/faq`, `/about`, `/contact`, `/resources`, legal canonicals, all 23 `/tools/[slug]` routes, and all 8 `/resources/[slug]` routes.
- **Robots (`apps/web/src/app/robots.ts`):** Allows `/` and disallows `/admin`, `/admin/*`, `/api/*`, `/account`, `/login`, `/register`, `/health`.
- Private routes (`/admin`, `/account`, `/login`, `/register`) also set `robots: { index: false, follow: false }` in Next.js metadata.

## 5. Google Search Console & Analytics Readiness
Configure these optional environment variables in production (`apps/web/.env.local`):
- `NEXT_PUBLIC_APP_URL=https://pdfnext.com`
- `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=<search-console-token>`
- `NEXT_PUBLIC_GA_MEASUREMENT_ID=<G-XXXXXXXXXX>` (GA4 script only loads when set)

### Manual Post-Deployment Steps
1. Verify `https://<your-domain>/sitemap.xml` and `https://<your-domain>/robots.txt` return HTTP 200.
2. Add the property in Google Search Console and verify via `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` or DNS TXT.
3. Submit `sitemap.xml` in Google Search Console and run URL Inspection on `/`, `/tools/edit-pdf`, `/tools/pdf-to-word`, and `/resources`.
4. Monitor Core Web Vitals (LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1) in Search Console.

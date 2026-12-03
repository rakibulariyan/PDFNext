# PDFNext — Architecture & Rebranding Decisions

## ADR-SEO-001: Rebrand Public Surfaces to PDFNext While Preserving Technical Identifiers
- **Context:** Rebranding the product from PDFFlow to PDFNext across UI, metadata, emails, and documentation.
- **Decision:** Update all user-facing strings, titles, Open Graph metadata, SVG logo assets, email templates, and legal copy to `PDFNext`. Preserve internal technical identifiers (`pdfflow_session`, `pdfflow_guest`, database names, API routes, and `PDFFLOW_*` env vars) and add a `localStorage` fallback from `pdfflow-theme` to `pdfnext-theme`.
- **Consequences:** Zero downtime or session invalidation for existing users and deployments.

## ADR-SEO-002: Static-Generated Educational Resources Hub (`/resources`)
- **Context:** Improve organic search visibility for informational PDF queries without generating thin programmatic pages.
- **Decision:** Create `apps/web/src/config/resources.ts` with 8 curated, original guides rendered via `generateStaticParams` at `/resources/[slug]`, complete with `Article` + `BreadcrumbList` JSON-LD and internal links to relevant tools.
- **Consequences:** Fast SSG delivery (strong LCP/CLS) and clean sitemap integration.

## ADR-BRAND-001: Pure Vector SVG Logo System
- **Context:** Prevent layout shifts (CLS) and ensure crisp rendering across light, dark, and monochrome contexts.
- **Decision:** Implement `PdfNextLogo` and `PdfNextIcon` in `apps/web/src/components/brand/PdfNextLogo.tsx` with explicit `width`/`height` attributes, plus static SVGs in `apps/web/public/brand/` and `apps/web/src/app/icon.svg`.
- **Consequences:** Zero external image requests for brand marks and consistent rendering in Header, Footer, Auth, Admin, and PWA manifest.

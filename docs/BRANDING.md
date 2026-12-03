# PDFNext — Brand Identity & Logo System

## 1. Brand Positioning
- **Brand Name:** PDFNext
- **Positioning:** "Your Documents. Smarter. Faster."
- **Description:** PDFNext is an all-in-one online PDF productivity platform that helps users edit, convert, compress, merge, split, organize, sign, and manage PDF documents.
- **Developer Credit:** Developed with 🫀 by [Barak Websoft](https://barakwebsoft.com)

## 2. Color Palette
| Token | Hex | Usage |
|---|---|---|
| Primary Blue | `#0866D9` | Primary brand actions, links, light-mode mark |
| Deep Navy | `#0B2545` | Dark-mode surfaces, wordmark base in light theme |
| Accent Blue | `#35B8FF` | Forward-motion chevron highlight, dark-mode wordmark accent |
| White | `#FFFFFF` | Document silhouette, dark-mode wordmark base |

## 3. SVG Logo System
All primary logo assets are vector SVGs (no raster images or emojis):

### React Component (`apps/web/src/components/brand/PdfNextLogo.tsx`)
- `<PdfNextLogo variant="full" | "icon" theme="auto" | "light" | "dark" | "mono" size="sm" | "md" | "lg" />`
- `<PdfNextIcon />` standalone mark with explicit `width` and `height` attributes to prevent Cumulative Layout Shift (CLS).

### Static SVG Assets (`apps/web/public/brand/` & `apps/web/src/app/icon.svg`)
- `apps/web/src/app/icon.svg` — Browser SVG favicon
- `apps/web/public/brand/pdfnext-icon.svg` — Standalone icon (used by PWA manifest)
- `apps/web/public/brand/pdfnext-logo-light.svg` — Full horizontal logo for light backgrounds
- `apps/web/public/brand/pdfnext-logo-dark.svg` — Full horizontal logo for dark backgrounds
- `apps/web/public/brand/pdfnext-logo-mono.svg` — Monochrome version

### PWA & Social
- `apps/web/src/app/manifest.ts` — Generates `/manifest.webmanifest` with `PDFNext` name, `#0866D9` theme color, `#0B2545` background color, and SVG icon.
- `apps/web/src/app/opengraph-image.tsx` — Generates 1200×630 Open Graph social preview card with PDFNext branding.

## 4. Compatibility & Preserved Identifiers
Internal database names, cookie names (`pdfflow_session`, `pdfflow_guest`), Redis keys, and environment variable names (e.g., `PDFFLOW_PDF_TO_WORD_OCR_ACCESS`) were intentionally preserved so existing sessions, databases, and deployments continue operating without breaking changes.

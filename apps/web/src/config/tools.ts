export type ProcessingMode = "browser" | "server";

export type ToolCategory = "Organize" | "Convert" | "Security" | "Optimize" | "Edit";

export interface ToolDefinition {
  slug: string;
  name: string;
  category: ToolCategory;
  convertDirection?: "to-pdf" | "from-pdf";
  description: string;
  mode: ProcessingMode;
  enabled: boolean;
  maxFiles: number;
  maxSizeMB: number;
  badge?: string;
}

export const CONVERT_TO_PDF_SLUGS = [
  "png-to-pdf",
  "jpg-to-pdf",
  "word-to-pdf",
  "powerpoint-to-pdf",
  "excel-to-pdf",
  "html-to-pdf",
] as const;

export const CONVERT_FROM_PDF_SLUGS = [
  "pdf-to-jpg",
  "pdf-to-png",
  "pdf-to-word",
  "pdf-to-powerpoint",
  "pdf-to-excel",
] as const;

export const OPTIMIZE_PDF_SLUGS = [
  "compress-pdf",
  "repair-pdf",
  "ocr-pdf",
] as const;

export const TOOLS: ToolDefinition[] = [
  // Organize tools (Browser)
  {
    slug: "merge-pdf",
    name: "Merge PDF",
    category: "Organize",
    description: "Combine multiple PDF documents into a single organized file directly in your browser.",
    mode: "browser",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 50,
    badge: "Fast & Private",
  },
  {
    slug: "split-pdf",
    name: "Split PDF",
    category: "Organize",
    description: "Separate specific pages or ranges into distinct PDF documents locally.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
  },
  {
    slug: "organize-pages",
    name: "Organize Pages",
    category: "Organize",
    description: "Reorder, rotate, or delete individual pages with live visual preview.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
  },

  // Convert to PDF (exact target order)
  {
    slug: "png-to-pdf",
    name: "PNG to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Convert one or multiple PNG images into a clean, print-ready PDF directly in your browser.",
    mode: "browser",
    enabled: true,
    maxFiles: 30,
    maxSizeMB: 30,
  },
  {
    slug: "jpg-to-pdf",
    name: "JPG to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Turn JPG and JPEG photos into a single organized PDF document instantly in your browser.",
    mode: "browser",
    enabled: true,
    maxFiles: 30,
    maxSizeMB: 30,
  },
  {
    slug: "word-to-pdf",
    name: "Word to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Convert DOC and DOCX Word documents into high-quality PDF files.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "powerpoint-to-pdf",
    name: "PowerPoint to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Convert PPT and PPTX presentations into PDF while preserving slide layouts.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "excel-to-pdf",
    name: "Excel to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Convert XLSX, XLS, and CSV spreadsheets into clean, paginated PDFs with print and layout controls.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "html-to-pdf",
    name: "HTML to PDF",
    category: "Convert",
    convertDirection: "to-pdf",
    description: "Convert HTML files, ZIP bundles, pasted markup, or public webpage URLs into PDF.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 20,
    badge: "Server Engine",
  },

  // Convert from PDF (exact target order)
  {
    slug: "pdf-to-jpg",
    name: "PDF to JPG",
    category: "Convert",
    convertDirection: "from-pdf",
    description: "Render high-resolution JPG images from PDF pages locally with DPI and quality controls.",
    mode: "browser",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 50,
  },
  {
    slug: "pdf-to-png",
    name: "PDF to PNG",
    category: "Convert",
    convertDirection: "from-pdf",
    description: "Export lossless, high-resolution PNG images from PDF pages in browser memory.",
    mode: "browser",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 50,
  },
  {
    slug: "pdf-to-word",
    name: "PDF to Word",
    category: "Convert",
    convertDirection: "from-pdf",
    description: "Convert PDF text, images, and tables into editable DOCX Word documents.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "pdf-to-powerpoint",
    name: "PDF to PowerPoint",
    category: "Convert",
    convertDirection: "from-pdf",
    description: "Turn PDF pages into editable PPTX PowerPoint slides with preserved tables and images.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "pdf-to-excel",
    name: "PDF to Excel",
    category: "Convert",
    convertDirection: "from-pdf",
    description: "Extract tables, numbers, and structured rows from PDFs into editable XLSX workbooks.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },

  // Edit tools (Browser)
  {
    slug: "edit-pdf",
    name: "Edit & Redact PDF",
    category: "Edit",
    description: "Edit existing PDF text directly, permanently excise & redact sensitive data, or add annotations and signatures locally.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
    badge: "Advanced V2 Engine",
  },
  {
    slug: "watermark-pdf",
    name: "Watermark PDF",
    category: "Edit",
    description: "Stamp customized text or image watermarks with precise opacity and placement.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
  },
  {
    slug: "page-numbers",
    name: "Page Numbers",
    category: "Edit",
    description: "Insert customizable page numbering, headers, and footers.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
  },
  {
    slug: "edit-metadata",
    name: "Edit Metadata",
    category: "Edit",
    description: "View and modify document title, author, subject, and keywords.",
    mode: "browser",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 50,
  },

  // Optimize & Security
  {
    slug: "compress-pdf",
    name: "Compress PDF",
    category: "Optimize",
    description: "Reduce PDF file size with server-grade Ghostscript stream compression.",
    mode: "server",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "repair-pdf",
    name: "Repair PDF",
    category: "Optimize",
    description: "Upload a corrupt PDF and we'll try to fix it. Depending on how much the PDF is damaged, we may be able to recover it partially or completely.",
    mode: "server",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "ocr-pdf",
    name: "OCR PDF",
    category: "Optimize",
    description: "Convert scanned and image-only PDFs into searchable, selectable documents with Standard (Free) or Advanced (Premium) OCR.",
    mode: "server",
    enabled: true,
    maxFiles: 20,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "protect-pdf",
    name: "Protect PDF",
    category: "Security",
    description: "Encrypt and secure your PDF with 128/256-bit AES password encryption.",
    mode: "server",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
  {
    slug: "unlock-pdf",
    name: "Unlock PDF",
    category: "Security",
    description: "Remove security password restrictions when you supply the valid owner password.",
    mode: "server",
    enabled: true,
    maxFiles: 1,
    maxSizeMB: 40,
    badge: "Server Engine",
  },
];

export function getToolsBySlugs(slugs: readonly string[]): ToolDefinition[] {
  return slugs
    .map((slug) => TOOLS.find((t) => t.slug === slug))
    .filter((t): t is ToolDefinition => Boolean(t));
}

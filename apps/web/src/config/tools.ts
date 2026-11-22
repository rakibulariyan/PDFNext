export type ProcessingMode = "browser" | "server";

export interface ToolDefinition {
  slug: string;
  name: string;
  category: "Organize" | "Convert" | "Security" | "Optimize" | "Edit";
  description: string;
  mode: ProcessingMode;
  enabled: boolean;
  maxFiles: number;
  maxSizeMB: number;
  badge?: string;
}

export const TOOLS: ToolDefinition[] = [
  // Browser tools (Phase 1 & 2)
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
    slug: "jpg-to-pdf",
    name: "JPG / PNG to PDF",
    category: "Convert",
    description: "Convert photos and graphics into standard PDF documents instantly.",
    mode: "browser",
    enabled: true,
    maxFiles: 30,
    maxSizeMB: 30,
  },
  {
    slug: "pdf-to-jpg",
    name: "PDF to JPG",
    category: "Convert",
    description: "Render high-resolution JPG images from each page of your PDF.",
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

  // Server tools (Phase 3 & 4)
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

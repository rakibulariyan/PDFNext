export type FaqCategory =
  | "General Questions"
  | "PDF Tools & Features"
  | "File Upload & Processing"
  | "Privacy & Security"
  | "Pricing & Accounts"
  | "Troubleshooting";

export const FAQ_CATEGORIES: readonly FaqCategory[] = [
  "General Questions",
  "PDF Tools & Features",
  "File Upload & Processing",
  "Privacy & Security",
  "Pricing & Accounts",
  "Troubleshooting",
] as const;

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: FaqCategory;
  /** Whether this item is featured in the homepage FAQ preview section */
  featured?: boolean;
  /** Optional search keywords to improve discoverability */
  keywords?: string[];
}

export const FAQS: readonly FaqItem[] = [
  // 1. General Questions
  {
    id: "what-is-PDFNext",
    category: "General Questions",
    question: "What is PDFNext and how does it work?",
    answer:
      "PDFNext is a privacy-first online PDF toolkit with 12+ tools for merging, splitting, organizing, converting, editing, compressing, and protecting PDFs. Most tools run directly inside your web browser using local memory so your files never leave your device, while specialized operations like compression and AES encryption run on isolated temporary servers.",
    featured: true,
    keywords: ["about", "overview", "browser", "server", "how it works"],
  },
  {
    id: "need-account",
    category: "General Questions",
    question: "Do I need to create an account to use PDFNext?",
    answer:
      "No. PDFNext is guest-firstâ€”you can use all basic PDF tools immediately without registering, signing in, or providing an email address. Optional free accounts and Pro subscriptions are available if you want higher server file limits (up to 200 MB), batch processing, or extended 24-hour file retention.",
    featured: true,
    keywords: ["register", "sign up", "login", "guest", "free"],
  },
  {
    id: "supported-devices",
    category: "General Questions",
    question: "Which devices and browsers are supported?",
    answer:
      "PDFNext works on desktop, tablet, and mobile devices using modern web browsers including Chrome, Edge, Firefox, and Safari. No desktop software installation or browser extension is required.",
    keywords: ["mobile", "tablet", "desktop", "chrome", "safari", "firefox", "os"],
  },

  // 2. PDF Tools & Features
  {
    id: "merge-and-split",
    category: "PDF Tools & Features",
    question: "How do Merge PDF and Split PDF work?",
    answer:
      "Merge PDF lets you combine up to 20 PDF files (up to 50 MB each) into a single document directly in your browser, with drag-and-drop reordering. Split PDF lets you extract specific page ranges or separate pages from a PDF locally without uploading anything.",
    keywords: ["merge pdf", "split pdf", "combine", "extract pages", "ranges"],
  },
  {
    id: "compress-pdf-presets",
    category: "PDF Tools & Features",
    question: "How does Compress PDF reduce file size?",
    answer:
      "Compress PDF uses our server-side Ghostscript engine to optimize PDF streams and embedded assets. You can choose between compression presetsâ€”such as screen (smallest file size), ebook (balanced quality), and prepress (high fidelity)â€”depending on whether you need fast sharing or print-ready output.",
    featured: true,
    keywords: ["compress pdf", "reduce size", "ghostscript", "quality", "presets"],
  },
  {
    id: "supported-conversions",
    category: "PDF Tools & Features",
    question: "What file conversions does PDFNext support?",
    answer:
      "You can convert JPG and PNG images into a PDF using JPG / PNG to PDF (up to 30 images at 30 MB each, with fit, portrait, or landscape page options), and render PDF pages into high-resolution JPG images using PDF to JPG. Both conversion tools run 100% locally in your browser.",
    keywords: ["convert", "jpg to pdf", "png to pdf", "pdf to jpg", "image", "formats"],
  },
  {
    id: "edit-and-redact-pdf",
    category: "PDF Tools & Features",
    question: "Can I edit existing text or redact sensitive information in a PDF?",
    answer:
      "Yes. Edit & Redact PDF runs locally in your browser and supports two modes: editing existing PDF text directly in the content stream (with automatic font-size overflow scaling and transparent fallback notices when a font isn't embedded), and adding annotations, shapes, form fields, images, or signatures. Its Redact & Excise workflow permanently removes target text operators from the PDF content stream rather than simply drawing a white box over them.",
    featured: true,
    keywords: ["edit pdf", "redact", "text editing", "signature", "annotate", "whiteout"],
  },
  {
    id: "organize-watermark-metadata",
    category: "PDF Tools & Features",
    question: "What other editing and organization tools are included?",
    answer:
      "Beyond Merge, Split, and Edit & Redact PDF, you can use Organize Pages to reorder, rotate, or delete individual pages; Watermark PDF to stamp text or image watermarks; Page Numbers to add customizable numbering, headers, and footers; and Edit Metadata to view or update title, author, subject, and keywords.",
    keywords: ["organize pages", "rotate", "watermark", "page numbers", "metadata"],
  },

  // 3. File Upload & Processing
  {
    id: "browser-vs-server",
    category: "File Upload & Processing",
    question: "What is the difference between browser-processed and server-processed tools?",
    answer:
      "Browser-processed tools (Merge, Split, Organize Pages, Watermark, JPG/PNG to PDF, PDF to JPG, Page Numbers, Edit Metadata, and Edit & Redact PDF) execute entirely in your browser memoryâ€”0 KB is uploaded. Server-processed tools (Compress PDF, Protect PDF, and Unlock PDF) upload your file over encrypted HTTPS to run specialized Ghostscript or qpdf engines that browsers cannot run natively.",
    featured: true,
    keywords: ["client-side", "server-side", "zero upload", "local", "difference"],
  },
  {
    id: "file-size-limits",
    category: "File Upload & Processing",
    question: "What are the file size and file count limits?",
    answer:
      "Most browser tools accept files up to 50 MB (Merge PDF supports up to 20 files at 50 MB each; JPG / PNG to PDF supports up to 30 images at 30 MB each). Server tools (Compress, Protect, Unlock) support up to 40 MB per file on the Free plan and up to 200 MB per document on the Pro Monthly plan.",
    keywords: ["limit", "size", "mb", "max files", "50 mb", "40 mb", "200 mb"],
  },
  {
    id: "downloads-and-formats",
    category: "File Upload & Processing",
    question: "How do I download processed files and how long are they available?",
    answer:
      "For browser tools, your output is generated in memory and downloaded immediately to your device. For server tools, once background processing finishes, you can download the result right away or delete it immediately. Guest server files are automatically purged after 60 minutes, while Pro subscribers get 24-hour retention.",
    keywords: ["download", "retention", "expiry", "60 minutes", "24 hours", "delete"],
  },

  // 4. Privacy & Security
  {
    id: "file-privacy-storage",
    category: "Privacy & Security",
    question: "Are my PDFs stored on your servers or used for training?",
    answer:
      "No. Browser tools never transmit your files over the network. For server-assisted tools, files are sent over HTTPS to a private temporary directory outside the web root using randomized UUID filenames, never logged for content, and automatically deleted after 60 minutes (24 hours for Pro). We do not use your documents for AI training or analytics.",
    featured: true,
    keywords: ["privacy", "storage", "delete", "auto-purge", "training", "logs"],
  },
  {
    id: "pdf-encryption-unlock",
    category: "Privacy & Security",
    question: "How secure are Protect PDF and Unlock PDF?",
    answer:
      "Protect PDF encrypts your document with 128-bit or 256-bit AES password protection using our server-side engine. Unlock PDF removes security restrictions only when you supply the valid owner passwordâ€”PDFNext does not crack or bypass unknown passwords.",
    keywords: ["encrypt", "aes", "password", "protect pdf", "unlock pdf", "security"],
  },
  {
    id: "validation-and-cookies",
    category: "Privacy & Security",
    question: "How does PDFNext validate uploaded files and protect sessions?",
    answer:
      "Server uploads validate actual file signatures (magic bytes such as %PDF-) rather than trusting file extensions alone, and run in isolated per-job directories with strict timeouts. Sessions use HttpOnly, SameSite=Lax cookies with SHA-256 hashed tokens, and registered accounts use Argon2id password hashing.",
    keywords: ["magic bytes", "cookies", "session", "argon2", "validation", "security"],
  },

  // 5. Pricing & Accounts
  {
    id: "free-vs-pro",
    category: "Pricing & Accounts",
    question: "What is included in the Free plan vs. Pro Monthly?",
    answer:
      "The Free plan (â‚¹0 forever) includes all zero-upload browser tools, server tools up to 40 MB per file, and 60-minute automatic cleanup with no sign-up required. Pro Monthly (â‚¹499/month) expands server limits to 200 MB per document, adds batch processing for up to 10 files, provides a priority worker queue, extends retention to 24 hours, and allows unlimited concurrent server jobs.",
    keywords: ["pricing", "free", "pro", "499", "plan", "batch", "upgrade"],
  },
  {
    id: "billing-and-cancellation",
    category: "Pricing & Accounts",
    question: "How do Razorpay payments and cancellations work?",
    answer:
      "Pro Monthly subscriptions are billed securely via Razorpayâ€”PDFNext never stores your card details. You can cancel your subscription anytime with one click from your Account page, and your subscription remains active through the end of the current billing period.",
    keywords: ["razorpay", "cancel", "refund", "billing", "subscription", "payment"],
  },
  {
    id: "link-guest-history",
    category: "Pricing & Accounts",
    question: "What happens to my guest jobs if I create an account later?",
    answer:
      "When you register or sign in from the same browser session, PDFNext can link your existing guest server jobs to your new registered account so you don't lose access to recently processed files within their retention window.",
    keywords: ["guest", "account", "history", "link", "jobs"],
  },

  // 6. Troubleshooting
  {
    id: "scanned-pdf-editing",
    category: "Troubleshooting",
    question: "Why can't I edit text in a scanned PDF?",
    answer:
      "Scanned PDFs store pages as flat images rather than selectable text operators. PDFNext automatically detects scanned documents in Edit & Redact PDF and notifies you instead of silently running OCR, because OCR is not included in the current version. You can still add new text, highlights, shapes, or signatures on top of scanned pages.",
    keywords: ["scanned", "ocr", "image pdf", "cannot edit text", "not selectable"],
  },
  {
    id: "upload-rejected-or-timeout",
    category: "Troubleshooting",
    question: "Why was my file rejected or why did processing fail?",
    answer:
      "Files are rejected if they exceed the tool's size limit (40 MB Free / 200 MB Pro for server tools, 50 MB for most browser tools), aren't valid PDF/image files (checked via file signature), or are corrupted. For Unlock PDF, ensure you enter the exact owner password. If a large browser operation feels slow, close heavy tabs or try splitting the PDF into smaller ranges first.",
    keywords: ["error", "failed", "rejected", "corrupt", "size limit", "slow", "timeout"],
  },
  {
    id: "font-substitution-notice",
    category: "Troubleshooting",
    question: "Why did a font look slightly different after editing existing PDF text?",
    answer:
      "Some PDFs use embedded subset fonts that do not contain every character you type in a replacement. When that happens, PDFNext transparently notifies you and applies a clean open-source fallback font rather than silently altering your document without warning.",
    keywords: ["font", "fallback", "substitution", "edit text", "appearance"],
  },
] as const;

export const FEATURED_FAQS: readonly FaqItem[] = FAQS.filter((item) => item.featured);

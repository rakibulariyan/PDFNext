export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://pdfflow.com"
).replace(/\/+$/, "");

export function getCanonicalUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return normalized === "/" ? SITE_URL : `${SITE_URL}${normalized}`;
}

export interface ToolSeoFaq {
  question: string;
  answer: string;
}

export interface ToolSeoProfile {
  slug: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  seoTitle: string;
  metaDescription: string;
  h1Title: string;
  intro: string;
  howItWorks: string;
  steps: string[];
  features: string[];
  useCases: string[];
  faqs: ToolSeoFaq[];
  relatedSlugs: string[];
}

export const TOOL_SEO_PROFILES: Record<string, ToolSeoProfile> = {
  "merge-pdf": {
    slug: "merge-pdf",
    primaryKeyword: "merge pdf online",
    secondaryKeywords: ["combine pdf files", "join pdf documents", "merge pdf in browser"],
    seoTitle: "Merge PDF Online — Combine Multiple PDF Files Locally | PDFFlow",
    metaDescription:
      "Combine up to 20 PDF files (50 MB each) into one organized document directly in your browser. Reorder pages, preview thumbnails, and download with zero server upload.",
    h1Title: "Merge PDF Files Online",
    intro:
      "Combining separate PDF reports, invoices, or scanned handouts into a single clean document shouldn't require uploading sensitive files to an unknown server. PDFFlow's Merge PDF tool joins multiple PDFs directly inside your browser memory.",
    howItWorks:
      "Powered by pdf-lib and PDF.js, Merge PDF reads your selected documents locally on your device, lets you drag-and-drop reorder files or sort alphabetically, and writes a single combined PDF binary straight to your downloads—with 0 KB transferred over the network.",
    steps: [
      "Drop up to 20 PDF files (up to 50 MB each) into the workspace or select them from your device.",
      "Drag cards to reorder documents, sort A–Z, or preview individual files before merging.",
      "Click Merge PDF to assemble the combined document locally in browser memory.",
      "Rename if needed and download your merged PDF immediately.",
    ],
    features: [
      "100% client-side execution with zero server upload",
      "Supports up to 20 PDF files at up to 50 MB per file",
      "Visual thumbnail cards with drag-and-drop and alphabetical sorting",
      "No account or sign-up required",
    ],
    useCases: [
      "Combining monthly financial statements and receipts into one packet",
      "Assembling multi-chapter reports or academic submissions",
      "Joining signed contract pages with supporting appendices",
    ],
    faqs: [
      {
        question: "How many PDF files can I merge at once?",
        answer:
          "You can merge up to 20 PDF files in a single session, with each file up to 50 MB in size.",
      },
      {
        question: "Are my PDFs uploaded to a server when merging?",
        answer:
          "No. Merge PDF runs entirely inside your browser using pdf-lib, so your files never leave your device.",
      },
      {
        question: "Can I change the order of files before merging?",
        answer:
          "Yes. You can drag and drop document cards into any order or use the alphabetical sort control before clicking Merge PDF.",
      },
    ],
    relatedSlugs: ["split-pdf", "organize-pages", "compress-pdf", "page-numbers"],
  },

  "split-pdf": {
    slug: "split-pdf",
    primaryKeyword: "split pdf online",
    secondaryKeywords: ["extract pages from pdf", "separate pdf pages", "split pdf by range"],
    seoTitle: "Split PDF Online — Extract Specific Pages & Ranges | PDFFlow",
    metaDescription:
      "Separate specific pages or custom page ranges from any PDF up to 50 MB directly in your browser. Fast local extraction with no registration required.",
    h1Title: "Split PDF & Extract Pages",
    intro:
      "When you only need a few pages from a large manual, contract, or e-book, sending the entire file is slow and cluttersome. Split PDF lets you extract exact page numbers or custom ranges into a focused PDF.",
    howItWorks:
      "Your PDF (up to 50 MB) is parsed locally in your browser using pdf-lib. Selected page indices are copied into a brand-new PDF document without modifying your original file or uploading anything to a server.",
    steps: [
      "Select or drop a single PDF file (up to 50 MB) into the Split PDF workspace.",
      "Specify the page ranges or individual pages you want to extract.",
      "Run the split operation locally in your browser.",
      "Download the newly extracted PDF document.",
    ],
    features: [
      "Local browser processing with zero file upload",
      "Custom page range selection (e.g., 1-3, 5, 8-10)",
      "Preserves original vector text and page formatting",
      "Supports PDFs up to 50 MB with no sign-up required",
    ],
    useCases: [
      "Extracting a single invoice or signature page from a multi-page packet",
      "Sharing specific chapters from a large reference manual",
      "Removing cover or appendix pages before emailing a document",
    ],
    faqs: [
      {
        question: "Does splitting a PDF alter my original file?",
        answer:
          "No. Your original file remains untouched on your device, and PDFFlow creates a new PDF containing only your selected pages.",
      },
      {
        question: "What is the file size limit for Split PDF?",
        answer: "Split PDF supports documents up to 50 MB directly in your browser.",
      },
      {
        question: "Can I extract non-consecutive pages?",
        answer:
          "Yes, you can specify both individual page numbers and comma-separated page ranges.",
      },
    ],
    relatedSlugs: ["merge-pdf", "organize-pages", "page-numbers", "compress-pdf"],
  },

  "organize-pages": {
    slug: "organize-pages",
    primaryKeyword: "organize pdf pages",
    secondaryKeywords: ["reorder pdf pages", "rotate pdf pages", "delete pdf pages"],
    seoTitle: "Organize PDF Pages — Reorder, Rotate & Delete Pages | PDFFlow",
    metaDescription:
      "Visually reorder, rotate (90°, 180°, 270°), or delete individual PDF pages directly in your browser with live page thumbnails. Up to 50 MB, zero upload.",
    h1Title: "Organize, Reorder & Rotate PDF Pages",
    intro:
      "Scanned packets and exported decks often arrive with upside-down pages, blank sheets, or out-of-order sections. Organize Pages gives you a visual grid of every page so you can fix layout issues in seconds.",
    howItWorks:
      "PDF.js renders crisp local thumbnails for every page in your browser, while pdf-lib applies your exact page order, rotation angles, and deletions into a clean output PDF without uploading your document.",
    steps: [
      "Upload a PDF (up to 50 MB) into the local browser workspace.",
      "Drag thumbnails to reorder pages, click rotate controls, or remove unwanted pages.",
      "Apply your changes to rebuild the PDF locally.",
      "Preview the result and download your organized PDF.",
    ],
    features: [
      "Live visual thumbnail grid powered by PDF.js",
      "Reorder pages, rotate in 90-degree increments, and delete pages",
      "100% browser-based processing up to 50 MB",
      "Instant download with no server transfer",
    ],
    useCases: [
      "Fixing sideways or upside-down scanned pages",
      "Removing blank separator pages from exported reports",
      "Rearranging presentation slides exported as PDF",
    ],
    faqs: [
      {
        question: "Can I rotate only one page instead of the whole PDF?",
        answer:
          "Yes. Each page thumbnail has independent rotation and deletion controls.",
      },
      {
        question: "Does Organize Pages upload my PDF?",
        answer:
          "No. Rendering and page reconstruction happen entirely inside your browser.",
      },
      {
        question: "What is the maximum file size?",
        answer: "Organize Pages supports PDF files up to 50 MB.",
      },
    ],
    relatedSlugs: ["merge-pdf", "split-pdf", "page-numbers", "edit-pdf"],
  },

  "watermark-pdf": {
    slug: "watermark-pdf",
    primaryKeyword: "watermark pdf online",
    secondaryKeywords: ["add watermark to pdf", "stamp pdf confidential", "pdf watermark tool"],
    seoTitle: "Watermark PDF Online — Add Text & Image Stamps Locally | PDFFlow",
    metaDescription:
      "Stamp custom text or image watermarks onto your PDF with adjustable opacity, rotation, and placement directly in your browser. Up to 50 MB, zero server upload.",
    h1Title: "Add Watermark to PDF",
    intro:
      "Mark drafts, confidential agreements, or portfolio proofs clearly before sharing. Watermark PDF lets you stamp vector text or image watermarks across your document with full control over opacity and angle.",
    howItWorks:
      "Using pdf-lib in your browser, PDFFlow embeds your watermark directly onto each page of your PDF with your chosen color, rotation, and transparency—without transmitting your file to any server.",
    steps: [
      "Select a PDF file (up to 50 MB) in your browser.",
      "Enter your watermark text or choose stamp styling, opacity, rotation, and color.",
      "Apply the watermark locally to all pages.",
      "Download the watermarked PDF immediately.",
    ],
    features: [
      "Customizable text, opacity, angle, and color",
      "Vector rendering via pdf-lib for sharp output at any zoom",
      "Zero-upload local browser execution",
      "Supports PDFs up to 50 MB without registration",
    ],
    useCases: [
      "Marking legal or financial drafts as CONFIDENTIAL or DRAFT",
      "Adding brand attribution to downloadable guides",
      "Labeling sample invoices or proposals before approval",
    ],
    faqs: [
      {
        question: "Can I adjust watermark transparency?",
        answer:
          "Yes, you can configure opacity so the watermark remains clearly visible without obscuring underlying text.",
      },
      {
        question: "Are my confidential drafts uploaded to PDFFlow?",
        answer: "No. Watermarking runs 100% locally in your browser.",
      },
      {
        question: "Will the watermark appear on every page?",
        answer:
          "Yes, the configured watermark is stamped consistently across the pages of your document.",
      },
    ],
    relatedSlugs: ["protect-pdf", "page-numbers", "edit-pdf", "merge-pdf"],
  },

  "jpg-to-pdf": {
    slug: "jpg-to-pdf",
    primaryKeyword: "jpg to pdf converter",
    secondaryKeywords: ["png to pdf", "convert images to pdf", "photos to pdf online"],
    seoTitle: "JPG & PNG to PDF Converter — Turn Images into PDF Locally | PDFFlow",
    metaDescription:
      "Convert up to 30 JPG or PNG images (30 MB each) into a single PDF directly in your browser. Choose fit, A4 portrait, or landscape layout with zero upload.",
    h1Title: "Convert JPG & PNG Images to PDF",
    intro:
      "Turn scanned receipts, whiteboard photos, ID documents, or design mockups into a clean, shareable PDF. JPG / PNG to PDF compiles multiple images into one document without uploading your photos.",
    howItWorks:
      "Your browser reads each JPG or PNG image locally, orders them according to your sequence, and embeds them into PDF pages using pdf-lib with your selected page orientation (auto-fit, portrait, or landscape).",
    steps: [
      "Drop up to 30 JPG or PNG images (up to 30 MB each) into the tool.",
      "Reorder images and choose Auto-Fit, Portrait, or Landscape page layout.",
      "Click Convert to generate your PDF locally in browser memory.",
      "Download your compiled PDF document.",
    ],
    features: [
      "Supports both JPG/JPEG and PNG image formats",
      "Up to 30 images per PDF (30 MB per image)",
      "Auto-fit, A4 portrait, and landscape page sizing",
      "100% local browser conversion with zero server upload",
    ],
    useCases: [
      "Compiling photographed receipts into an expense report PDF",
      "Turning scanned handwritten notes into a single study packet",
      "Packaging PNG screenshots or mockups for client review",
    ],
    faqs: [
      {
        question: "Which image formats are supported?",
        answer: "JPG/JPEG and PNG images are supported.",
      },
      {
        question: "How many images can I convert into one PDF?",
        answer: "You can combine up to 30 images (up to 30 MB each) in a single PDF.",
      },
      {
        question: "Are my photos uploaded to a server?",
        answer: "No. Image-to-PDF conversion happens completely inside your browser.",
      },
    ],
    relatedSlugs: ["pdf-to-jpg", "merge-pdf", "compress-pdf", "organize-pages"],
  },

  "pdf-to-jpg": {
    slug: "pdf-to-jpg",
    primaryKeyword: "pdf to jpg converter",
    secondaryKeywords: ["convert pdf pages to jpg", "pdf to image online", "export pdf as jpg"],
    seoTitle: "PDF to JPG Converter — Export High-Resolution Page Images | PDFFlow",
    metaDescription:
      "Render every page of your PDF as a high-resolution JPG image directly in your browser. Supports PDFs up to 50 MB with zero server upload.",
    h1Title: "Convert PDF Pages to JPG Images",
    intro:
      "Need to embed a PDF page inside a slide deck, social post, or CMS that only accepts image files? PDF to JPG renders crisp, high-resolution JPG images from each page of your PDF locally.",
    howItWorks:
      "PDF.js renders each page onto an HTML5 canvas at high resolution inside your browser and exports clean JPG images directly to your device—without sending your document to any server.",
    steps: [
      "Select or drop a PDF file (up to 50 MB) into PDF to JPG.",
      "Wait briefly while your browser renders each page locally.",
      "Preview the generated JPG page images.",
      "Download individual page images or save them to your device.",
    ],
    features: [
      "High-resolution 2x scale canvas rendering via PDF.js",
      "100% client-side processing with zero upload",
      "Supports multi-page PDFs up to 50 MB",
      "Works on desktop and mobile browsers",
    ],
    useCases: [
      "Inserting PDF charts or diagrams into presentations and docs",
      "Creating image previews of flyers, menus, or brochures",
      "Extracting visual assets from exported PDF reports",
    ],
    faqs: [
      {
        question: "Are PDF pages rendered in high quality?",
        answer:
          "Yes. Pages are rendered at 2x scale via PDF.js for sharp text and graphics.",
      },
      {
        question: "Is my PDF uploaded during conversion?",
        answer: "No. Rendering runs locally in your browser.",
      },
      {
        question: "What is the file size limit?",
        answer: "PDF to JPG supports PDFs up to 50 MB.",
      },
    ],
    relatedSlugs: ["jpg-to-pdf", "split-pdf", "organize-pages", "compress-pdf"],
  },

  "page-numbers": {
    slug: "page-numbers",
    primaryKeyword: "add page numbers to pdf",
    secondaryKeywords: ["pdf page numbering", "insert page numbers pdf", "pdf headers and footers"],
    seoTitle: "Add Page Numbers to PDF — Custom Placement & Formatting | PDFFlow",
    metaDescription:
      "Insert customizable page numbers into any PDF up to 50 MB directly in your browser. Choose position, format, and font with zero server upload.",
    h1Title: "Add Page Numbers to PDF",
    intro:
      "Long reports, legal filings, and manuals are much easier to navigate when every page is clearly numbered. Page Numbers stamps clean, consistent numbering onto your PDF in seconds.",
    howItWorks:
      "Running locally via pdf-lib, Page Numbers calculates page dimensions for each sheet and draws your chosen numbering format and placement directly into the PDF without uploading your file.",
    steps: [
      "Load your PDF document (up to 50 MB) into the browser tool.",
      "Select page number placement, numbering format, and font options.",
      "Apply page numbers locally in browser memory.",
      "Download the numbered PDF.",
    ],
    features: [
      "Configurable placement (header or footer positions)",
      "Multiple numbering formats and clean typography",
      "Zero-upload client-side processing up to 50 MB",
      "Preserves existing text and layout",
    ],
    useCases: [
      "Numbering merged reports and board packets",
      "Preparing academic papers, theses, and manuals",
      "Adding reference numbering to legal exhibits",
    ],
    faqs: [
      {
        question: "Can I choose where the page numbers appear?",
        answer:
          "Yes, you can configure placement and format before generating the numbered PDF.",
      },
      {
        question: "Does this work after merging multiple PDFs?",
        answer:
          "Yes. Merging documents first with Merge PDF and then adding Page Numbers is a common workflow.",
      },
      {
        question: "Are my files uploaded?",
        answer: "No. All numbering is performed locally in your browser.",
      },
    ],
    relatedSlugs: ["merge-pdf", "organize-pages", "watermark-pdf", "edit-metadata"],
  },

  "edit-metadata": {
    slug: "edit-metadata",
    primaryKeyword: "edit pdf metadata",
    secondaryKeywords: ["change pdf title author", "pdf properties editor", "update pdf keywords"],
    seoTitle: "Edit PDF Metadata — Update Title, Author, Subject & Keywords | PDFFlow",
    metaDescription:
      "View and update PDF document properties including Title, Author, Subject, and Keywords directly in your browser. Up to 50 MB, zero server upload.",
    h1Title: "Edit PDF Metadata & Properties",
    intro:
      "PDF files often carry outdated author names, generic software titles, or missing keywords that show up in browser tabs and search indexes. Edit Metadata lets you inspect and update document properties cleanly.",
    howItWorks:
      "PDFFlow loads your PDF's info dictionary locally in the browser using pdf-lib, displays existing fields, and writes your updated Title, Author, Subject, and Keywords directly into the saved file.",
    steps: [
      "Open a PDF file (up to 50 MB) in the Edit Metadata tool.",
      "Inspect the current Title, Author, Subject, and Keywords fields.",
      "Edit the metadata properties as needed.",
      "Save and download your updated PDF.",
    ],
    features: [
      "Inspect and edit Title, Author, Subject, and Keywords",
      "100% client-side processing with zero upload",
      "Instant save without re-rendering page content",
      "Supports PDFs up to 50 MB",
    ],
    useCases: [
      "Setting clean document titles before publishing PDFs online",
      "Removing personal or legacy author names from shared files",
      "Adding descriptive keywords for internal document archives",
    ],
    faqs: [
      {
        question: "Does editing metadata change the visual pages of my PDF?",
        answer:
          "No. Only the PDF metadata properties are updated; page text and graphics remain unchanged.",
      },
      {
        question: "Is my file uploaded to inspect its metadata?",
        answer: "No. Metadata reading and writing happen locally in your browser.",
      },
      {
        question: "Which metadata fields can I edit?",
        answer: "You can view and update Title, Author, Subject, and Keywords.",
      },
    ],
    relatedSlugs: ["edit-pdf", "protect-pdf", "watermark-pdf", "page-numbers"],
  },

  "edit-pdf": {
    slug: "edit-pdf",
    primaryKeyword: "edit pdf online",
    secondaryKeywords: ["redact pdf text", "sign pdf online", "edit existing pdf text"],
    seoTitle: "Edit & Redact PDF Online — Edit Text, Sign & Excise Data | PDFFlow",
    metaDescription:
      "Edit existing PDF text in place, permanently redact sensitive text from content streams, or add signatures, shapes, and annotations locally in your browser.",
    h1Title: "Edit & Redact PDF Documents",
    intro:
      "Most online editors only let you paste text boxes over a page. PDFFlow's Edit & Redact PDF includes both an annotation/signature studio and an in-place content-stream text editing and redaction engine—running locally in your browser.",
    howItWorks:
      "Choose between Edit Existing Text (which parses PDF content stream operators to replace text in place or permanently excise redacted text) and Annotate & Mark (for adding new text, signatures, shapes, links, form fields, and highlights). Scanned PDFs are detected automatically and flagged clearly since OCR is not included.",
    steps: [
      "Load a PDF (up to 50 MB) into the Edit & Redact PDF workspace.",
      "Select existing text to edit/redact in place, or use the top toolbar to add text, signatures, shapes, or annotations.",
      "Review any font-fallback or scanned-document notices shown in the editor.",
      "Apply changes and download your updated PDF locally.",
    ],
    features: [
      "In-place existing text replacement with automatic overflow scaling",
      "Genuine content-stream text excision for redaction (not just white boxes)",
      "Draw, type, or upload signatures, plus shapes, links, and form fields",
      "Automatic scanned-PDF detection and transparent font-fallback notices",
    ],
    useCases: [
      "Correcting typos or updating dates in an existing PDF without source files",
      "Permanently excising sensitive names or numbers before sharing",
      "Signing agreements and filling out simple PDF forms in the browser",
    ],
    faqs: [
      {
        question: "How is Redact & Excise different from Whiteout?",
        answer:
          "Whiteout places a visual rectangle on top of the page, while Redact & Excise permanently removes the underlying text operators from the PDF content stream.",
      },
      {
        question: "Can I edit text in a scanned PDF?",
        answer:
          "Scanned PDFs store pages as flat images rather than text operators. PDFFlow detects scanned PDFs and notifies you, though you can still add new text, highlights, or signatures on top.",
      },
      {
        question: "Are my documents uploaded while editing?",
        answer: "No. All editing, signing, and redaction run locally in your browser.",
      },
    ],
    relatedSlugs: ["protect-pdf", "watermark-pdf", "organize-pages", "edit-metadata"],
  },

  "compress-pdf": {
    slug: "compress-pdf",
    primaryKeyword: "compress pdf online",
    secondaryKeywords: ["reduce pdf file size", "shrink pdf", "pdf compressor"],
    seoTitle: "Compress PDF Online — Reduce PDF File Size with Presets | PDFFlow",
    metaDescription:
      "Shrink large PDF files using server-grade Ghostscript stream compression with screen, ebook, and prepress presets. Up to 40 MB Free or 200 MB Pro.",
    h1Title: "Compress PDF File Size",
    intro:
      "Large PDFs bounce from email attachments and slow down portal uploads. Compress PDF optimizes internal PDF streams and embedded assets so your documents are lighter and faster to share.",
    howItWorks:
      "Because browsers cannot run full Ghostscript stream optimization natively, Compress PDF transmits your file over HTTPS to an isolated server worker running Ghostscript with your chosen preset (screen, ebook, or prepress). Guest files auto-purge within 60 minutes (24 hours for Pro), or you can delete immediately after download.",
    steps: [
      "Upload your PDF (up to 40 MB Free, or up to 200 MB with Pro Monthly).",
      "Choose a compression preset: Screen (smallest), Ebook (balanced), or Prepress (high fidelity).",
      "Wait for the background worker to complete stream optimization.",
      "Download your compressed PDF and optionally click Delete Files Now.",
    ],
    features: [
      "Server-grade Ghostscript stream optimization",
      "Three quality presets: Screen, Ebook, and Prepress",
      "Up to 40 MB Free (no account needed) or 200 MB on Pro Monthly",
      "Automatic 60-minute guest file purge and instant delete control",
    ],
    useCases: [
      "Shrinking scanned applications to meet strict upload portal limits",
      "Reducing PDF attachment size before sending client proposals",
      "Optimizing multi-page brochures for faster web downloads",
    ],
    faqs: [
      {
        question: "Which compression preset should I choose?",
        answer:
          "Use Ebook for a balanced mix of size and readability, Screen for the smallest file size, or Prepress when print fidelity matters most.",
      },
      {
        question: "How long are uploaded files kept on the server?",
        answer:
          "Guest and Free files are automatically purged within 60 minutes (or immediately if you click Delete Files Now). Pro accounts have 24-hour retention.",
      },
      {
        question: "What is the maximum file size for Compress PDF?",
        answer:
          "Free users can compress PDFs up to 40 MB; Pro Monthly subscribers can upload up to 200 MB.",
      },
    ],
    relatedSlugs: ["merge-pdf", "split-pdf", "protect-pdf", "jpg-to-pdf"],
  },

  "protect-pdf": {
    slug: "protect-pdf",
    primaryKeyword: "protect pdf with password",
    secondaryKeywords: ["encrypt pdf online", "password protect pdf", "aes pdf encryption"],
    seoTitle: "Protect PDF with Password — 128/256-Bit AES Encryption | PDFFlow",
    metaDescription:
      "Lock sensitive PDFs with 128-bit or 256-bit AES password encryption. Up to 40 MB Free or 200 MB Pro, with automatic 60-minute server file cleanup.",
    h1Title: "Password Protect & Encrypt PDF",
    intro:
      "Before emailing tax records, legal contracts, or HR documents, adding a password ensures only intended recipients can open the file. Protect PDF applies industry-standard AES encryption.",
    howItWorks:
      "Your PDF is uploaded over encrypted HTTPS to an isolated server worker powered by qpdf, which applies 128-bit or 256-bit AES encryption with your password. Temporary files are automatically purged within 60 minutes (24 hours for Pro).",
    steps: [
      "Upload the PDF you want to secure (up to 40 MB Free / 200 MB Pro).",
      "Enter a strong password to lock the document.",
      "Submit the job to encrypt the PDF using our isolated server engine.",
      "Download your password-protected PDF and delete temporary server files if desired.",
    ],
    features: [
      "128-bit / 256-bit AES PDF encryption via qpdf",
      "No registration required for files up to 40 MB",
      "Encrypted HTTPS transfer and isolated temporary storage",
      "60-minute automatic file cleanup (24 hours for Pro)",
    ],
    useCases: [
      "Securing financial statements, payslips, and tax returns",
      "Protecting confidential contracts before emailing",
      "Restricting unauthorized access to internal HR documents",
    ],
    faqs: [
      {
        question: "Can PDFFlow recover my PDF if I forget the password?",
        answer:
          "No. We do not store your document passwords, so please keep your password in a safe place.",
      },
      {
        question: "What encryption standard is used?",
        answer: "Protect PDF uses 128-bit or 256-bit AES encryption via qpdf.",
      },
      {
        question: "Are my files deleted after encryption?",
        answer:
          "Yes. Guest files auto-purge within 60 minutes, or immediately when you click Delete Files Now.",
      },
    ],
    relatedSlugs: ["unlock-pdf", "edit-pdf", "watermark-pdf", "compress-pdf"],
  },

  "unlock-pdf": {
    slug: "unlock-pdf",
    primaryKeyword: "unlock pdf online",
    secondaryKeywords: ["remove pdf password", "decrypt pdf with password", "unlock secured pdf"],
    seoTitle: "Unlock PDF Online — Remove Known Password Restrictions | PDFFlow",
    metaDescription:
      "Remove password restrictions from a PDF when you know the valid owner password. Up to 40 MB Free or 200 MB Pro, with 60-minute automatic server cleanup.",
    h1Title: "Unlock Password-Protected PDF",
    intro:
      "Repeatedly typing a password every time you open or print an archived statement slows down your workflow. Unlock PDF removes security restrictions when you supply the valid password.",
    howItWorks:
      "You upload your secured PDF over HTTPS and provide the valid owner/open password. Our isolated qpdf worker verifies the password and outputs an unrestricted copy. PDFFlow does not crack or bypass unknown passwords.",
    steps: [
      "Upload your password-protected PDF (up to 40 MB Free / 200 MB Pro).",
      "Enter the valid password for the document.",
      "Run the unlock job on our isolated server worker.",
      "Download the unlocked PDF and optionally trigger immediate file deletion.",
    ],
    features: [
      "Clean restriction removal using qpdf when valid password is supplied",
      "Strict password verification (returns an error on invalid passwords)",
      "Up to 40 MB Free / 200 MB Pro file size support",
      "Automatic 60-minute cleanup and immediate delete control",
    ],
    useCases: [
      "Removing repetitive open passwords from bank or utility statements you own",
      "Preparing an authorized document for merging or page organization",
      "Creating an unrestricted archive copy for internal records",
    ],
    faqs: [
      {
        question: "Can Unlock PDF open a file if I don't know the password?",
        answer:
          "No. You must provide the valid password. PDFFlow does not crack or bypass unknown passwords.",
      },
      {
        question: "What happens if I enter the wrong password?",
        answer:
          "The server engine safely rejects the job with an invalid password error and does not modify your file.",
      },
      {
        question: "How long is the unlocked file stored?",
        answer:
          "Guest files are automatically purged within 60 minutes, or immediately if you click Delete Files Now.",
      },
    ],
    relatedSlugs: ["protect-pdf", "merge-pdf", "split-pdf", "compress-pdf"],
  },
};

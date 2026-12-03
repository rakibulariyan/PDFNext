export interface ResourceSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface ResourceArticle {
  slug: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  category: "Editing" | "Conversion" | "Optimization" | "Organization" | "OCR";
  readingTime: string;
  publishedAt: string;
  updatedAt: string;
  summary: string;
  primaryToolSlug: string;
  relatedToolSlugs: string[];
  sections: ResourceSection[];
}

export const RESOURCE_ARTICLES: ResourceArticle[] = [
  {
    slug: "how-to-edit-pdf-files-online",
    title: "How to Edit PDF Files Online",
    seoTitle: "How to Edit PDF Files Online Without Installing Software | PDFNext",
    metaDescription:
      "Learn how to edit existing PDF text, add annotations, insert signatures, and permanently redact sensitive information directly in your browser with PDFNext.",
    category: "Editing",
    readingTime: "5 min read",
    publishedAt: "2026-11-15",
    updatedAt: "2026-12-01",
    summary:
      "A practical guide to editing existing text, adding new text blocks, signing pages, and redacting sensitive content in PDF documents without desktop software.",
    primaryToolSlug: "edit-pdf",
    relatedToolSlugs: ["edit-pdf", "watermark-pdf", "page-numbers", "edit-metadata"],
    sections: [
      {
        heading: "Editing Existing Text vs. Adding New Text",
        paragraphs: [
          "Not all PDF editors work the same way. Adding a text box on top of a page is useful for filling out forms, while editing existing text requires modifying the underlying PDF text operators at their original coordinates.",
          "With PDFNext's Edit & Redact PDF tool, you can select existing text blocks directly on the page to update wording, adjust font size or color, or reposition content, while keeping everything inside your browser.",
        ],
      },
      {
        heading: "Step-by-Step: Edit a PDF in Your Browser",
        paragraphs: [
          "Follow these steps to make clean edits without uploading your document to an external server:",
        ],
        bullets: [
          "Open the Edit & Redact PDF tool and select a PDF up to 50 MB from your device.",
          "Click any existing text block to edit it inline, or switch to Add Text to place new text anywhere on the page.",
          "Use the floating toolbar to adjust font family, size, color, or alignment, or add signatures, shapes, and highlights.",
          "For confidential data, use the Redact & Excise option so the underlying text bytes are permanently removed rather than merely covered.",
          "Click Save & Download to export your updated PDF.",
        ],
      },
      {
        heading: "What to Know About Scanned PDFs and Fonts",
        paragraphs: [
          "If a PDF was created by a scanner or camera, its pages contain images rather than selectable text. In that case, run OCR PDF first to make the text recognizable before editing.",
          "When a document uses a subsetted or proprietary font that does not include the new characters you type, PDFNext notifies you when a standard fallback font is used so there are no silent surprises.",
        ],
      },
    ],
  },
  {
    slug: "how-to-convert-pdf-to-word",
    title: "How to Convert PDF to Word",
    seoTitle: "How to Convert PDF to Word (DOCX) Online — Tips & Limits | PDFNext",
    metaDescription:
      "Convert PDF documents to editable Word (DOCX) files online. Understand how layout preservation, tables, and scanned PDFs affect conversion quality.",
    category: "Conversion",
    readingTime: "4 min read",
    publishedAt: "2026-11-18",
    updatedAt: "2026-12-01",
    summary:
      "Understand how PDF to Word conversion reconstructs paragraphs and tables, how to convert files with PDFNext, and what to check after downloading your DOCX.",
    primaryToolSlug: "pdf-to-word",
    relatedToolSlugs: ["pdf-to-word", "word-to-pdf", "ocr-pdf", "edit-pdf"],
    sections: [
      {
        heading: "Why Converting PDF to Word Requires Structure Reconstruction",
        paragraphs: [
          "PDF files store visual positioning instructions—exact coordinates for glyphs, lines, and images—rather than flowing Word paragraphs. Converting a PDF back into DOCX means reconstructing paragraphs, headings, lists, and tables from those coordinates.",
          "PDFNext's PDF to Word converter processes your file in an isolated server worker and automatically purges temporary files after 60 minutes.",
        ],
      },
      {
        heading: "How to Convert a PDF to DOCX",
        paragraphs: [
          "You can convert single or batch PDFs into editable Word documents in a few steps:",
        ],
        bullets: [
          "Open the PDF to Word tool and upload one or more PDF files.",
          "Wait for the server conversion queue to reconstruct text, tables, and embedded images.",
          "Download the resulting DOCX file (or ZIP archive for batch jobs) and review formatting in Microsoft Word or LibreOffice.",
        ],
      },
      {
        heading: "Realistic Expectations & Scanned Documents",
        paragraphs: [
          "Documents with clean digital text and standard tables convert reliably, while complex multi-column magazine layouts or decorative fonts may require minor manual adjustments in Word.",
          "If your PDF is a flat scan with no selectable text layer, run OCR PDF first or enable OCR options so text can be extracted rather than embedded as a static image.",
        ],
      },
    ],
  },
  {
    slug: "how-to-compress-pdf-without-losing-quality",
    title: "How to Compress PDF Without Losing Too Much Quality",
    seoTitle: "How to Compress PDF Without Losing Too Much Quality | PDFNext",
    metaDescription:
      "Learn how to balance PDF file size reduction and visual clarity using compression presets in PDFNext.",
    category: "Optimization",
    readingTime: "4 min read",
    publishedAt: "2026-11-20",
    updatedAt: "2026-12-01",
    summary:
      "A practical look at how PDF compression presets affect images, embedded fonts, and text sharpness—and how to pick the right level for email, web, or print.",
    primaryToolSlug: "compress-pdf",
    relatedToolSlugs: ["compress-pdf", "split-pdf", "merge-pdf", "repair-pdf"],
    sections: [
      {
        heading: "What Makes a PDF File Large?",
        paragraphs: [
          "Most oversized PDFs are caused by uncompressed high-resolution photographs, embedded font subsets repeated across merged files, or redundant object streams.",
          "Pure vector text takes very little space, which is why downsampling images and optimizing PDF streams can shrink a file dramatically without blurring readable text.",
        ],
      },
      {
        heading: "Choosing the Right Compression Preset",
        paragraphs: [
          "PDFNext's Compress PDF tool uses Ghostscript stream optimization with presets tailored to different destinations:",
        ],
        bullets: [
          "Screen (maximum reduction): Ideal for email attachments and quick web previews where smaller file size matters most.",
          "Ebook (balanced): A strong default for reports, resumes, and slide decks—keeps diagrams and text crisp while noticeably reducing size.",
          "Prepress (high quality): Preserves higher image DPI for documents intended for office or commercial printing.",
        ],
      },
      {
        heading: "Additional Ways to Keep Quality High",
        paragraphs: [
          "If a PDF is still too large after balanced compression, consider splitting out unnecessary appendix pages with Split PDF rather than over-compressing key charts or signatures.",
        ],
      },
    ],
  },
  {
    slug: "how-to-merge-multiple-pdf-files",
    title: "How to Merge Multiple PDF Files",
    seoTitle: "How to Merge Multiple PDF Files Online in Your Browser | PDFNext",
    metaDescription:
      "Combine multiple PDF reports, invoices, or scans into one clean PDF document directly in your browser using PDFNext.",
    category: "Organization",
    readingTime: "3 min read",
    publishedAt: "2026-11-22",
    updatedAt: "2026-12-01",
    summary:
      "How to combine up to 20 PDF files locally in your browser, reorder them cleanly, and add page numbers for a unified final packet.",
    primaryToolSlug: "merge-pdf",
    relatedToolSlugs: ["merge-pdf", "organize-pages", "page-numbers", "compress-pdf"],
    sections: [
      {
        heading: "When Local Browser Merging Makes Sense",
        paragraphs: [
          "Invoices, bank statements, contracts, and HR packets often contain confidential details. Because PDFNext's Merge PDF tool runs entirely in your browser using pdf-lib, your files stay on your device with zero server upload.",
        ],
      },
      {
        heading: "Steps to Combine PDFs Cleanly",
        paragraphs: [
          "Follow this workflow for a polished combined document:",
        ],
        bullets: [
          "Open Merge PDF and drop up to 20 PDF files (up to 50 MB each).",
          "Drag document cards into the exact order you want, or sort alphabetically.",
          "Click Merge PDF to generate the combined document locally and download it.",
          "Optionally open Page Numbers or Organize Pages afterward to add continuous numbering or remove blank cover sheets.",
        ],
      },
    ],
  },
  {
    slug: "how-to-extract-text-from-scanned-pdf",
    title: "How to Extract Text from Scanned PDF Documents",
    seoTitle: "How to Extract Text from Scanned PDF Documents with OCR | PDFNext",
    metaDescription:
      "Turn image-only scanned PDFs into selectable, searchable text documents using PDFNext OCR PDF.",
    category: "OCR",
    readingTime: "4 min read",
    publishedAt: "2026-11-24",
    updatedAt: "2026-12-01",
    summary:
      "Why scanned PDFs cannot be copied or searched by default, and how Optical Character Recognition (OCR) adds an invisible selectable text layer.",
    primaryToolSlug: "ocr-pdf",
    relatedToolSlugs: ["ocr-pdf", "pdf-to-word", "edit-pdf", "compress-pdf"],
    sections: [
      {
        heading: "Why Scanned PDFs Behave Like Pictures",
        paragraphs: [
          "When you scan a paper contract or receipt, the scanner saves a raster image inside a PDF wrapper. Even though you can read the words visually, PDF viewers only see pixels—so Ctrl+F search and copy-paste do not work.",
        ],
      },
      {
        heading: "Using OCR PDF to Extract Selectable Text",
        paragraphs: [
          "Optical Character Recognition (OCR) analyzes the shapes of characters on each page and embeds an aligned, searchable text layer underneath the original scan:",
        ],
        bullets: [
          "Upload your scanned PDF to PDFNext's OCR PDF tool.",
          "Select Standard OCR (Free) or Advanced OCR depending on scan complexity.",
          "Download the searchable PDF—you can now highlight, copy, or search text, or pass it to PDF to Word.",
        ],
      },
      {
        heading: "Tips for Better OCR Accuracy",
        paragraphs: [
          "Clear, high-contrast scans at 200–300 DPI with straight page alignment produce the best recognition results. Handwritten notes, heavy shadows, or skewed photos may still contain recognition errors and should be proofread.",
        ],
      },
    ],
  },
  {
    slug: "how-to-convert-excel-to-pdf",
    title: "How to Convert Excel to PDF",
    seoTitle: "How to Convert Excel (XLSX, XLS, CSV) to PDF Cleanly | PDFNext",
    metaDescription:
      "Convert Excel spreadsheets and CSV files into clean, properly paginated PDF documents using PDFNext.",
    category: "Conversion",
    readingTime: "4 min read",
    publishedAt: "2026-11-26",
    updatedAt: "2026-12-01",
    summary:
      "Avoid awkward column splits when exporting spreadsheets. Learn how to convert XLSX, XLS, and CSV files to well-formatted PDFs.",
    primaryToolSlug: "excel-to-pdf",
    relatedToolSlugs: ["excel-to-pdf", "pdf-to-excel", "merge-pdf", "protect-pdf"],
    sections: [
      {
        heading: "Preventing Split Columns in Spreadsheet Exports",
        paragraphs: [
          "Wide financial tables and inventory sheets often spill onto extra pages when printed without orientation or scaling controls. Choosing landscape orientation and fit-to-page scaling keeps related columns together.",
        ],
      },
      {
        heading: "Converting Spreadsheets with PDFNext",
        paragraphs: [
          "PDFNext supports XLSX, XLS, and CSV files with layout controls:",
        ],
        bullets: [
          "Open Excel to PDF and upload your spreadsheet.",
          "Choose portrait or landscape orientation and page scaling options if needed.",
          "Run the conversion and download a paginated PDF ready for sharing or archiving.",
        ],
      },
    ],
  },
  {
    slug: "how-to-make-a-pdf-searchable",
    title: "How to Make a PDF Searchable",
    seoTitle: "How to Make a PDF Searchable for Ctrl+F & Archiving | PDFNext",
    metaDescription:
      "Make scanned or image-based PDFs searchable with CTRL+F and screen readers using PDFNext OCR PDF.",
    category: "OCR",
    readingTime: "3 min read",
    publishedAt: "2026-11-28",
    updatedAt: "2026-12-01",
    summary:
      "Make archived scans, invoices, and research papers searchable in seconds so you can find keywords with Ctrl+F.",
    primaryToolSlug: "ocr-pdf",
    relatedToolSlugs: ["ocr-pdf", "edit-metadata", "organize-pages", "compress-pdf"],
    sections: [
      {
        heading: "What Makes a PDF Searchable?",
        paragraphs: [
          "A searchable PDF pairs the visual page appearance with an embedded Unicode text layer. Search engines, desktop file indexers, and Ctrl+F inside your browser or PDF reader rely on that text layer.",
        ],
      },
      {
        heading: "How to Add a Searchable Text Layer",
        paragraphs: [
          "Use PDFNext's OCR PDF tool to process image-based PDFs and generate a searchable output file. Afterward, you can also update the document's Title, Author, and Keywords with Edit Metadata so files are easier to organize.",
        ],
      },
    ],
  },
  {
    slug: "how-to-reduce-pdf-file-size",
    title: "How to Reduce PDF File Size",
    seoTitle: "How to Reduce PDF File Size for Email & Web Uploads | PDFNext",
    metaDescription:
      "Practical ways to reduce PDF file size for portals, job applications, and email attachments using PDFNext.",
    category: "Optimization",
    readingTime: "4 min read",
    publishedAt: "2026-11-30",
    updatedAt: "2026-12-01",
    summary:
      "Meet strict upload portals and email attachment limits by combining smart PDF compression, page trimming, and format optimization.",
    primaryToolSlug: "compress-pdf",
    relatedToolSlugs: ["compress-pdf", "split-pdf", "organize-pages", "jpg-to-pdf"],
    sections: [
      {
        heading: "Why Portals Reject Large PDFs",
        paragraphs: [
          "Government portals, university applications, and email providers often enforce strict 2 MB, 5 MB, or 10 MB attachment caps. Reducing PDF size ensures your submission uploads reliably without timing out.",
        ],
      },
      {
        heading: "Three Reliable Ways to Shrink a PDF",
        paragraphs: [
          "Depending on how your PDF was created, combine these steps:",
        ],
        bullets: [
          "Run Compress PDF with the Screen or Ebook preset to optimize embedded images and streams.",
          "Remove blank or irrelevant pages using Organize Pages or extract only required pages with Split PDF.",
          "If your PDF was built from raw camera photos, convert and resize images cleanly with JPG to PDF.",
        ],
      },
    ],
  },
];

export function getResourceBySlug(slug: string): ResourceArticle | undefined {
  return RESOURCE_ARTICLES.find((a) => a.slug === slug);
}

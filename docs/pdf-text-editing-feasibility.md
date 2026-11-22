# PDFFlow Technical Feasibility Report: Advanced Existing PDF Text Editing Engine

Status: Research & Feasibility Specification  
Target Roadmap: V2 — Advanced PDF Editor  
Stack Alignment: Node.js / TypeScript, Next.js, PDF.js, pdf-lib  

---

## 1. Executive Summary

The **Advanced Existing PDF Text Editing Engine** aims to allow users to select, edit, and replace existing text inside arbitrary PDF documents while preserving original typography, font styling, baseline alignment, and surrounding page layout as closely as technically possible.

A critical engineering truth of the Portable Document Format (PDF) specification (ISO 32000-1):
> **PDF is a presentation format, not a word-processing document model.**
> Text in a content stream is drawn as individual glyph positioning commands (`Tj`, `TJ`, `cm`, `Tm`), often broken into kerning clusters without concept of words, sentences, or paragraphs. Replacing existing text requires finding and modifying the underlying content stream instructions, matching or re-encoding glyphs against font dictionaries (including subsetted fonts), removing the original glyph operators, and inserting replacement glyph streams without disrupting subsequent page operations or searchable text layers.

This report evaluates open-source and commercial engines, details technical limitations, addresses licensing constraints, and establishes the recommended architectural path and proof-of-concept requirements.

---

## 2. Candidate Engine Evaluation

| Evaluation Criteria | pdf-lib (v1.17+) | PDF.js (Mozilla) | MuhammaraJS / Hummus | Commercial SDKs (Apryse / PSPDFKit) |
|---|---|---|---|---|
| **Primary Design Goal** | PDF creation & assembly | In-browser rendering | Low-level stream modification | Full-featured document editor |
| **Existing Text Selection** | ❌ No text extraction | ✅ Full text layer extraction | ❌ No layout/selection layer | ✅ Built-in text selection engine |
| **Style & Font Detection** | ❌ None | ⚠️ Approximate (family, pt size, matrix) | ⚠️ Low-level dictionary inspect | ✅ Full font & style extraction |
| **Direct Text Replacement** | ❌ Overlay only (drawText) | ❌ Rendering only (read-only) | ⚠️ Possible via stream surgery | ✅ Native text replacement API |
| **Original Font Reuse** | ⚠️ Re-embed Standard 14 | ❌ Client rendering only | ⚠️ Can reuse if not subsetted | ✅ Automatic font matching / subsetting |
| **Subset Font Handling** | ❌ Fails on missing glyphs | ⚠️ Renders via glyph paths | ❌ Missing glyphs cannot be typed | ✅ Synthesizes or subsets replacement |
| **Text Positioning / Baseline**| ⚠️ Manual math | ✅ Transform matrix `Tm` / `cm` | ⚠️ Manual coordinate calculation | ✅ Automatic reflow within bounding box |
| **Encoding / ToUnicode CMap** | ❌ Basic WinAnsi/UTF-16 | ✅ Decodes via CMap | ⚠️ Raw stream byte access | ✅ Full CMap bidirectional encoding |
| **Genuine Redaction** | ❌ No (white box only) | ❌ None | ⚠️ Stream operator excision | ✅ True cryptographic/content redaction |
| **Resource Footprint** | ✅ Low (< 50 MB RSS) | ✅ Client browser memory | ✅ Moderate (< 100 MB RSS) | ⚠️ Heavy (requires 500 MB+ RAM) |
| **Licensing** | ✅ MIT (Permissive) | ✅ Apache 2.0 (Permissive) | ✅ Apache 2.0 (Permissive) | ❌ Commercial proprietary license |
| **Node.js / TS Compatibility**| ✅ 100% Native TS | ✅ Isomorphic JS | ✅ Native C++ addon / Node bindings| ⚠️ Custom binaries / WASM |

---

## 3. Deep-Dive Technical Limitations

### 3.1 PDF.js Capabilities & Blind Spots
- **Strengths:** Mozilla's `pdfjs-dist` provides the industry standard for extracting text layout boxes (`getTextContent()`), glyph transformation matrices, and rendering vector visual layers in HTML5 Canvas.
- **Blind Spots:** PDF.js is strictly a **parser/renderer**. It cannot write, mutate, or serialize PDF content streams back into a PDF file. Furthermore, `getTextContent()` provides glyph clusters and bounding boxes, but does not reconstruct semantic text flow, character spacing (`Tc`), or exact font program binaries.

### 3.2 pdf-lib Capabilities & Blind Spots
- **Strengths:** Excellent for merging, page manipulation, stamping watermarks, adding form fields, and embedding standard fonts (Helvetica, Times, Courier) or whole TTF/OTF fonts.
- **Blind Spots:** `pdf-lib` **cannot search or edit existing text in content streams**. Calling `page.drawText()` simply draws new text on top of existing graphics. If used naively, the original text remains underneath, creating visible bleed-through, duplicated searchable text layers, and failed security redaction.

### 3.3 The Subset Font Dilemma
Most production PDFs embed **subsetted fonts** (e.g. `ABCDEE+Arial`), which only contain the glyph programs for characters actually used in the original document.
- If the original text is "Invoice", only glyphs `I, n, v, o, i, c, e` exist in the embedded font dictionary.
- If a user replaces "Invoice" with "Receipt", glyphs `R, p, t` do not exist in the subset font.
- Typing missing glyphs results in broken characters, blank spaces, or unmapped character codes unless the engine falls back to an external compatible font family and updates the PDF font resource dictionary accordingly.

### 3.4 Character Encoding and ToUnicode Mappings
Many PDFs use custom font encodings where character code `0x01` maps to the glyph "A". While PDF.js uses the `/ToUnicode` CMap stream to render the letter "A", modifying the raw content stream without re-encoding through that specific CMap corrupts the document's text indexing.

---

## 4. Architectural Strategy & Recommendation

To maintain the project's **TypeScript / Node.js architecture** without introducing heavy unvetted C++ binaries or commercial SDKs prematurely, a **three-tier hybrid approach** is recommended:

```
┌────────────────────────────────────────────────────────┐
│                   CLIENT (Next.js)                     │
│  - Render visual canvas via PDF.js                     │
│  - Interactive text selection layer (bounding boxes)   │
│  - Formatting inspector toolbar (font, size, color)    │
│  - Live SVG/Canvas preview overlay of edited text      │
└───────────────────────────┬────────────────────────────┘
                            │ Structured Edit Instruction
                            │ { page, bbox, origText, newText, style }
                            ▼
┌────────────────────────────────────────────────────────┐
│                   SERVER (NestJS)                      │
│  - Content stream token parser                         │
│  - Locate exact Tj / TJ operators within bbox          │
│  - Excise original text operators (genuine removal)    │
│  - Font resolution & fallback subsystem                │
│  - Inject replacement text with matching matrix / Tm   │
│  - Stream sanitization & qpdf linearization check      │
└────────────────────────────────────────────────────────┘
```

### Key Principles of the Recommended Engine:
1. **Never use visual white overlays as text deletion:** The content stream operator (`Tj`/`TJ`) producing the original text must be parsed and excised or replaced.
2. **Transparent Font Substitution:**
   - Priority 1: Reuse embedded font if all replacement glyphs are available in its encoding.
   - Priority 2: When missing glyphs are detected, embed a compatible open-source fallback font (e.g., Liberation Sans for Arial, Noto Serif for Times) and notify the user.
3. **Bounding Box Constrained Layout:** Calculate replacement string width against the original bounding box. If the new text overflows, notify the user and offer automatic font-size reduction or manual truncation.
4. **Scanned PDF Safeguard:** If a page contains zero text items but large image elements, classify it as an image-based scanned PDF and present an explanation that OCR is required rather than direct text editing.

---

## 5. Licensing & Cost Analysis

- **Open-Source Path:**
  - `pdfjs-dist`: Apache 2.0 (Permissive, commercial SaaS allowed).
  - `pdf-lib`: MIT (Permissive, commercial SaaS allowed).
  - `muhammara`: Apache 2.0 (Permissive, commercial SaaS allowed).
  - `fontkit`: Apache 2.0 (Permissive, commercial SaaS allowed).
  - `qpdf`: Apache 2.0 (Permissive, commercial SaaS allowed).
- **Commercial Alternative (Evaluation Only):**
  - Commercial SDKs (Apryse, PSPDFKit, Foxit) charge \$3,000–\$15,000+/year and require per-seat or per-core licensing.
  - **Verdict:** Unjustified for PDFFlow's low-overhead solo architecture. All V2 development must focus on an open-source TypeScript pipeline.

---

## 6. Proof-of-Concept (PoC) Requirements

Before full implementation in V2, the following standalone proof-of-concept steps must be verified:

1. **PoC 1 (Text Stream Location):** Given a known test PDF, locate the exact text string in the uncompressed content stream and excise its `Tj` operator without corrupting adjacent stream commands.
2. **PoC 2 (Glyph Availability Check):** Inspect an embedded subset font program using `fontkit` to verify whether a replacement word's characters exist in the font table.
3. **PoC 3 (Fallback Injection):** Embed a standard fallback font program, replace the original text stream operator with the new font reference and text string, and verify that Adobe Acrobat, Apple Preview, and PDF.js display the replacement text in the exact original coordinates.
4. **PoC 4 (Redaction & Leak Test):** Verify with `pdftotext` and PDF.js text extraction that the excised text is 100% unrecoverable from the saved file.

import io
import os
import re
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List, Optional

import openpyxl
import pdfplumber
import pypdf
import pypdfium2 as pdfium
from docx import Document as DocxDocument
from pptx import Presentation
from pptx.util import Inches
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.flowables import PageBreak
from xhtml2pdf import pisa

from app.services.pdf_engines import (
    PasswordRequiredError,
    PdfEngineError,
    ProcessingTimeoutError,
    find_qpdf_binary,
)


def find_libreoffice_binary() -> Optional[str]:
    """Detects soffice or libreoffice binary on system PATH if installed."""
    for binary in ("soffice", "libreoffice"):
        path = shutil.which(binary)
        if path:
            return path
    return None


def _convert_with_libreoffice(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> Optional[int]:
    """Uses LibreOffice headless conversion when available on the host."""
    soffice = find_libreoffice_binary()
    if not soffice:
        return None

    out_dir = os.path.dirname(output_path)
    cmd = [
        soffice,
        "--headless",
        "--norestore",
        "--convert-to",
        "pdf",
        "--outdir",
        out_dir,
        input_path,
    ]
    try:
        subprocess.run(
            cmd,
            capture_output=True,
            check=True,
            timeout=timeout_seconds,
        )
    except subprocess.TimeoutExpired:
        raise ProcessingTimeoutError("Document conversion timed out.")
    except subprocess.CalledProcessError:
        raise PdfEngineError("PROCESSING_FAILED", "Document conversion failed.")

    base_name = os.path.splitext(os.path.basename(input_path))[0]
    generated = os.path.join(out_dir, f"{base_name}.pdf")
    if os.path.exists(generated) and generated != output_path:
        os.replace(generated, output_path)

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Conversion produced empty output.")

    return os.path.getsize(output_path)


def _escape_xml(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def word_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts DOC/DOCX documents into PDF."""
    ext = os.path.splitext(input_path)[1].lower()
    lo_size = _convert_with_libreoffice(input_path, output_path, timeout_seconds)
    if lo_size is not None:
        return lo_size

    if ext == ".doc":
        raise PdfEngineError(
            "UNSUPPORTED_LEGACY_FORMAT",
            "Legacy .doc files require LibreOffice on the server. Please convert or save as .docx and try again.",
        )

    try:
        doc = DocxDocument(input_path)
        styles = getSampleStyleSheet()
        body_style = ParagraphStyle(
            "DocxBody",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=10.5,
            leading=15,
            spaceAfter=6,
        )
        heading_styles = {
            "Title": ParagraphStyle("DocxTitle", parent=styles["Title"], fontSize=20, leading=24, spaceAfter=12),
            "Heading 1": ParagraphStyle("DocxH1", parent=styles["Heading1"], fontSize=16, leading=20, spaceBefore=10, spaceAfter=6),
            "Heading 2": ParagraphStyle("DocxH2", parent=styles["Heading2"], fontSize=13.5, leading=17, spaceBefore=8, spaceAfter=5),
            "Heading 3": ParagraphStyle("DocxH3", parent=styles["Heading3"], fontSize=11.5, leading=15, spaceBefore=6, spaceAfter=4),
        }

        story: List[object] = []

        # Iterate body elements in document order
        from docx.document import Document as _DocCls
        from docx.oxml.table import CT_Tbl
        from docx.oxml.text.paragraph import CT_P
        from docx.table import Table as DocxTable
        from docx.text.paragraph import Paragraph as DocxParagraph

        assert isinstance(doc, _DocCls)
        for child in doc.element.body.iterchildren():
            if isinstance(child, CT_P):
                para = DocxParagraph(child, doc)
                text = para.text.strip()
                if not text:
                    story.append(Spacer(1, 6))
                    continue

                style_name = para.style.name if para.style else "Normal"
                p_style = heading_styles.get(style_name, body_style)

                # Build basic inline bold/italic markup from runs
                parts: List[str] = []
                for run in para.runs:
                    chunk = _escape_xml(run.text)
                    if not chunk:
                        continue
                    if run.bold:
                        chunk = f"<b>{chunk}</b>"
                    if run.italic:
                        chunk = f"<i>{chunk}</i>"
                    parts.append(chunk)
                markup = "".join(parts) if parts else _escape_xml(text)

                if style_name.startswith("List"):
                    markup = f"&bull; {markup}"

                story.append(Paragraph(markup, p_style))

            elif isinstance(child, CT_Tbl):
                tbl = DocxTable(child, doc)
                rows_data: List[List[Paragraph]] = []
                for row in tbl.rows:
                    row_cells = [
                        Paragraph(_escape_xml(cell.text.strip()), body_style)
                        for cell in row.cells
                    ]
                    if row_cells:
                        rows_data.append(row_cells)

                if rows_data:
                    col_count = max(len(r) for r in rows_data)
                    avail_width = A4[0] - 1.5 * inch
                    col_widths = [avail_width / max(col_count, 1)] * col_count
                    rl_table = Table(rows_data, colWidths=col_widths, repeatRows=1)
                    rl_table.setStyle(
                        TableStyle(
                            [
                                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                                ("TOPPADDING", (0, 0), (-1, -1), 4),
                                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                            ]
                        )
                    )
                    story.append(Spacer(1, 6))
                    story.append(rl_table)
                    story.append(Spacer(1, 8))

        if not story:
            story.append(Paragraph("(Empty document)", body_style))

        pdf_doc = SimpleDocTemplate(
            output_path,
            pagesize=A4,
            leftMargin=0.75 * inch,
            rightMargin=0.75 * inch,
            topMargin=0.75 * inch,
            bottomMargin=0.75 * inch,
        )
        pdf_doc.build(story)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert Word document: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Word to PDF produced empty output.")

    return os.path.getsize(output_path)


def powerpoint_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts PPT/PPTX presentations into PDF."""
    ext = os.path.splitext(input_path)[1].lower()
    lo_size = _convert_with_libreoffice(input_path, output_path, timeout_seconds)
    if lo_size is not None:
        return lo_size

    if ext == ".ppt":
        raise PdfEngineError(
            "UNSUPPORTED_LEGACY_FORMAT",
            "Legacy .ppt files require LibreOffice on the server. Please save as .pptx and try again.",
        )

    try:
        prs = Presentation(input_path)
        emu_per_pt = 12700.0
        page_w = (prs.slide_width / emu_per_pt) if prs.slide_width else 960.0
        page_h = (prs.slide_height / emu_per_pt) if prs.slide_height else 540.0

        c = rl_canvas.Canvas(output_path, pagesize=(page_w, page_h))
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "SlideTitle",
            parent=styles["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=24,
            textColor=colors.HexColor("#0F172A"),
        )
        body_style = ParagraphStyle(
            "SlideBody",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=12,
            leading=17,
            textColor=colors.HexColor("#1E293B"),
        )

        slides = list(prs.slides)
        if not slides:
            c.setFont("Helvetica", 14)
            c.drawString(48, page_h - 72, "(Empty presentation)")
            c.showPage()

        for slide in slides:
            # Subtle white slide background
            c.setFillColor(colors.white)
            c.rect(0, 0, page_w, page_h, stroke=0, fill=1)

            for shape in slide.shapes:
                left = (shape.left or 0) / emu_per_pt
                top = (shape.top or 0) / emu_per_pt
                width = max((shape.width or 0) / emu_per_pt, 40)
                height = max((shape.height or 0) / emu_per_pt, 20)
                rl_y_top = page_h - top

                # Embedded image
                if shape.shape_type == 13 and hasattr(shape, "image"):
                    try:
                        img_bytes = shape.image.blob
                        img_reader = RLImage(io.BytesIO(img_bytes), width=width, height=height)
                        img_reader.drawOn(c, left, page_h - top - height)
                    except Exception:
                        pass
                    continue

                # Table shape
                if shape.has_table:
                    tbl_rows = []
                    for row in shape.table.rows:
                        tbl_rows.append(
                            [Paragraph(_escape_xml(cell.text.strip()), body_style) for cell in row.cells]
                        )
                    if tbl_rows:
                        col_count = max(len(r) for r in tbl_rows)
                        rl_tbl = Table(tbl_rows, colWidths=[width / max(col_count, 1)] * col_count)
                        rl_tbl.setStyle(
                            TableStyle(
                                [
                                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                                ]
                            )
                        )
                        _, th = rl_tbl.wrapOn(c, width, height)
                        rl_tbl.drawOn(c, left, max(12, rl_y_top - th))
                    continue

                # Text frame
                if shape.has_text_frame:
                    is_title = shape == slide.shapes.title
                    p_style = title_style if is_title else body_style
                    cursor_y = rl_y_top
                    for para in shape.text_frame.paragraphs:
                        txt = para.text.strip()
                        if not txt:
                            cursor_y -= 8
                            continue
                        prefix = "" if is_title else ("&bull; " if para.level > 0 else "")
                        p = Paragraph(f"{prefix}{_escape_xml(txt)}", p_style)
                        _, ph = p.wrapOn(c, width, page_h)
                        if cursor_y - ph < 12:
                            break
                        p.drawOn(c, left, cursor_y - ph)
                        cursor_y -= ph + 4

            c.showPage()

        c.save()
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PowerPoint presentation: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PowerPoint to PDF produced empty output.")

    return os.path.getsize(output_path)


def excel_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts XLS/XLSX spreadsheets into PDF."""
    ext = os.path.splitext(input_path)[1].lower()
    lo_size = _convert_with_libreoffice(input_path, output_path, timeout_seconds)
    if lo_size is not None:
        return lo_size

    if ext == ".xls":
        raise PdfEngineError(
            "UNSUPPORTED_LEGACY_FORMAT",
            "Legacy .xls files require LibreOffice on the server. Please save as .xlsx and try again.",
        )

    try:
        wb = openpyxl.load_workbook(input_path, data_only=True)
        styles = getSampleStyleSheet()
        sheet_title_style = ParagraphStyle(
            "SheetTitle",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=16,
            spaceAfter=8,
        )
        cell_style = ParagraphStyle(
            "CellText",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11,
        )

        # Determine orientation from widest sheet
        max_cols = 1
        for ws in wb.worksheets:
            if ws.max_column and ws.max_column > max_cols:
                max_cols = ws.max_column

        pagesize = landscape(A4) if max_cols > 5 else A4
        avail_width = pagesize[0] - 1.0 * inch

        story: List[object] = []
        for idx, ws in enumerate(wb.worksheets):
            rows_raw = list(ws.iter_rows(values_only=True))
            # Trim completely empty trailing rows
            while rows_raw and all(v is None or str(v).strip() == "" for v in rows_raw[-1]):
                rows_raw.pop()

            if idx > 0:
                story.append(PageBreak())

            story.append(Paragraph(_escape_xml(ws.title), sheet_title_style))

            if not rows_raw:
                story.append(Paragraph("(Empty worksheet)", cell_style))
                continue

            col_count = max(len(r) for r in rows_raw)
            table_data: List[List[Paragraph]] = []
            for row in rows_raw:
                padded = list(row) + [None] * (col_count - len(row))
                table_data.append(
                    [
                        Paragraph(_escape_xml("" if val is None else str(val)), cell_style)
                        for val in padded
                    ]
                )

            col_widths = [avail_width / max(col_count, 1)] * col_count
            rl_table = Table(table_data, colWidths=col_widths, repeatRows=1)
            rl_table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#ECFDF5")),
                        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 4),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                        ("TOPPADDING", (0, 0), (-1, -1), 3),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                    ]
                )
            )
            story.append(rl_table)

        pdf_doc = SimpleDocTemplate(
            output_path,
            pagesize=pagesize,
            leftMargin=0.5 * inch,
            rightMargin=0.5 * inch,
            topMargin=0.5 * inch,
            bottomMargin=0.5 * inch,
        )
        pdf_doc.build(story)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert Excel spreadsheet: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Excel to PDF produced empty output.")

    return os.path.getsize(output_path)


def _safe_link_callback(uri: str, rel: str) -> str:
    """
    SSRF-safe link callback for xhtml2pdf.
    Allows only inline data: URIs and rejects external HTTP/HTTPS/file/network fetches.
    """
    if uri.startswith("data:"):
        return uri
    return ""


def html_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts HTML files or HTML markup into PDF without external network fetches."""
    try:
        with open(input_path, "r", encoding="utf-8", errors="replace") as f:
            html_content = f.read()

        # Strip <script> tags defensively
        sanitized_html = re.sub(
            r"<script\b[^>]*>.*?</script>",
            "",
            html_content,
            flags=re.IGNORECASE | re.DOTALL,
        )

        if "<html" not in sanitized_html.lower():
            sanitized_html = f"<!DOCTYPE html><html><head><meta charset='utf-8'></head><body>{sanitized_html}</body></html>"

        with open(output_path, "wb") as out_f:
            status = pisa.CreatePDF(
                src=sanitized_html,
                dest=out_f,
                encoding="utf-8",
                link_callback=_safe_link_callback,
            )

        if status.err:
            raise PdfEngineError("PROCESSING_FAILED", "HTML to PDF rendering encountered errors.")
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert HTML to PDF: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "HTML to PDF produced empty output.")

    return os.path.getsize(output_path)


def pdf_to_word(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Extracts text and tables from PDF into a valid DOCX document."""
    try:
        doc = DocxDocument()
        with pdfplumber.open(input_path) as pdf:
            total_pages = len(pdf.pages)
            if total_pages == 0:
                doc.add_paragraph("(Empty PDF)")

            for page_idx, page in enumerate(pdf.pages):
                if page_idx > 0:
                    doc.add_page_break()

                tables = page.extract_tables() or []
                text = page.extract_text() or ""

                if text.strip():
                    for line in text.splitlines():
                        cleaned = line.strip()
                        if cleaned:
                            doc.add_paragraph(cleaned)

                for tbl in tables:
                    clean_rows = [
                        [cell or "" for cell in row]
                        for row in tbl
                        if row and any(cell is not None for cell in row)
                    ]
                    if not clean_rows:
                        continue
                    cols = max(len(r) for r in clean_rows)
                    word_table = doc.add_table(rows=len(clean_rows), cols=cols)
                    word_table.style = "Table Grid"
                    for r_i, row in enumerate(clean_rows):
                        for c_i, val in enumerate(row):
                            word_table.cell(r_i, c_i).text = str(val).strip()

        doc.save(output_path)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PDF to Word: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PDF to Word produced empty output.")

    return os.path.getsize(output_path)


def pdf_to_powerpoint(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Renders PDF pages into a valid PPTX presentation with searchable speaker notes."""
    try:
        prs = Presentation()
        blank_layout = prs.slide_layouts[6]

        pdf_doc = pdfium.PdfDocument(input_path)
        if len(pdf_doc) == 0:
            raise PdfEngineError("PROCESSING_FAILED", "PDF has no pages.")

        # Match presentation aspect ratio to first page
        first_page = pdf_doc[0]
        w_pt, h_pt = first_page.get_size()
        if w_pt > 0 and h_pt > 0:
            prs.slide_width = Inches(w_pt / 72.0)
            prs.slide_height = Inches(h_pt / 72.0)

        # Also extract text for speaker notes
        page_texts: List[str] = []
        try:
            with pdfplumber.open(input_path) as plumber_pdf:
                page_texts = [(p.extract_text() or "").strip() for p in plumber_pdf.pages]
        except Exception:
            page_texts = []

        for idx in range(len(pdf_doc)):
            page = pdf_doc[idx]
            bitmap = page.render(scale=2.0)
            pil_image = bitmap.to_pil()
            img_buf = io.BytesIO()
            pil_image.save(img_buf, format="PNG")
            img_buf.seek(0)

            slide = prs.slides.add_slide(blank_layout)
            slide.shapes.add_picture(
                img_buf,
                left=0,
                top=0,
                width=prs.slide_width,
                height=prs.slide_height,
            )

            if idx < len(page_texts) and page_texts[idx]:
                notes_slide = slide.notes_slide
                notes_slide.notes_text_frame.text = page_texts[idx]

        pdf_doc.close()
        prs.save(output_path)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PDF to PowerPoint: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PDF to PowerPoint produced empty output.")

    return os.path.getsize(output_path)


def pdf_to_excel(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Extracts tabular data from PDF pages into a valid XLSX workbook."""
    try:
        wb = openpyxl.Workbook()
        # Remove default sheet after creating named sheets
        default_ws = wb.active
        sheets_added = 0

        with pdfplumber.open(input_path) as pdf:
            for page_idx, page in enumerate(pdf.pages, start=1):
                tables = page.extract_tables() or []
                if tables:
                    for tbl_idx, tbl in enumerate(tables, start=1):
                        clean_rows = [
                            [("" if cell is None else str(cell).strip()) for cell in row]
                            for row in tbl
                            if row and any(cell is not None and str(cell).strip() != "" for cell in row)
                        ]
                        if not clean_rows:
                            continue
                        sheet_name = f"Page{page_idx}_Table{tbl_idx}"[:31]
                        ws = wb.create_sheet(title=sheet_name)
                        for row in clean_rows:
                            ws.append(row)
                        sheets_added += 1
                else:
                    # Fallback: split text lines into columns when no explicit table borders exist
                    text = (page.extract_text() or "").strip()
                    if text:
                        sheet_name = f"Page{page_idx}"[:31]
                        ws = wb.create_sheet(title=sheet_name)
                        for line in text.splitlines():
                            stripped = line.strip()
                            if not stripped:
                                continue
                            cols = re.split(r"\s{2,}|\t", stripped)
                            ws.append(cols)
                        sheets_added += 1

        if sheets_added > 0 and default_ws is not None:
            wb.remove(default_ws)
        elif default_ws is not None:
            default_ws.title = "Extracted"
            default_ws.append(["No tabular data found in PDF"])

        wb.save(output_path)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PDF to Excel: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PDF to Excel produced empty output.")

    return os.path.getsize(output_path)


def _synthesize_xref_and_trailer(raw_bytes: bytes) -> Optional[bytes]:
    """
    Scans raw PDF bytes for indirect objects (`N G obj`) and /Type /Catalog,
    then appends a reconstructed xref table, trailer, startxref, and %%EOF.
    """
    obj_matches = list(re.finditer(rb"(?m)^(\d+)\s+(\d+)\s+obj\b", raw_bytes))
    if not obj_matches:
        return None

    # Find catalog object number
    root_obj_num: Optional[int] = None
    offsets: Dict[int, tuple[int, int]] = {}
    for idx, m in enumerate(obj_matches):
        obj_num = int(m.group(1))
        gen_num = int(m.group(2))
        offset = m.start()
        offsets[obj_num] = (offset, gen_num)

        end_pos = obj_matches[idx + 1].start() if idx + 1 < len(obj_matches) else len(raw_bytes)
        body_slice = raw_bytes[offset:end_pos]
        if re.search(rb"/Type\s*/Catalog\b", body_slice):
            root_obj_num = obj_num

    if root_obj_num is None:
        return None

    max_obj = max(offsets.keys())
    size = max_obj + 1

    # Strip any trailing incomplete xref/trailer
    base = raw_bytes
    xref_pos = base.rfind(b"\nxref")
    if xref_pos != -1:
        base = base[:xref_pos]
    if not base.endswith(b"\n"):
        base += b"\n"

    startxref_offset = len(base)
    xref_lines = [b"xref\n", f"0 {size}\n".encode("ascii"), b"0000000000 65535 f \n"]
    for obj_id in range(1, size):
        if obj_id in offsets:
            off, gen = offsets[obj_id]
            xref_lines.append(f"{off:010d} {gen:05d} n \n".encode("ascii"))
        else:
            xref_lines.append(b"0000000000 65535 f \n")

    trailer_bytes = (
        f"trailer\n<< /Size {size} /Root {root_obj_num} 0 R >>\n"
        f"startxref\n{startxref_offset}\n%%EOF\n"
    ).encode("ascii")

    return base + b"".join(xref_lines) + trailer_bytes


def repair_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> Dict[str, Any]:
    """
    Attempts to repair a damaged or corrupted PDF by:
    1. Stripping leading garbage bytes before %PDF- if present.
    2. Using qpdf when available to rebuild xref/trailer tables.
    3. Falling back to pypdf strict=False object/page scanning and reconstruction.
    4. Falling back to pypdfium2 resilient page recovery if catalog/xref is severely damaged.

    Returns dict with output_size, repair_status ('repaired_full' | 'repaired_partial'),
    recovered_pages, total_pages, and issues_found.
    """
    with open(input_path, "rb") as f:
        raw_bytes = f.read()

    if not raw_bytes:
        raise PdfEngineError("INVALID_PDF", "Uploaded file is empty.")

    pdf_offset = raw_bytes.find(b"%PDF-")
    if pdf_offset == -1 or pdf_offset > 4096:
        raise PdfEngineError(
            "INVALID_PDF",
            "File does not contain a valid %PDF- header and cannot be repaired.",
        )

    issues_found: List[str] = []
    work_path = input_path
    temp_clean_path: Optional[str] = None

    try:
        if pdf_offset > 0:
            issues_found.append("Stripped leading non-PDF bytes before %PDF- header")
            fd, temp_clean_path = tempfile.mkstemp(suffix=".pdf")
            os.close(fd)
            with open(temp_clean_path, "wb") as tf:
                tf.write(raw_bytes[pdf_offset:])
            work_path = temp_clean_path

        if b"%%EOF" not in raw_bytes[-1024:]:
            issues_found.append("Missing or truncated %%EOF trailer")
        if b"xref" not in raw_bytes and b"/XRef" not in raw_bytes:
            issues_found.append("Missing or damaged cross-reference table")

        recovered_pages = 0
        total_pages = 0
        partial = False

        # Stage 1: Try qpdf if available
        qpdf_bin = find_qpdf_binary()
        qpdf_succeeded = False
        if qpdf_bin:
            try:
                proc = subprocess.run(
                    [qpdf_bin, "--warning-exit-0", work_path, output_path],
                    capture_output=True,
                    timeout=timeout_seconds,
                )
                if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 0:
                    check_reader = pypdf.PdfReader(output_path, strict=False)
                    recovered_pages = len(check_reader.pages)
                    total_pages = recovered_pages
                    qpdf_succeeded = recovered_pages > 0
            except subprocess.TimeoutExpired:
                raise ProcessingTimeoutError("PDF repair timed out.")
            except Exception:
                qpdf_succeeded = False

        # Stage 2: Pure-Python pypdf(strict=False) object & xref reconstruction
        if not qpdf_succeeded:
            pypdf_succeeded = False
            candidate_paths = [work_path]

            # If xref/trailer/EOF is missing or damaged, also prepare a synthesized-xref candidate
            if b"%%EOF" not in raw_bytes[-1024:] or (b"xref" not in raw_bytes and b"/XRef" not in raw_bytes):
                rebuilt = _synthesize_xref_and_trailer(raw_bytes[pdf_offset:] if pdf_offset > 0 else raw_bytes)
                if rebuilt:
                    fd_r, rebuilt_path = tempfile.mkstemp(suffix=".pdf")
                    os.close(fd_r)
                    with open(rebuilt_path, "wb") as rf:
                        rf.write(rebuilt)
                    candidate_paths.append(rebuilt_path)
                    issues_found.append("Rebuilt cross-reference table and trailer")

            for cand_path in candidate_paths:
                try:
                    reader = pypdf.PdfReader(cand_path, strict=False)
                    if reader.is_encrypted:
                        raise PasswordRequiredError(
                            "This PDF is password-protected. Please unlock it before repairing."
                        )
                    total_pages = len(reader.pages)
                    writer = pypdf.PdfWriter()
                    recovered_pages = 0
                    for idx in range(total_pages):
                        try:
                            writer.add_page(reader.pages[idx])
                            recovered_pages += 1
                        except Exception:
                            partial = True
                            issues_found.append(f"Skipped damaged page {idx + 1}")

                    if recovered_pages > 0:
                        try:
                            if reader.metadata:
                                writer.add_metadata(reader.metadata)
                        except Exception:
                            pass
                        with open(output_path, "wb") as out_f:
                            writer.write(out_f)
                        if os.path.exists(output_path) and os.path.getsize(output_path) > 0:
                            pypdf_succeeded = True
                            break
                except PdfEngineError:
                    raise
                except Exception as exc:
                    issues_found.append(f"Parser attempt failed: {type(exc).__name__}")
                    pypdf_succeeded = False

            # Clean up rebuilt temp file if created
            if len(candidate_paths) > 1 and os.path.exists(candidate_paths[1]):
                try:
                    os.remove(candidate_paths[1])
                except OSError:
                    pass

            # Stage 3: Resilient PDFium page recovery if pypdf could not parse the catalog/pages
            if not pypdf_succeeded:
                try:
                    pdf_doc = pdfium.PdfDocument(work_path)
                    total_pages = max(total_pages, len(pdf_doc))
                    if len(pdf_doc) > 0:
                        c = rl_canvas.Canvas(output_path)
                        for idx in range(len(pdf_doc)):
                            try:
                                page = pdf_doc[idx]
                                w_pt, h_pt = page.get_size()
                                if w_pt <= 0 or h_pt <= 0:
                                    w_pt, h_pt = A4
                                bitmap = page.render(scale=2.0)
                                pil_img = bitmap.to_pil()
                                img_buf = io.BytesIO()
                                pil_img.save(img_buf, format="PNG")
                                img_buf.seek(0)
                                c.setPageSize((w_pt, h_pt))
                                c.drawImage(ImageReader(img_buf), 0, 0, width=w_pt, height=h_pt)
                                c.showPage()
                                recovered_pages += 1
                            except Exception:
                                partial = True
                                issues_found.append(f"Failed to recover page {idx + 1}")
                        c.save()
                        partial = True
                        issues_found.append("Rebuilt pages via resilient PDFium recovery")
                    pdf_doc.close()
                except Exception:
                    pass

        if recovered_pages == 0 or not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
            raise PdfEngineError(
                "REPAIR_UNSUCCESSFUL",
                "Severely damaged PDF: unable to recover readable pages or document structure.",
            )

        # Final validation of repaired output
        try:
            verify_reader = pypdf.PdfReader(output_path)
            if len(verify_reader.pages) == 0:
                raise PdfEngineError("REPAIR_UNSUCCESSFUL", "Repaired PDF contains zero pages.")
        except PdfEngineError:
            raise
        except Exception:
            raise PdfEngineError("REPAIR_UNSUCCESSFUL", "Recovered output failed structural PDF verification.")

        repair_status = "repaired_partial" if partial or recovered_pages < total_pages else "repaired_full"
        return {
            "output_size": os.path.getsize(output_path),
            "repair_status": repair_status,
            "recovered_pages": recovered_pages,
            "total_pages": total_pages,
            "issues_found": issues_found,
        }
    finally:
        if temp_clean_path and os.path.exists(temp_clean_path):
            try:
                os.remove(temp_clean_path)
            except OSError:
                pass


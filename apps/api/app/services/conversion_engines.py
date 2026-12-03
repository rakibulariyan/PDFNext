import io
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from typing import Any, Callable, Dict, List, Optional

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

logger = logging.getLogger(__name__)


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


def _convert_word_with_ms_word_com(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> Optional[int]:
    """Uses native Microsoft Word COM automation on Windows when available (supports .doc and .docx)."""
    if sys.platform != "win32":
        return None
    abs_in = os.path.abspath(input_path).replace("'", "''")
    abs_out = os.path.abspath(output_path).replace("'", "''")
    ps_script = (
        "$word = $null; $doc = $null; "
        "try { "
        "$word = New-Object -ComObject Word.Application; "
        "$word.Visible = $false; "
        "$word.DisplayAlerts = 0; "
        f"$doc = $word.Documents.Open('{abs_in}', $false, $true); "
        f"$doc.ExportAsFixedFormat('{abs_out}', 17); "
        "} finally { "
        "if ($doc) { $doc.Close($false) }; "
        "if ($word) { $word.Quit() } "
        "}"
    )
    try:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            timeout=timeout_seconds,
        )
        if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 0:
            return os.path.getsize(output_path)
    except subprocess.TimeoutExpired:
        raise ProcessingTimeoutError("Word to PDF conversion timed out.")
    except Exception:
        return None
    return None


def word_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts DOC/DOCX documents into PDF using LibreOffice, native MS Word (Windows), or python-docx fallback."""
    ext = os.path.splitext(input_path)[1].lower()
    lo_size = _convert_with_libreoffice(input_path, output_path, timeout_seconds)
    if lo_size is not None:
        return lo_size

    ms_size = _convert_word_with_ms_word_com(input_path, output_path, timeout_seconds)
    if ms_size is not None:
        try:
            reader = pypdf.PdfReader(output_path)
            if len(reader.pages) > 0:
                return ms_size
        except Exception:
            pass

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


def _convert_ppt_with_powerpoint_com(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> Optional[int]:
    """Uses native Microsoft PowerPoint COM automation on Windows when available (supports .ppt and .pptx)."""
    if sys.platform != "win32":
        return None
    abs_in = os.path.abspath(input_path).replace("'", "''")
    abs_out = os.path.abspath(output_path).replace("'", "''")
    ps_script = (
        "$ppt = $null; $pres = $null; "
        "try { "
        "$ppt = New-Object -ComObject PowerPoint.Application; "
        f"$pres = $ppt.Presentations.Open('{abs_in}', $true, $false, $false); "
        f"$pres.SaveAs('{abs_out}', 32); "
        "} finally { "
        "if ($pres) { $pres.Close() }; "
        "if ($ppt) { $ppt.Quit() } "
        "}"
    )
    try:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            timeout=timeout_seconds,
        )
        if proc.returncode == 0 and os.path.exists(output_path) and os.path.getsize(output_path) > 0:
            return os.path.getsize(output_path)
    except subprocess.TimeoutExpired:
        raise ProcessingTimeoutError("PowerPoint to PDF conversion timed out.")
    except Exception:
        return None
    return None


def powerpoint_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> int:
    """Converts PPT/PPTX presentations into PDF using LibreOffice, native PowerPoint COM, or python-pptx fallback."""
    ext = os.path.splitext(input_path)[1].lower()
    if ext == ".pptx":
        with open(input_path, "rb") as fh:
            if fh.read(8).startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
                raise PasswordRequiredError(
                    "This presentation is password-protected. Please remove the password and try again."
                )

    lo_size = _convert_with_libreoffice(input_path, output_path, timeout_seconds)
    if lo_size is not None:
        return lo_size

    ppt_size = _convert_ppt_with_powerpoint_com(input_path, output_path, timeout_seconds)
    if ppt_size is not None:
        try:
            reader = pypdf.PdfReader(output_path)
            if len(reader.pages) > 0:
                return ppt_size
        except Exception:
            pass

    if ext == ".ppt":
        raise PdfEngineError(
            "UNSUPPORTED_LEGACY_FORMAT",
            "Legacy .ppt files require LibreOffice on the server. Please save as .pptx and try again.",
        )

    try:
        from pptx.enum.text import PP_ALIGN

        prs = Presentation(input_path)
        emu_per_pt = 12700.0
        page_w = (prs.slide_width / emu_per_pt) if prs.slide_width else 960.0
        page_h = (prs.slide_height / emu_per_pt) if prs.slide_height else 540.0

        c = rl_canvas.Canvas(output_path, pagesize=(page_w, page_h))
        styles = getSampleStyleSheet()
        body_style = ParagraphStyle(
            "SlideBody",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#1E293B"),
        )

        slides = list(prs.slides)
        if not slides:
            c.setFont("Helvetica", 14)
            c.drawString(48, page_h - 72, "(Empty presentation)")
            c.showPage()

        for s_idx, slide in enumerate(slides):
            # Preserve slide background fill color when solid
            bg_color = colors.white
            try:
                bg_fill = slide.background.fill
                if bg_fill.type is not None and getattr(bg_fill.fore_color, "rgb", None):
                    rgb = bg_fill.fore_color.rgb
                    bg_color = colors.Color(rgb[0] / 255.0, rgb[1] / 255.0, rgb[2] / 255.0)
            except Exception:
                pass
            c.setFillColor(bg_color)
            c.rect(0, 0, page_w, page_h, stroke=0, fill=1)

            for shape in slide.shapes:
                left = (shape.left or 0) / emu_per_pt
                top = (shape.top or 0) / emu_per_pt
                width = max((shape.width or 0) / emu_per_pt, 8)
                height = max((shape.height or 0) / emu_per_pt, 4)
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

                # AutoShape / Rectangle / Line background & border
                if shape.shape_type in (1, 9) and not shape.has_table:
                    try:
                        has_fill = False
                        has_stroke = False
                        if hasattr(shape, "fill") and shape.fill.type is not None and getattr(shape.fill.fore_color, "rgb", None):
                            frgb = shape.fill.fore_color.rgb
                            c.setFillColor(colors.Color(frgb[0] / 255.0, frgb[1] / 255.0, frgb[2] / 255.0))
                            has_fill = True
                        if hasattr(shape, "line") and shape.line.color and getattr(shape.line.color, "rgb", None):
                            lrgb = shape.line.color.rgb
                            c.setStrokeColor(colors.Color(lrgb[0] / 255.0, lrgb[1] / 255.0, lrgb[2] / 255.0))
                            c.setLineWidth(max(0.5, (shape.line.width or 12700) / emu_per_pt))
                            has_stroke = True
                        if has_fill or has_stroke:
                            c.rect(left, page_h - top - height, width, height, stroke=1 if has_stroke else 0, fill=1 if has_fill else 0)
                    except Exception:
                        pass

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

                # Text frame preserving run font size, bold/italic, color, and alignment
                if shape.has_text_frame:
                    is_title = shape == slide.shapes.title
                    cursor_y = rl_y_top
                    for p_idx, para in enumerate(shape.text_frame.paragraphs):
                        txt = para.text.strip()
                        if not txt:
                            cursor_y -= 8
                            continue

                        first_run = para.runs[0] if para.runs else None
                        font_pt = 22.0 if is_title else 12.0
                        if first_run and first_run.font.size:
                            font_pt = max(7.0, min(48.0, first_run.font.size.pt))
                        is_bold = bool(is_title or (first_run and first_run.font.bold))
                        is_italic = bool(first_run and first_run.font.italic)
                        font_name = "Helvetica-BoldOblique" if (is_bold and is_italic) else (
                            "Helvetica-Bold" if is_bold else ("Helvetica-Oblique" if is_italic else "Helvetica")
                        )
                        txt_color = colors.HexColor("#0F172A")
                        try:
                            if first_run and first_run.font.color and getattr(first_run.font.color, "rgb", None):
                                crgb = first_run.font.color.rgb
                                txt_color = colors.Color(crgb[0] / 255.0, crgb[1] / 255.0, crgb[2] / 255.0)
                        except Exception:
                            pass

                        rl_align = 0
                        if para.alignment == PP_ALIGN.CENTER:
                            rl_align = 1
                        elif para.alignment == PP_ALIGN.RIGHT:
                            rl_align = 2

                        p_style = ParagraphStyle(
                            f"sp_{s_idx}_{p_idx}",
                            parent=styles["Normal"],
                            fontName=font_name,
                            fontSize=font_pt,
                            leading=font_pt * 1.28,
                            textColor=txt_color,
                            alignment=rl_align,
                        )
                        prefix = "" if is_title else ("&bull; " if para.level > 0 else "")
                        p = Paragraph(f"{prefix}{_escape_xml(txt)}", p_style)
                        _, ph = p.wrapOn(c, max(40.0, width), page_h)
                        if cursor_y - ph < 8:
                            break
                        p.drawOn(c, left, cursor_y - ph)
                        cursor_y -= ph + 4

            c.showPage()

        c.save()
        val_reader = pypdf.PdfReader(output_path)
        if len(val_reader.pages) == 0:
            raise PdfEngineError("PROCESSING_FAILED", "PowerPoint to PDF produced zero pages.")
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
    excel_settings: Optional[Dict[str, Any]] = None,
) -> int:
    """Converts XLS/XLSX/CSV spreadsheets into paginated PDF."""
    from app.services.excel_engines import excel_to_pdf as _excel_to_pdf

    return _excel_to_pdf(
        input_path,
        output_path,
        timeout_seconds=timeout_seconds,
        excel_settings=excel_settings,
    )


def _find_chromium_binary() -> Optional[str]:
    """Detects Chrome/Chromium/Edge binary for headless HTML-to-PDF rendering."""
    candidates = [
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
        shutil.which("msedge"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]
    for cand in candidates:
        if cand and os.path.exists(cand):
            return cand
    return None


def _build_html_page_css(html_settings: Optional[Dict[str, Any]]) -> str:
    cfg = html_settings or {}
    size = str(cfg.get("pageSize", "a4")).lower()
    orient = str(cfg.get("orientation", "portrait")).lower()
    margin_mode = str(cfg.get("margin", "default")).lower()
    print_bg = bool(cfg.get("printBackground", True))
    scale = float(cfg.get("scale", 1.0) or 1.0)
    scale = max(0.5, min(1.5, scale))

    size_map = {
        "a4": "A4",
        "a3": "A3",
        "letter": "letter",
        "legal": "legal",
    }
    if size == "custom":
        cw = int(cfg.get("customWidthMm", 210) or 210)
        ch = int(cfg.get("customHeightMm", 297) or 297)
        page_size_css = f"{max(50, min(1000, cw))}mm {max(50, min(1000, ch))}mm"
    else:
        page_size_css = size_map.get(size, "A4")
        if orient in ("portrait", "landscape"):
            page_size_css = f"{page_size_css} {orient}"

    if margin_mode == "none":
        margin_css = "0mm"
    elif margin_mode == "narrow":
        margin_css = "8mm"
    elif margin_mode == "custom":
        cm = int(cfg.get("customMarginMm", 15) or 15)
        margin_css = f"{max(0, min(60, cm))}mm"
    else:
        margin_css = "15mm"

    bg_css = "-webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;" if print_bg else ""
    zoom_css = f"body {{ zoom: {scale:.2f}; }}" if abs(scale - 1.0) > 0.01 else ""

    return f"<style>@page {{ size: {page_size_css}; margin: {margin_css}; }} * {{ {bg_css} }} {zoom_css}</style>"


def _render_html_with_chromium(
    html_file_path: str,
    output_path: str,
    html_settings: Optional[Dict[str, Any]] = None,
    timeout_seconds: int = 60,
) -> Optional[int]:
    chrome_bin = _find_chromium_binary()
    if not chrome_bin:
        return None

    cfg = html_settings or {}
    show_hf = bool(cfg.get("headerFooter", False))
    user_data_dir = tempfile.mkdtemp(prefix="pdfflow_chrome_")

    try:
        file_uri = "file:///" + os.path.abspath(html_file_path).replace("\\", "/")
        cmd = [
            chrome_bin,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-extensions",
            "--disable-background-networking",
            "--virtual-time-budget=5000",
            f"--user-data-dir={user_data_dir}",
            f"--print-to-pdf={os.path.abspath(output_path)}",
        ]
        if not show_hf:
            cmd.append("--no-pdf-header-footer")
        cmd.append(file_uri)

        subprocess.run(
            cmd,
            capture_output=True,
            timeout=timeout_seconds,
        )
        if os.path.exists(output_path) and os.path.getsize(output_path) > 0:
            reader = pypdf.PdfReader(output_path)
            if len(reader.pages) > 0:
                return os.path.getsize(output_path)
    except subprocess.TimeoutExpired:
        raise ProcessingTimeoutError("HTML to PDF rendering timed out.")
    except Exception:
        return None
    finally:
        shutil.rmtree(user_data_dir, ignore_errors=True)
    return None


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
    html_settings: Optional[Dict[str, Any]] = None,
    base_url: Optional[str] = None,
) -> int:
    """
    Converts HTML files, ZIP-bundled HTML+assets, or fetched webpage HTML into PDF.
    Uses headless Chromium when available (for modern CSS/Flexbox/Grid/SVG/JS)
    and falls back to SSRF-safe xhtml2pdf.
    """
    ext = os.path.splitext(input_path)[1].lower()
    zip_extract_dir: Optional[str] = None
    temp_html_path: Optional[str] = None

    try:
        target_html_path = input_path
        if ext == ".zip":
            import zipfile
            zip_extract_dir = tempfile.mkdtemp(prefix="pdfflow_html_zip_")
            with zipfile.ZipFile(input_path, "r") as zf:
                for member in zf.infolist():
                    member_path = os.path.abspath(os.path.join(zip_extract_dir, member.filename))
                    if not member_path.startswith(os.path.abspath(zip_extract_dir) + os.sep):
                        raise PdfEngineError("INVALID_ARCHIVE", "Unsafe file path detected in ZIP archive.")
                zf.extractall(zip_extract_dir)

            html_candidates: List[str] = []
            for root_dir, _, files in os.walk(zip_extract_dir):
                for fn in files:
                    if fn.lower().endswith((".html", ".htm")):
                        html_candidates.append(os.path.join(root_dir, fn))
            if not html_candidates:
                raise PdfEngineError("NO_HTML_FOUND", "No .html or .htm file found inside the ZIP archive.")
            html_candidates.sort(key=lambda p: (0 if os.path.basename(p).lower() == "index.html" else 1, len(p)))
            target_html_path = html_candidates[0]

        with open(target_html_path, "r", encoding="utf-8", errors="replace") as f:
            html_content = f.read()

        # Block file:// references in HTML for local filesystem security
        cleaned_html = re.sub(r"file://[^\s\"'<>]*", "", html_content, flags=re.IGNORECASE)
        if "<html" not in cleaned_html.lower():
            cleaned_html = f"<!DOCTYPE html><html><head><meta charset='utf-8'></head><body>{cleaned_html}</body></html>"

        injected_css = _build_html_page_css(html_settings)
        base_tag = f'<base href="{base_url}">' if base_url and "<base" not in cleaned_html.lower() else ""

        if "</head>" in cleaned_html.lower():
            cleaned_html = re.sub(
                r"</head>",
                f"{base_tag}{injected_css}</head>",
                cleaned_html,
                count=1,
                flags=re.IGNORECASE,
            )
        else:
            cleaned_html = f"{base_tag}{injected_css}{cleaned_html}"

        # Write prepared HTML alongside assets (if ZIP) or in temp file
        if zip_extract_dir:
            temp_html_path = os.path.join(os.path.dirname(target_html_path), "_pdfflow_render.html")
        else:
            fd, temp_html_path = tempfile.mkstemp(suffix=".html")
            os.close(fd)
        with open(temp_html_path, "w", encoding="utf-8") as tf:
            tf.write(cleaned_html)

        # Tier 1: Headless Chromium (full CSS Grid, Flexbox, SVG, Web Fonts, JS)
        chrome_size = _render_html_with_chromium(
            temp_html_path,
            output_path,
            html_settings=html_settings,
            timeout_seconds=min(timeout_seconds, 60),
        )
        if chrome_size is not None:
            return chrome_size

        # Tier 2: Pure-Python SSRF-safe xhtml2pdf fallback (strips <script>)
        sanitized_html = re.sub(
            r"<script\b[^>]*>.*?</script>",
            "",
            cleaned_html,
            flags=re.IGNORECASE | re.DOTALL,
        )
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
    finally:
        if temp_html_path and os.path.exists(temp_html_path):
            try:
                os.remove(temp_html_path)
            except OSError:
                pass
        if zip_extract_dir and os.path.exists(zip_extract_dir):
            shutil.rmtree(zip_extract_dir, ignore_errors=True)

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "HTML to PDF produced empty output.")

    return os.path.getsize(output_path)


def url_to_pdf(
    webpage_url: str,
    output_path: str,
    timeout_seconds: int = 120,
    html_settings: Optional[Dict[str, Any]] = None,
) -> int:
    """Fetches a public webpage safely (SSRF-protected) and renders it to PDF."""
    from app.services.url_security import fetch_public_webpage_html

    final_url, html_text = fetch_public_webpage_html(webpage_url)
    fd, tmp_html = tempfile.mkstemp(suffix=".html")
    os.close(fd)
    try:
        with open(tmp_html, "w", encoding="utf-8") as f:
            f.write(html_text)
        return html_to_pdf(
            tmp_html,
            output_path,
            timeout_seconds=timeout_seconds,
            html_settings=html_settings,
            base_url=final_url,
        )
    finally:
        if os.path.exists(tmp_html):
            try:
                os.remove(tmp_html)
            except OSError:
                pass


_PDF_FONT_MAP = {
    "helvetica": "Arial",
    "helveticaneue": "Arial",
    "arial": "Arial",
    "arialmt": "Arial",
    "times": "Times New Roman",
    "timesroman": "Times New Roman",
    "timesnewroman": "Times New Roman",
    "timesnewromanps": "Times New Roman",
    "courier": "Courier New",
    "couriernew": "Courier New",
    "couriernewps": "Courier New",
    "calibri": "Calibri",
    "cambria": "Cambria",
    "georgia": "Georgia",
    "verdana": "Verdana",
    "tahoma": "Tahoma",
    "trebuchetms": "Trebuchet MS",
    "garamond": "Garamond",
    "segoeui": "Segoe UI",
    "symbol": "Symbol",
}

_FONT_SUFFIX_RE = re.compile(
    r"[-_,]?(BoldItalic|BoldOblique|SemiBold|Semibold|DemiBold|ExtraBold|UltraBold|ExtraLight|"
    r"Bold|Italic|Oblique|Regular|Medium|Light|Thin|Black|Heavy|Condensed|Narrow|MT|PS)+$",
    flags=re.IGNORECASE,
)


def _clean_subset_font_name(raw_name: Optional[str]) -> Optional[str]:
    """Strips 6-letter PDF subset prefixes (ABCDEF+) and PostScript style suffixes."""
    if not raw_name:
        return None
    cleaned = raw_name.strip()
    if not cleaned:
        return None
    # Strip 6-letter subset prefix (e.g. ABCDEF+Arial-BoldMT -> Arial-BoldMT)
    if re.match(r"^[A-Za-z]{6}\+", cleaned):
        cleaned = cleaned.split("+", 1)[1]
    # Repeatedly strip trailing PostScript/weight suffixes
    prev = None
    while prev != cleaned:
        prev = cleaned
        cleaned = _FONT_SUFFIX_RE.sub("", cleaned).strip("-_, ")
    if not cleaned:
        return "Arial"
    key = re.sub(r"[\s\-_]+", "", cleaned).lower()
    return _PDF_FONT_FONT_LOOKUP(key, cleaned)


def _PDF_FONT_FONT_LOOKUP(key: str, fallback: str) -> str:
    return _PDF_FONT_MAP.get(key, fallback)


def _normalize_docx_fonts(docx_path: str) -> None:
    """Runs a python-docx pass to replace subsetted/PostScript font names with clean Word font families."""
    doc = DocxDocument(docx_path)

    def _normalize_paragraphs(paragraphs: Any) -> None:
        for para in paragraphs:
            for run in para.runs:
                if run.font.name:
                    norm = _clean_subset_font_name(run.font.name)
                    if norm and norm != run.font.name:
                        run.font.name = norm

    def _normalize_tables(tables: Any) -> None:
        for tbl in tables:
            for row in tbl.rows:
                for cell in row.cells:
                    _normalize_paragraphs(cell.paragraphs)
                    if cell.tables:
                        _normalize_tables(cell.tables)

    _normalize_paragraphs(doc.paragraphs)
    _normalize_tables(doc.tables)
    for section in doc.sections:
        for container in (section.header, section.footer, section.first_page_header, section.first_page_footer):
            if container is not None:
                _normalize_paragraphs(container.paragraphs)
                _normalize_tables(container.tables)

    for style in doc.styles:
        try:
            if getattr(style, "font", None) and style.font.name:
                norm = _clean_subset_font_name(style.font.name)
                if norm and norm != style.font.name:
                    style.font.name = norm
        except Exception:
            pass

    doc.save(docx_path)


def _pdf_to_word_adobe(
    input_path: str,
    output_path: str,
    client_id: str,
    client_secret: str,
) -> Optional[int]:
    """Tier 1: Adobe PDF Services ExportPDF API (DOCX). Returns output size or None to skip/fallback."""
    try:
        from adobe.pdfservices.operation.auth.service_principal_credentials import ServicePrincipalCredentials
        from adobe.pdfservices.operation.exception.exceptions import SdkException, ServiceApiException, ServiceUsageException
        from adobe.pdfservices.operation.io.cloud_asset import CloudAsset
        from adobe.pdfservices.operation.io.stream_asset import StreamAsset
        from adobe.pdfservices.operation.pdf_services import PDFServices
        from adobe.pdfservices.operation.pdf_services_media_type import PDFServicesMediaType
        from adobe.pdfservices.operation.pdfjobs.jobs.export_pdf_job import ExportPDFJob
        from adobe.pdfservices.operation.pdfjobs.params.export_pdf.export_pdf_params import ExportPDFParams
        from adobe.pdfservices.operation.pdfjobs.params.export_pdf.export_pdf_target_format import ExportPDFTargetFormat
        from adobe.pdfservices.operation.pdfjobs.result.export_pdf_result import ExportPDFResult
    except ImportError:
        logger.warning("pdf_to_word [Tier 1 Adobe]: pdfservices-sdk is not installed; skipping to Tier 2.")
        return None

    try:
        with open(input_path, "rb") as f:
            input_stream = f.read()

        credentials = ServicePrincipalCredentials(client_id=client_id, client_secret=client_secret)
        pdf_services = PDFServices(credentials=credentials)
        input_asset = pdf_services.upload(input_stream=input_stream, mime_type=PDFServicesMediaType.PDF)
        export_params = ExportPDFParams(target_format=ExportPDFTargetFormat.DOCX)
        export_job = ExportPDFJob(input_asset=input_asset, export_pdf_params=export_params)
        location = pdf_services.submit(export_job)
        response = pdf_services.get_job_result(location, ExportPDFResult)

        result_asset: CloudAsset = response.get_result().get_asset()
        stream_asset: StreamAsset = pdf_services.get_content(result_asset)
        with open(output_path, "wb") as out_f:
            out_f.write(stream_asset.get_input_stream())

        if os.path.exists(output_path) and os.path.getsize(output_path) > 0:
            return os.path.getsize(output_path)
    except (ServiceApiException, ServiceUsageException, SdkException) as exc:
        logger.warning("pdf_to_word [Tier 1 Adobe] failed (%s); falling back to Tier 2.", exc)
    except Exception as exc:
        logger.warning("pdf_to_word [Tier 1 Adobe] unexpected error (%s); falling back to Tier 2.", exc)
    return None


def _pdf_to_word_pdf2docx(
    input_path: str,
    output_path: str,
    ocr: bool = False,
) -> int:
    """Tier 2: Primary free Linux engine using pdf2docx with tuned table/layout settings + font normalization."""
    from pdf2docx import Converter

    # Note: pdf2docx raises SystemExit if ocr=1 ("not implemented yet"), so always pass ocr=0.
    cv = Converter(input_path)
    try:
        cv.convert(
            output_path,
            multi_processing=False,
            ocr=0,
            parse_lattice_table=True,
            parse_stream_table=True,
            connected_border_tolerance=0.5,
            line_overlap_threshold=0.9,
            min_section_height=20.0,
        )
    finally:
        cv.close()

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "pdf2docx produced empty output.")

    _normalize_docx_fonts(output_path)
    return os.path.getsize(output_path)


def _pdf_to_word_libreoffice(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
) -> Optional[int]:
    """Tier 3: Headless LibreOffice Writer PDF import fallback."""
    soffice = find_libreoffice_binary()
    if not soffice:
        return None

    out_dir = os.path.dirname(output_path)
    cmd = [
        soffice,
        "--headless",
        "--norestore",
        "--infilter=writer_pdf_import",
        "--convert-to",
        "docx",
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
        raise ProcessingTimeoutError(f"LibreOffice PDF to Word timed out after {timeout_seconds}s.")
    except subprocess.CalledProcessError as exc:
        stderr_snippet = (exc.stderr or b"").decode("utf-8", errors="ignore")[:300]
        logger.warning("pdf_to_word [Tier 3 LibreOffice] failed: %s", stderr_snippet)
        return None

    base_name = os.path.splitext(os.path.basename(input_path))[0]
    generated = os.path.join(out_dir, f"{base_name}.docx")
    if os.path.exists(generated) and generated != output_path:
        os.replace(generated, output_path)

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        return None

    _normalize_docx_fonts(output_path)
    return os.path.getsize(output_path)


def pdf_to_word(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
    ocr: bool = False,
    progress_callback: Optional[Callable[[int], None]] = None,
    cancel_event: Optional[Any] = None,
) -> int:
    """
    Linux-first PDF-to-Word (.docx) conversion chain:
      Tier 1 (Optional): Adobe PDF Services ExportPDF API (when credentials exist)
      Tier 2 (Primary Free): pdf2docx with tuned table/layout params + font normalization
      Tier 3 (Fallback): LibreOffice headless writer_pdf_import -> docx
    """
    from app.core.config import settings

    def _report(pct: int) -> None:
        if progress_callback is not None:
            try:
                progress_callback(max(0, min(95, int(pct))))
            except Exception:
                pass

    def _check_cancelled() -> None:
        if cancel_event is not None and cancel_event.is_set():
            raise ProcessingTimeoutError(f"PDF to Word conversion timed out after {timeout_seconds}s.")

    # Reject encrypted PDFs cleanly before invoking any tier
    try:
        reader = pypdf.PdfReader(input_path)
        if reader.is_encrypted:
            raise PasswordRequiredError("This PDF is password-protected. Please unlock it first.")
    except PasswordRequiredError:
        raise
    except Exception:
        pass

    deadline = time.monotonic() + timeout_seconds if timeout_seconds and timeout_seconds > 0 else None
    _report(25)

    # Tier 1: Optional Adobe PDF Services API
    client_id = (settings.PDF_SERVICES_CLIENT_ID or os.getenv("PDF_SERVICES_CLIENT_ID") or "").strip()
    client_secret = (settings.PDF_SERVICES_CLIENT_SECRET or os.getenv("PDF_SERVICES_CLIENT_SECRET") or "").strip()
    if client_id and client_secret:
        _check_cancelled()
        logger.info("pdf_to_word: attempting Tier 1 (Adobe PDF Services API) for %s", os.path.basename(input_path))
        _report(45)
        adobe_size = _pdf_to_word_adobe(input_path, output_path, client_id, client_secret)
        if adobe_size is not None:
            logger.info("pdf_to_word: completed via Tier 1 (Adobe PDF Services API), %d bytes", adobe_size)
            _report(90)
            return adobe_size
    else:
        logger.info("pdf_to_word: Adobe credentials not set, skipping Tier 1 -> using Tier 2 (pdf2docx).")

    # Tier 2: Primary Free Linux Engine (pdf2docx + python-docx font normalization)
    _check_cancelled()
    try:
        logger.info("pdf_to_word: running Tier 2 (pdf2docx + font normalization) for %s", os.path.basename(input_path))
        _report(45)
        size = _pdf_to_word_pdf2docx(input_path, output_path, ocr=ocr)
        logger.info("pdf_to_word: completed via Tier 2 (pdf2docx), %d bytes", size)
        _report(90)
        return size
    except PdfEngineError:
        raise
    except Exception as exc:
        logger.warning("pdf_to_word [Tier 2 pdf2docx] failed (%s); falling back to Tier 3 (LibreOffice).", exc)

    # Tier 3: LibreOffice Headless Fallback
    _check_cancelled()
    remaining_timeout = max(15, int(deadline - time.monotonic())) if deadline is not None else timeout_seconds
    logger.info("pdf_to_word: running Tier 3 (LibreOffice headless) for %s", os.path.basename(input_path))
    _report(65)
    lo_size = _pdf_to_word_libreoffice(input_path, output_path, timeout_seconds=remaining_timeout)
    if lo_size is not None:
        logger.info("pdf_to_word: completed via Tier 3 (LibreOffice headless), %d bytes", lo_size)
        _report(90)
        return lo_size

    raise PdfEngineError(
        "PROCESSING_FAILED",
        "Failed to convert PDF to Word across all available engines.",
    )


def pdf_to_powerpoint(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
    mode: str = "editable",
) -> int:
    """
    Converts PDF pages into a valid PPTX presentation.
    - mode='editable' (default): Hybrid reconstruction creating editable TextBoxes,
      editable Tables, and separate Image shapes at their original PDF coordinates
      (preserving visual layout on scanned/image-only pages).
    - mode='visual': Renders each page as a high-res slide image with speaker notes.
    """
    try:
        from pptx.dml.color import RGBColor as PptxRGBColor
        from pptx.enum.shapes import MSO_SHAPE
        from pptx.enum.text import PP_ALIGN
        from pptx.util import Pt as PptxPt
        from app.services.pdf_to_word_engine import (
            _chars_to_lines,
            _group_lines_into_blocks,
            _inside_any_bbox,
        )

        # Reject encrypted PDFs cleanly
        in_reader = pypdf.PdfReader(input_path)
        if in_reader.is_encrypted:
            raise PasswordRequiredError("This PDF is password-protected. Please unlock it first.")

        prs = Presentation()
        blank_layout = prs.slide_layouts[6]

        pdf_doc = pdfium.PdfDocument(input_path)
        if len(pdf_doc) == 0:
            raise PdfEngineError("PROCESSING_FAILED", "PDF has no pages.")

        first_page = pdf_doc[0]
        w_pt, h_pt = first_page.get_size()
        if w_pt > 0 and h_pt > 0:
            prs.slide_width = Inches(w_pt / 72.0)
            prs.slide_height = Inches(h_pt / 72.0)

        with pdfplumber.open(input_path) as plumber_pdf:
            for idx in range(len(pdf_doc)):
                ium_page = pdf_doc[idx]
                slide = prs.slides.add_slide(blank_layout)
                p_page = plumber_pdf.pages[idx] if idx < len(plumber_pdf.pages) else None

                chars = (p_page.chars or []) if p_page else []
                images = (p_page.images or []) if p_page else []
                found_tables = (p_page.find_tables() or []) if p_page else []
                is_scanned = len(chars) < 10 and len(images) >= 1

                if mode == "visual" or p_page is None or is_scanned:
                    bitmap = ium_page.render(scale=2.0)
                    pil_image = bitmap.to_pil()
                    img_buf = io.BytesIO()
                    pil_image.save(img_buf, format="PNG")
                    img_buf.seek(0)
                    slide.shapes.add_picture(
                        img_buf,
                        left=0,
                        top=0,
                        width=prs.slide_width,
                        height=prs.slide_height,
                    )
                    if p_page is not None:
                        txt = (p_page.extract_text() or "").strip()
                        if txt:
                            slide.notes_slide.notes_text_frame.text = txt
                    continue

                # Editable hybrid reconstruction
                page_w = float(p_page.width or w_pt or 720.0)
                page_h = float(p_page.height or h_pt or 540.0)
                scale_x = (prs.slide_width / Inches(1)) / (page_w / 72.0)
                scale_y = (prs.slide_height / Inches(1)) / (page_h / 72.0)

                table_bboxes = [tuple(float(v) for v in tbl.bbox) for tbl in found_tables]

                # 0. Native Vector Shapes (rectangles & lines outside tables)
                for rect in (p_page.rects or []):
                    rx0 = max(0.0, float(rect.get("x0", 0)))
                    rtop = max(0.0, float(rect.get("top", 0)))
                    rx1 = min(page_w, float(rect.get("x1", 0)))
                    rbot = min(page_h, float(rect.get("bottom", 0)))
                    rw, rh = rx1 - rx0, rbot - rtop
                    if rw < 4 or rh < 2 or _inside_any_bbox(rx0, rtop, rx1, rbot, table_bboxes):
                        continue
                    # Skip full-page white background rects
                    if rw > page_w * 0.96 and rh > page_h * 0.96:
                        continue
                    shp = slide.shapes.add_shape(
                        MSO_SHAPE.RECTANGLE,
                        Inches((rx0 * scale_x) / 72.0),
                        Inches((rtop * scale_y) / 72.0),
                        Inches((rw * scale_x) / 72.0),
                        Inches((rh * scale_y) / 72.0),
                    )
                    nfill = rect.get("non_stroking_color")
                    if isinstance(nfill, (tuple, list)) and len(nfill) >= 3:
                        shp.fill.solid()
                        shp.fill.fore_color.rgb = PptxRGBColor(
                            int(min(1, max(0, nfill[0])) * 255),
                            int(min(1, max(0, nfill[1])) * 255),
                            int(min(1, max(0, nfill[2])) * 255),
                        )
                    else:
                        shp.fill.background()
                    scol = rect.get("stroking_color")
                    if isinstance(scol, (tuple, list)) and len(scol) >= 3:
                        shp.line.color.rgb = PptxRGBColor(
                            int(min(1, max(0, scol[0])) * 255),
                            int(min(1, max(0, scol[1])) * 255),
                            int(min(1, max(0, scol[2])) * 255),
                        )
                        shp.line.width = PptxPt(max(0.5, float(rect.get("linewidth", 1) or 1)))
                    else:
                        shp.line.fill.background()

                # 1. Editable Tables
                for tbl in found_tables:
                    extracted = tbl.extract() or []
                    clean_rows = [
                        [("" if c is None else str(c).strip()) for c in row]
                        for row in extracted
                        if row and any(c is not None and str(c).strip() != "" for c in row)
                    ]
                    if not clean_rows:
                        continue
                    bx0, btop, bx1, bbot = [float(v) for v in tbl.bbox]
                    n_rows = len(clean_rows)
                    n_cols = max(len(r) for r in clean_rows)
                    t_shape = slide.shapes.add_table(
                        n_rows,
                        n_cols,
                        Inches((bx0 * scale_x) / 72.0),
                        Inches((btop * scale_y) / 72.0),
                        Inches((max(40.0, bx1 - bx0) * scale_x) / 72.0),
                        Inches((max(24.0, bbot - btop) * scale_y) / 72.0),
                    ).table
                    for r_i, row in enumerate(clean_rows):
                        for c_i in range(n_cols):
                            cell = t_shape.cell(r_i, c_i)
                            cell.text = row[c_i] if c_i < len(row) else ""
                            for para in cell.text_frame.paragraphs:
                                for run in para.runs:
                                    run.font.size = PptxPt(10)
                                    if r_i == 0:
                                        run.font.bold = True

                # 2. Separate Editable Image Objects
                if images:
                    render_scale = 2.0
                    pil_full = ium_page.render(scale=render_scale).to_pil()
                    for img_meta in images:
                        ix0 = max(0.0, float(img_meta.get("x0", 0)))
                        itop = max(0.0, float(img_meta.get("top", 0)))
                        ix1 = min(page_w, float(img_meta.get("x1", page_w)))
                        ibottom = min(page_h, float(img_meta.get("bottom", page_h)))
                        if (ix1 - ix0) < 8 or (ibottom - itop) < 8:
                            continue
                        if _inside_any_bbox(ix0, itop, ix1, ibottom, table_bboxes):
                            continue
                        crop_box = (
                            int(ix0 * render_scale),
                            int(itop * render_scale),
                            int(ix1 * render_scale),
                            int(ibottom * render_scale),
                        )
                        if crop_box[2] <= crop_box[0] or crop_box[3] <= crop_box[1]:
                            continue
                        cropped = pil_full.crop(crop_box)
                        ibuf = io.BytesIO()
                        cropped.save(ibuf, format="PNG")
                        ibuf.seek(0)
                        slide.shapes.add_picture(
                            ibuf,
                            Inches((ix0 * scale_x) / 72.0),
                            Inches((itop * scale_y) / 72.0),
                            width=Inches(((ix1 - ix0) * scale_x) / 72.0),
                            height=Inches(((ibottom - itop) * scale_y) / 72.0),
                        )

                # 3. Editable TextBoxes positioned by PDF coordinates
                non_table_chars = [
                    c for c in chars
                    if not _inside_any_bbox(
                        float(c["x0"]),
                        float(c["top"]),
                        float(c.get("x1", c["x0"])),
                        float(c.get("bottom", c["top"])),
                        table_bboxes,
                    )
                ]
                lines = _chars_to_lines(non_table_chars)
                blocks = _group_lines_into_blocks(lines, page_w)

                def _emit_textbox(para_lines: List[Any], bx0: float, btop: float, bx1: float, bbot: float) -> None:
                    tb_w = max(72.0, (bx1 - bx0) + 18.0)
                    tb_h = max(20.0, (bbot - btop) + 10.0)
                    tb = slide.shapes.add_textbox(
                        Inches((bx0 * scale_x) / 72.0),
                        Inches((btop * scale_y) / 72.0),
                        Inches((tb_w * scale_x) / 72.0),
                        Inches((tb_h * scale_y) / 72.0),
                    )
                    tf = tb.text_frame
                    tf.word_wrap = True
                    p0 = tf.paragraphs[0]
                    mid_x = (bx0 + bx1) / 2.0
                    inferred_align = (
                        PP_ALIGN.CENTER
                        if abs(mid_x - (page_w / 2.0)) < 20.0 and (bx1 - bx0) < page_w * 0.8
                        else PP_ALIGN.LEFT
                    )
                    for l_idx, ln in enumerate(para_lines):
                        p = p0 if l_idx == 0 else tf.add_paragraph()
                        p.alignment = inferred_align
                        for r_data in ln.runs:
                            run = p.add_run()
                            run.text = r_data.text
                            run.font.name = r_data.style.font_name
                            run.font.size = PptxPt(r_data.style.font_size)
                            run.font.bold = r_data.style.bold
                            run.font.italic = r_data.style.italic
                            if r_data.style.color:
                                run.font.color.rgb = PptxRGBColor(*r_data.style.color)

                for blk in blocks:
                    if blk.kind == "paragraph":
                        _emit_textbox(blk.payload, blk.x0, blk.top, blk.x1, blk.bottom)
                    elif blk.kind == "columns":
                        left_col, right_col, _ = blk.payload
                        if left_col:
                            _emit_textbox(
                                left_col,
                                min(l.x0 for l in left_col),
                                min(l.top for l in left_col),
                                max(l.x1 for l in left_col),
                                max(l.bottom for l in left_col),
                            )
                        if right_col:
                            _emit_textbox(
                                right_col,
                                min(l.x0 for l in right_col),
                                min(l.top for l in right_col),
                                max(l.x1 for l in right_col),
                                max(l.bottom for l in right_col),
                            )

        pdf_doc.close()
        prs.save(output_path)
        val_prs = Presentation(output_path)
        if len(val_prs.slides) == 0:
            raise PdfEngineError("PROCESSING_FAILED", "Generated PPTX contains zero slides.")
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
    excel_settings: Optional[Dict[str, Any]] = None,
) -> int:
    """Extracts tabular data from PDF pages into a valid XLSX workbook."""
    from app.services.excel_engines import pdf_to_excel as _pdf_to_excel

    return _pdf_to_excel(
        input_path,
        output_path,
        timeout_seconds=timeout_seconds,
        excel_settings=excel_settings,
    )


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


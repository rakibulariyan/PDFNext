"""
Excel Conversion Engines (Excel <-> PDF)
========================================
Provides:
1. High-fidelity Excel-to-PDF (.xlsx, .xls, .csv) via LibreOffice Calc headless
   with an enhanced ReportLab fallback preserving fonts, fills, borders, merges,
   alignments, number/currency/date formats, column widths, and print settings.
2. Genuine PDF-to-Excel (.pdf -> .xlsx) with bordered table extraction,
   borderless geometric word-clustering for invoices/financial statements,
   optional Tesseract TSV OCR for scanned pages, typed cells, and clean formatting.
"""

import csv
import io
import os
import re
import shutil
import subprocess
import tempfile
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple

import openpyxl
import pdfplumber
import pypdf
import pypdfium2 as pdfium
from openpyxl.styles import Alignment as XLAlignment
from openpyxl.styles import Border as XLBorder
from openpyxl.styles import Font as XLFont
from openpyxl.styles import PatternFill as XLPatternFill
from openpyxl.styles import Side as XLSide
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A3, A4, legal, letter, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Image as RLImage,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.flowables import PageBreak

from app.services.pdf_engines import (
    PasswordRequiredError,
    PdfEngineError,
    ProcessingTimeoutError,
)

OLE2_MAGIC_BYTES = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
MAX_WORKSHEETS = 50
MAX_ROWS_PER_SHEET = 25000
MAX_COLS_PER_SHEET = 100

PAGE_SIZE_MAP = {
    "A4": A4,
    "A3": A3,
    "LETTER": letter,
    "LEGAL": legal,
}

PAPER_SIZE_CODE_MAP = {
    "LETTER": 1,
    "LEGAL": 5,
    "A3": 8,
    "A4": 9,
}


def _find_libreoffice_binary() -> Optional[str]:
    for binary in ("soffice", "libreoffice"):
        path = shutil.which(binary)
        if path:
            return path
    if os.name == "nt":
        for candidate in (
            r"C:\Program Files\LibreOffice\program\soffice.exe",
            r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
        ):
            if os.path.exists(candidate):
                return candidate
    return None


def _escape_xml(text: str) -> str:
    return (
        text.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def _run_libreoffice_pdf(input_path: str, output_path: str, timeout_seconds: int) -> Optional[int]:
    soffice = _find_libreoffice_binary()
    if not soffice:
        return None
    out_dir = os.path.dirname(output_path)
    with tempfile.TemporaryDirectory(prefix="pdfflow_lo_prof_") as prof_dir:
        prof_uri = "file:///" + prof_dir.replace("\\", "/").lstrip("/")
        cmd = [
            soffice,
            "--headless",
            "--invisible",
            "--nodefault",
            "--norestore",
            f"-env:UserInstallation={prof_uri}",
            "--convert-to",
            "pdf",
            "--outdir",
            out_dir,
            input_path,
        ]
        try:
            subprocess.run(cmd, capture_output=True, check=True, timeout=timeout_seconds)
        except subprocess.TimeoutExpired:
            raise ProcessingTimeoutError("Spreadsheet conversion timed out.")
        except subprocess.CalledProcessError:
            raise PdfEngineError("PROCESSING_FAILED", "Spreadsheet conversion failed.")

    base_name = os.path.splitext(os.path.basename(input_path))[0]
    generated = os.path.join(out_dir, f"{base_name}.pdf")
    if os.path.exists(generated) and generated != output_path:
        os.replace(generated, output_path)

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Spreadsheet conversion produced empty output.")
    return os.path.getsize(output_path)


def _filter_selected_sheets(wb: openpyxl.Workbook, settings: Dict[str, Any]) -> List[Any]:
    scope = str(settings.get("sheet_scope", "all")).lower()
    sheets = list(wb.worksheets)
    if not sheets:
        return []
    if scope == "active":
        active = wb.active or sheets[0]
        return [active]
    if scope == "selected":
        raw_sel = settings.get("selected_sheets") or []
        if isinstance(raw_sel, str):
            wanted = {s.strip().lower() for s in raw_sel.split(",") if s.strip()}
        elif isinstance(raw_sel, list):
            wanted = {str(s).strip().lower() for s in raw_sel if str(s).strip()}
        else:
            wanted = set()
        if wanted:
            matched = [ws for ws in sheets if ws.title.strip().lower() in wanted]
            if matched:
                return matched
            raise PdfEngineError(
                "INVALID_SHEET_SELECTION",
                "None of the specified worksheet names were found in this workbook.",
            )
    return sheets[:MAX_WORKSHEETS]


def _apply_xlsx_print_settings(wb: openpyxl.Workbook, settings: Dict[str, Any]) -> None:
    selected = _filter_selected_sheets(wb, settings)
    keep_titles = {ws.title for ws in selected}
    for ws in list(wb.worksheets):
        if ws.title not in keep_titles and len(wb.worksheets) > 1:
            wb.remove(ws)

    orientation = str(settings.get("orientation", "original")).lower()
    page_size = str(settings.get("page_size", "original")).upper()
    fit_mode = str(settings.get("fit_mode", "original")).lower()
    gridlines = str(settings.get("gridlines", "original")).lower()
    repeat_header = settings.get("repeat_header", True)
    margin_preset = str(settings.get("margin_preset", "normal")).lower()
    page_numbers = bool(settings.get("page_numbers", False))
    try:
        scale_percent = max(10, min(400, int(settings.get("scale_percent", 100))))
    except (TypeError, ValueError):
        scale_percent = 100

    for ws in wb.worksheets:
        if orientation in ("portrait", "landscape"):
            ws.page_setup.orientation = orientation
        if page_size in PAPER_SIZE_CODE_MAP:
            ws.page_setup.paperSize = PAPER_SIZE_CODE_MAP[page_size]
        if margin_preset == "narrow":
            ws.page_margins.left = ws.page_margins.right = 0.25
            ws.page_margins.top = ws.page_margins.bottom = 0.35
        elif margin_preset == "wide":
            ws.page_margins.left = ws.page_margins.right = 0.75
            ws.page_margins.top = ws.page_margins.bottom = 0.75
        if page_numbers:
            ws.oddFooter.center.text = "Page &P of &N"
        if fit_mode == "fit_columns":
            ws.sheet_properties.pageSetUpPr.fitToPage = True
            ws.page_setup.fitToWidth = 1
            ws.page_setup.fitToHeight = 0
        elif fit_mode == "fit_page":
            ws.sheet_properties.pageSetUpPr.fitToPage = True
            ws.page_setup.fitToWidth = 1
            ws.page_setup.fitToHeight = 1
        elif fit_mode == "custom":
            ws.sheet_properties.pageSetUpPr.fitToPage = False
            ws.page_setup.scale = scale_percent
        if gridlines in ("on", "off") and ws.views.sheetView:
            ws.views.sheetView[0].showGridLines = gridlines == "on"
        if repeat_header and not ws.print_title_rows:
            ws.print_title_rows = "1:1"


_UNICODE_FONTS_REGISTERED: Optional[Tuple[str, str, str, str]] = None


def _get_unicode_font_names() -> Tuple[str, str, str, str]:
    """
    Registers a Unicode TrueType font family (supporting ₹, €, £, etc.) with ReportLab.
    Returns (regular, bold, italic, bold_italic) font names, falling back to Helvetica if unavailable.
    """
    global _UNICODE_FONTS_REGISTERED
    if _UNICODE_FONTS_REGISTERED is not None:
        return _UNICODE_FONTS_REGISTERED

    candidates = [
        # Linux (fonts-dejavu-core)
        (
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-BoldOblique.ttf",
        ),
        # Windows (Arial)
        (
            r"C:\Windows\Fonts\arial.ttf",
            r"C:\Windows\Fonts\arialbd.ttf",
            r"C:\Windows\Fonts\ariali.ttf",
            r"C:\Windows\Fonts\arialbi.ttf",
        ),
        # Windows (Segoe UI)
        (
            r"C:\Windows\Fonts\segoeui.ttf",
            r"C:\Windows\Fonts\segoeuib.ttf",
            r"C:\Windows\Fonts\segoeuii.ttf",
            r"C:\Windows\Fonts\segoeuiz.ttf",
        ),
    ]

    for reg_p, bold_p, ital_p, bi_p in candidates:
        if os.path.exists(reg_p):
            try:
                pdfmetrics.registerFont(TTFont("PDFFlowUnicode", reg_p))
                b_name = "PDFFlowUnicode-Bold" if os.path.exists(bold_p) else "PDFFlowUnicode"
                if os.path.exists(bold_p):
                    pdfmetrics.registerFont(TTFont("PDFFlowUnicode-Bold", bold_p))
                i_name = "PDFFlowUnicode-Italic" if os.path.exists(ital_p) else "PDFFlowUnicode"
                if os.path.exists(ital_p):
                    pdfmetrics.registerFont(TTFont("PDFFlowUnicode-Italic", ital_p))
                bi_name = "PDFFlowUnicode-BoldItalic" if os.path.exists(bi_p) else b_name
                if os.path.exists(bi_p):
                    pdfmetrics.registerFont(TTFont("PDFFlowUnicode-BoldItalic", bi_p))
                registerFontFamily(
                    "PDFFlowUnicode",
                    normal="PDFFlowUnicode",
                    bold=b_name,
                    italic=i_name,
                    boldItalic=bi_name,
                )
                _UNICODE_FONTS_REGISTERED = ("PDFFlowUnicode", b_name, i_name, bi_name)
                return _UNICODE_FONTS_REGISTERED
            except Exception:
                continue

    _UNICODE_FONTS_REGISTERED = ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique")
    return _UNICODE_FONTS_REGISTERED


def _openpyxl_color_to_rl(color_obj: Any) -> Optional[colors.Color]:
    if color_obj is None:
        return None
    rgb = getattr(color_obj, "rgb", None)
    if isinstance(rgb, str) and len(rgb) in (6, 8):
        hex_str = rgb[-6:]
        try:
            r = int(hex_str[0:2], 16) / 255.0
            g = int(hex_str[2:4], 16) / 255.0
            b = int(hex_str[4:6], 16) / 255.0
            return colors.Color(r, g, b)
        except ValueError:
            return None
    # Handle standard indexed colors if rgb is not directly set
    idx = getattr(color_obj, "indexed", None)
    if isinstance(idx, int) and 0 <= idx < 64:
        from openpyxl.styles.colors import COLOR_INDEX
        if idx < len(COLOR_INDEX):
            c_hex = str(COLOR_INDEX[idx])[-6:]
            try:
                return colors.Color(
                    int(c_hex[0:2], 16) / 255.0,
                    int(c_hex[2:4], 16) / 255.0,
                    int(c_hex[4:6], 16) / 255.0,
                )
            except ValueError:
                return None
    return None


def _format_cell_display(val: Any, number_format: Optional[str] = None) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime):
        if val.hour == 0 and val.minute == 0 and val.second == 0:
            return val.strftime("%Y-%m-%d")
        return val.strftime("%Y-%m-%d %H:%M")
    if isinstance(val, date):
        return val.strftime("%Y-%m-%d")
    if isinstance(val, bool):
        return "TRUE" if val else "FALSE"
    if isinstance(val, (int, float)):
        fmt = number_format or ""
        if "%" in fmt:
            decimals = 2 if ".00" in fmt else (1 if ".0" in fmt else 0)
            return f"{val * 100:.{decimals}f}%"
        curr_match = re.search(r"([\$€£₹])", fmt)
        if curr_match:
            sym = curr_match.group(1)
            decimals = 2 if ".00" in fmt or "." in fmt else 0
            if val < 0:
                return f"-{sym}{abs(val):,.{decimals}f}"
            return f"{sym}{val:,.{decimals}f}"
        if "," in fmt:
            decimals = 2 if ".00" in fmt else (1 if ".0" in fmt else 0)
            return f"{val:,.{decimals}f}"
        if isinstance(val, float) and val.is_integer():
            return str(int(val))
        if isinstance(val, float):
            return f"{val:.4g}" if abs(val) < 1e6 else f"{val:,.2f}"
    return str(val)


def _read_csv_rows(input_path: str) -> List[List[str]]:
    for enc in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            with open(input_path, "r", encoding=enc, newline="") as fh:
                reader = csv.reader(fh)
                rows: List[List[str]] = []
                for idx, row in enumerate(reader):
                    if idx >= MAX_ROWS_PER_SHEET:
                        break
                    rows.append(row[:MAX_COLS_PER_SHEET])
                return rows
        except UnicodeDecodeError:
            continue
    raise PdfEngineError("INVALID_SPREADSHEET", "Could not decode CSV file with UTF-8 or Windows-1252.")


def _csv_to_temp_xlsx(input_path: str, tmp_xlsx: str, settings: Dict[str, Any]) -> None:
    rows = _read_csv_rows(input_path)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = os.path.splitext(os.path.basename(input_path))[0][:31] or "Sheet1"
    for r_idx, row in enumerate(rows, start=1):
        for c_idx, raw in enumerate(row, start=1):
            typed_val, num_fmt = _parse_excel_cell(raw)
            cell = ws.cell(row=r_idx, column=c_idx, value=typed_val)
            if num_fmt:
                cell.number_format = num_fmt
            if r_idx == 1:
                cell.font = XLFont(bold=True, color="0F172A")
                cell.fill = XLPatternFill("solid", fgColor="ECFDF5")
    _apply_xlsx_print_settings(wb, settings)
    wb.save(tmp_xlsx)


def _check_xlsx_not_encrypted(input_path: str) -> None:
    with open(input_path, "rb") as fh:
        header = fh.read(8)
    if header.startswith(OLE2_MAGIC_BYTES):
        raise PasswordRequiredError(
            "This spreadsheet appears to be password-protected or encrypted. Please remove the password and try again."
        )


def excel_to_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
    excel_settings: Optional[Dict[str, Any]] = None,
) -> int:
    """Converts XLS, XLSX, or CSV spreadsheets into paginated PDF."""
    settings = excel_settings or {}
    ext = os.path.splitext(input_path)[1].lower()

    if ext == ".xlsx":
        _check_xlsx_not_encrypted(input_path)

    soffice = _find_libreoffice_binary()
    if soffice:
        has_custom = any(
            settings.get(k) not in (None, "original", "all", True)
            for k in ("sheet_scope", "orientation", "page_size", "fit_mode", "gridlines", "repeat_header")
        )
        if ext == ".xlsx" and has_custom:
            with tempfile.TemporaryDirectory(prefix="pdfflow_xl_") as tmp_dir:
                tmp_xlsx = os.path.join(tmp_dir, os.path.basename(input_path))
                try:
                    wb = openpyxl.load_workbook(input_path, data_only=False)
                except Exception as exc:
                    raise PdfEngineError("INVALID_SPREADSHEET", f"Could not read Excel workbook: {exc}")
                _apply_xlsx_print_settings(wb, settings)
                wb.save(tmp_xlsx)
                lo_size = _run_libreoffice_pdf(tmp_xlsx, output_path, timeout_seconds)
                if lo_size is not None:
                    return lo_size
        elif ext == ".csv":
            with tempfile.TemporaryDirectory(prefix="pdfflow_csv_") as tmp_dir:
                tmp_xlsx = os.path.join(tmp_dir, f"{os.path.splitext(os.path.basename(input_path))[0]}.xlsx")
                _csv_to_temp_xlsx(input_path, tmp_xlsx, settings)
                lo_size = _run_libreoffice_pdf(tmp_xlsx, output_path, timeout_seconds)
                if lo_size is not None:
                    return lo_size
        else:
            lo_size = _run_libreoffice_pdf(input_path, output_path, timeout_seconds)
            if lo_size is not None:
                return lo_size

    if ext == ".xls":
        raise PdfEngineError(
            "UNSUPPORTED_LEGACY_FORMAT",
            "Legacy .xls files require LibreOffice on the server. Please save as .xlsx and try again.",
        )

    # Enhanced ReportLab fallback for .xlsx and .csv
    try:
        if ext == ".csv":
            with tempfile.TemporaryDirectory(prefix="pdfflow_csv_rl_") as tmp_dir:
                tmp_xlsx = os.path.join(tmp_dir, "converted.xlsx")
                _csv_to_temp_xlsx(input_path, tmp_xlsx, settings)
                return _render_xlsx_with_reportlab(tmp_xlsx, output_path, settings)
        return _render_xlsx_with_reportlab(input_path, output_path, settings)
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert spreadsheet to PDF: {exc}")


def _render_xlsx_with_reportlab(input_path: str, output_path: str, settings: Dict[str, Any]) -> int:
    try:
        wb = openpyxl.load_workbook(input_path, data_only=True)
    except Exception as exc:
        raise PdfEngineError("INVALID_SPREADSHEET", f"Could not open Excel file: {exc}")

    selected_sheets = _filter_selected_sheets(wb, settings)
    if not selected_sheets:
        raise PdfEngineError("INVALID_SPREADSHEET", "Workbook contains no worksheets.")

    req_page_size = str(settings.get("page_size", "original")).upper()
    req_orientation = str(settings.get("orientation", "original")).lower()
    fit_mode = str(settings.get("fit_mode", "original")).lower()
    gridlines_opt = str(settings.get("gridlines", "original")).lower()
    repeat_header = bool(settings.get("repeat_header", True))
    try:
        scale_factor = max(0.25, min(2.0, int(settings.get("scale_percent", 100)) / 100.0)) if fit_mode == "custom" else 1.0
    except (TypeError, ValueError):
        scale_factor = 1.0

    # Determine base page size & orientation
    first_ws = selected_sheets[0]
    base_page = PAGE_SIZE_MAP.get(req_page_size, A4)
    if req_orientation == "landscape":
        pagesize = landscape(base_page)
    elif req_orientation == "portrait":
        pagesize = base_page
    else:
        ws_orient = getattr(first_ws.page_setup, "orientation", None)
        if ws_orient == "landscape" or (first_ws.max_column or 1) > 5:
            pagesize = landscape(base_page)
        else:
            pagesize = base_page

    margin_preset = str(settings.get("margin_preset", "normal")).lower()
    margin = (0.25 if margin_preset == "narrow" else (0.75 if margin_preset == "wide" else 0.45)) * inch
    page_numbers = bool(settings.get("page_numbers", False))
    avail_width = pagesize[0] - 2 * margin
    styles = getSampleStyleSheet()
    f_reg, f_bold, f_ital, f_bi = _get_unicode_font_names()
    sheet_title_style = ParagraphStyle(
        "SheetTitle",
        parent=styles["Heading2"],
        fontName=f_bold,
        fontSize=12,
        leading=15,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )

    story: List[Any] = []
    for s_idx, ws in enumerate(selected_sheets):
        if s_idx > 0:
            story.append(PageBreak())
        story.append(Paragraph(_escape_xml(ws.title), sheet_title_style))

        max_r = min(ws.max_row or 0, MAX_ROWS_PER_SHEET)
        max_c = min(ws.max_column or 0, MAX_COLS_PER_SHEET)
        if max_r == 0 or max_c == 0:
            story.append(Paragraph("(Empty worksheet)", styles["Normal"]))
            continue

        visible_rows = [
            r for r in range(1, max_r + 1)
            if not (ws.row_dimensions[r].hidden if r in ws.row_dimensions else False)
        ]
        visible_cols = [
            c for c in range(1, max_c + 1)
            if not (ws.column_dimensions[get_column_letter(c)].hidden if get_column_letter(c) in ws.column_dimensions else False)
        ]
        if not visible_rows or not visible_cols:
            story.append(Paragraph("(No visible cells)", styles["Normal"]))
            continue

        # Trim trailing completely empty rows
        while visible_rows:
            r = visible_rows[-1]
            if any(ws.cell(r, c).value not in (None, "") for c in visible_cols):
                break
            visible_rows.pop()
        if not visible_rows:
            story.append(Paragraph("(Empty worksheet)", styles["Normal"]))
            continue

        row_map = {r: idx for idx, r in enumerate(visible_rows)}
        col_map = {c: idx for idx, c in enumerate(visible_cols)}

        # Compute proportional column widths from openpyxl column_dimensions or text length
        raw_widths: List[float] = []
        for c in visible_cols:
            col_letter = get_column_letter(c)
            dim = ws.column_dimensions.get(col_letter)
            w = float(dim.width) if (dim and dim.width) else 0.0
            if w <= 0:
                sample_lens = [
                    len(_format_cell_display(ws.cell(r, c).value, ws.cell(r, c).number_format))
                    for r in visible_rows[:40]
                ]
                w = max([8.0] + [min(36.0, float(l) + 2.0) for l in sample_lens])
            raw_widths.append(max(4.0, w))

        total_w = sum(raw_widths) or 1.0
        col_widths = [(w / total_w) * avail_width for w in raw_widths]

        # Base font scaling for wide sheets or custom scale
        col_count = len(visible_cols)
        auto_font_scale = 1.0
        if col_count > 10:
            auto_font_scale = max(0.7, 10.0 / col_count)
        effective_scale = scale_factor * auto_font_scale

        table_data: List[List[Paragraph]] = []
        style_cmds: List[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]

        show_grid = True
        if gridlines_opt == "off":
            show_grid = False
        elif gridlines_opt == "original" and ws.views.sheetView:
            if ws.views.sheetView[0].showGridLines is False:
                show_grid = False
        if show_grid:
            style_cmds.append(("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")))

        for r_pos, r in enumerate(visible_rows):
            row_cells: List[Paragraph] = []
            for c_pos, c in enumerate(visible_cols):
                cell = ws.cell(r, c)
                display = _format_cell_display(cell.value, cell.number_format)
                xl_font = cell.font
                is_bold = bool(xl_font and xl_font.bold)
                is_italic = bool(xl_font and xl_font.italic)
                is_underline = bool(xl_font and xl_font.underline)
                font_name = f_bi if (is_bold and is_italic) else (
                    f_bold if is_bold else (f_ital if is_italic else f_reg)
                )
                base_pt = float(xl_font.size) if (xl_font and xl_font.size) else 9.0
                font_pt = max(6.0, min(16.0, base_pt * effective_scale))
                fg_color = _openpyxl_color_to_rl(xl_font.color if xl_font else None) or colors.HexColor("#0F172A")

                align_h = (cell.alignment.horizontal if cell.alignment else None) or ""
                if not align_h and isinstance(cell.value, (int, float)) and not isinstance(cell.value, bool):
                    align_h = "right"
                rl_align = 2 if align_h == "right" else (1 if align_h == "center" else 0)

                text_xml = _escape_xml(display)
                if is_underline and text_xml:
                    text_xml = f"<u>{text_xml}</u>"

                p_style = ParagraphStyle(
                    f"c_{s_idx}_{r_pos}_{c_pos}",
                    fontName=font_name,
                    fontSize=font_pt,
                    leading=font_pt * 1.25,
                    textColor=fg_color,
                    alignment=rl_align,
                )
                row_cells.append(Paragraph(text_xml, p_style))

                # Vertical alignment per cell
                align_v = (cell.alignment.vertical if cell.alignment else None) or ""
                if align_v in ("top", "center", "bottom"):
                    rl_valign = "TOP" if align_v == "top" else ("BOTTOM" if align_v == "bottom" else "MIDDLE")
                    style_cmds.append(("VALIGN", (c_pos, r_pos), (c_pos, r_pos), rl_valign))

                # Explicit cell borders from openpyxl
                if cell.border:
                    border_map = (
                        ("top", "LINEABOVE"),
                        ("bottom", "LINEBELOW"),
                        ("left", "LINEBEFORE"),
                        ("right", "LINEAFTER"),
                    )
                    for side_name, rl_cmd in border_map:
                        side = getattr(cell.border, side_name, None)
                        if side and side.style:
                            b_w = 1.5 if side.style in ("medium", "thick", "double") else 0.6
                            b_col = _openpyxl_color_to_rl(side.color) or colors.HexColor("#334155")
                            style_cmds.append((rl_cmd, (c_pos, r_pos), (c_pos, r_pos), b_w, b_col))

                # Background fill
                if cell.fill and cell.fill.fill_type == "solid":
                    bg = _openpyxl_color_to_rl(cell.fill.fgColor)
                    if bg and (bg.red < 0.99 or bg.green < 0.99 or bg.blue < 0.99):
                        style_cmds.append(("BACKGROUND", (c_pos, r_pos), (c_pos, r_pos), bg))
            table_data.append(row_cells)

        # Merged cells
        for merged in ws.merged_cells.ranges:
            if (
                merged.min_row in row_map
                and merged.max_row in row_map
                and merged.min_col in col_map
                and merged.max_col in col_map
            ):
                r1, r2 = row_map[merged.min_row], row_map[merged.max_row]
                c1, c2 = col_map[merged.min_col], col_map[merged.max_col]
                if r2 >= r1 and c2 >= c1 and (r2 > r1 or c2 > c1):
                    style_cmds.append(("SPAN", (c1, r1), (c2, r2)))

        rl_table = Table(
            table_data,
            colWidths=col_widths,
            repeatRows=1 if (repeat_header and len(table_data) > 1) else 0,
        )
        rl_table.setStyle(TableStyle(style_cmds))
        story.append(rl_table)

        # Render embedded worksheet images if present
        for img_obj in getattr(ws, "_images", []):
            try:
                img_bytes = img_obj._data()
                img_buf = io.BytesIO(img_bytes)
                reader = ImageReader(img_buf)
                iw, ih = reader.getSize()
                max_img_w = min(avail_width, 5.5 * inch)
                scale_i = min(1.0, max_img_w / max(iw, 1))
                story.append(Spacer(1, 10))
                story.append(RLImage(io.BytesIO(img_bytes), width=iw * scale_i, height=ih * scale_i))
            except Exception:
                continue

    pdf_doc = SimpleDocTemplate(
        output_path,
        pagesize=pagesize,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
    )

    def _draw_page_num(canvas_obj, doc_obj):
        if page_numbers:
            canvas_obj.saveState()
            canvas_obj.setFont(f_reg, 8)
            canvas_obj.setFillColor(colors.HexColor("#64748B"))
            canvas_obj.drawCentredString(pagesize[0] / 2.0, 0.22 * inch, f"Page {doc_obj.page}")
            canvas_obj.restoreState()

    pdf_doc.build(story, onFirstPage=_draw_page_num, onLaterPages=_draw_page_num)

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "Excel to PDF produced empty output.")
    try:
        out_reader = pypdf.PdfReader(output_path)
        if len(out_reader.pages) == 0:
            raise PdfEngineError("PROCESSING_FAILED", "Excel to PDF produced zero pages.")
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Generated PDF failed validation: {exc}")
    return os.path.getsize(output_path)


# ---------------------------------------------------------------------------
# PDF to Excel (XLSX)
# ---------------------------------------------------------------------------

_CURR_LEFT_RE = re.compile(r"^\s*([\$€£₹])\s*(-?[\d,]+(?:\.\d+)?)\s*$")
_CURR_RIGHT_RE = re.compile(r"^\s*(-?[\d,]+(?:\.\d+)?)\s*([\$€£₹])\s*$")
_CURR_ACCT_RE = re.compile(r"^\s*\(\s*([\$€£₹])\s*([\d,]+(?:\.\d+)?)\s*\)\s*$")
_PCT_RE = re.compile(r"^\s*(-?[\d,]+(?:\.\d+)?)\s*%\s*$")
_NUM_RE = re.compile(r"^\s*(-?[\d,]+(?:\.\d+)?)\s*$")
_ISO_DATE_RE = re.compile(r"^\s*(\d{4})-(\d{2})-(\d{2})\s*$")
_DMY_DATE_RE = re.compile(r"^\s*(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})\s*$")


def _parse_excel_cell(raw: str) -> Tuple[Any, Optional[str]]:
    """Parses string into native Excel type + number_format where unambiguous."""
    text = (raw or "").strip()
    if not text:
        return "", None

    m_acct = _CURR_ACCT_RE.match(text)
    if m_acct:
        sym, num_str = m_acct.group(1), m_acct.group(2)
        try:
            val = -float(num_str.replace(",", ""))
            fmt = f"{sym}#,##0.00;({sym}#,##0.00)" if "." in num_str else f"{sym}#,##0;({sym}#,##0)"
            return val, fmt
        except ValueError:
            return text, None

    m_curr = _CURR_LEFT_RE.match(text) or _CURR_RIGHT_RE.match(text)
    if m_curr:
        g1, g2 = m_curr.group(1), m_curr.group(2)
        sym, num_str = (g1, g2) if g1 in "$€£₹" else (g2, g1)
        try:
            val = float(num_str.replace(",", ""))
            fmt = f"{sym}#,##0.00" if "." in num_str else f"{sym}#,##0"
            return val, fmt
        except ValueError:
            return text, None

    m_pct = _PCT_RE.match(text)
    if m_pct:
        try:
            val = float(m_pct.group(1).replace(",", "")) / 100.0
            fmt = "0.00%" if "." in m_pct.group(1) else "0%"
            return val, fmt
        except ValueError:
            return text, None

    m_date = _ISO_DATE_RE.match(text)
    if m_date:
        try:
            d = date(int(m_date.group(1)), int(m_date.group(2)), int(m_date.group(3)))
            return d, "yyyy-mm-dd"
        except ValueError:
            return text, None

    m_dmy = _DMY_DATE_RE.match(text)
    if m_dmy:
        try:
            p1, p2, yr = int(m_dmy.group(1)), int(m_dmy.group(2)), int(m_dmy.group(3))
            if p1 > 12:
                d = date(yr, p2, p1)
                return d, "dd-mm-yyyy"
            if p2 > 12:
                d = date(yr, p1, p2)
                return d, "mm-dd-yyyy"
        except ValueError:
            return text, None

    m_num = _NUM_RE.match(text)
    if m_num:
        num_clean = m_num.group(1).replace(",", "")
        # Preserve leading zeros on IDs/ZIP codes (e.g. "00123")
        if len(num_clean) > 1 and num_clean.startswith("0") and not num_clean.startswith("0."):
            return text, None
        try:
            if "." in num_clean:
                return float(num_clean), "#,##0.00" if "," in m_num.group(1) else None
            return int(num_clean), "#,##0" if "," in m_num.group(1) else None
        except ValueError:
            return text, None

    return text, None


def _cluster_words_into_table(words: List[Dict[str, Any]]) -> List[List[str]]:
    """
    Reconstructs multi-column rows from positioned words when explicit PDF borders
    are missing (e.g., borderless invoices or financial statements).
    """
    if not words:
        return []

    sorted_words = sorted(words, key=lambda w: (round(float(w["top"]), 1), float(w["x0"])))
    rows_words: List[List[Dict[str, Any]]] = []
    current_row: List[Dict[str, Any]] = []
    current_top: Optional[float] = None

    for w in sorted_words:
        w_top = float(w["top"])
        if current_top is None or abs(w_top - current_top) <= 4.0:
            current_row.append(w)
            if current_top is None:
                current_top = w_top
        else:
            rows_words.append(sorted(current_row, key=lambda item: float(item["x0"])))
            current_row = [w]
            current_top = w_top
    if current_row:
        rows_words.append(sorted(current_row, key=lambda item: float(item["x0"])))

    # Group adjacent words within <= 10pt horizontal gap into cell phrases
    row_segments: List[List[Tuple[float, str]]] = []
    for r_words in rows_words:
        segs: List[Tuple[float, str]] = []
        seg_x0 = float(r_words[0]["x0"])
        seg_x1 = float(r_words[0]["x1"])
        seg_text = str(r_words[0]["text"])
        for w in r_words[1:]:
            gap = float(w["x0"]) - seg_x1
            if gap <= 10.0:
                seg_text += " " + str(w["text"])
                seg_x1 = float(w["x1"])
            else:
                segs.append((seg_x0, seg_text.strip()))
                seg_x0 = float(w["x0"])
                seg_x1 = float(w["x1"])
                seg_text = str(w["text"])
        segs.append((seg_x0, seg_text.strip()))
        row_segments.append(segs)

    # Cluster X-positions across all rows into column anchors (tolerance 22pt)
    all_x = sorted(x for segs in row_segments for x, _ in segs)
    col_anchors: List[float] = []
    for x in all_x:
        if not col_anchors or (x - col_anchors[-1]) > 22.0:
            col_anchors.append(x)
        else:
            col_anchors[-1] = (col_anchors[-1] + x) / 2.0

    if not col_anchors:
        return []

    table_rows: List[List[str]] = []
    for segs in row_segments:
        row_out = [""] * len(col_anchors)
        for x0, txt in segs:
            best_col = min(range(len(col_anchors)), key=lambda idx: abs(col_anchors[idx] - x0))
            row_out[best_col] = f"{row_out[best_col]} {txt}".strip() if row_out[best_col] else txt
        if any(c != "" for c in row_out):
            table_rows.append(row_out)

    return table_rows


def _ocr_page_to_table(input_path: str, page_index: int) -> Tuple[List[List[str]], Optional[str]]:
    """Renders a PDF page via pypdfium2 and runs Tesseract TSV to extract positioned rows."""
    tesseract_bin = shutil.which("tesseract")
    if not tesseract_bin and os.name == "nt":
        win_tess = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
        if os.path.exists(win_tess):
            tesseract_bin = win_tess
    if not tesseract_bin:
        return [], "Scanned PDF page detected, but Tesseract OCR is not installed on the server."

    tmp_png: Optional[str] = None
    try:
        doc = pdfium.PdfDocument(input_path)
        page = doc[page_index]
        bitmap = page.render(scale=200.0 / 72.0)
        pil_img = bitmap.to_pil()
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tf:
            tmp_png = tf.name
        pil_img.save(tmp_png, format="PNG")
        doc.close()

        proc = subprocess.run(
            [tesseract_bin, tmp_png, "stdout", "--psm", "6", "tsv"],
            capture_output=True,
            text=True,
            timeout=45,
        )
        if proc.returncode != 0 or not proc.stdout.strip():
            return [], "OCR could not recognize structured text on this scanned page."

        words: List[Dict[str, Any]] = []
        lines = proc.stdout.splitlines()
        for line in lines[1:]:
            parts = line.split("\t")
            if len(parts) < 12:
                continue
            txt = parts[11].strip()
            if not txt:
                continue
            left = float(parts[6]) * 72.0 / 200.0
            top = float(parts[7]) * 72.0 / 200.0
            width = float(parts[8]) * 72.0 / 200.0
            words.append({"x0": left, "x1": left + width, "top": top, "text": txt})

        return _cluster_words_into_table(words), None
    except Exception as exc:
        return [], f"OCR extraction failed: {exc}"
    finally:
        if tmp_png and os.path.exists(tmp_png):
            try:
                os.remove(tmp_png)
            except OSError:
                pass


def _write_table_to_sheet(ws: openpyxl.worksheet.worksheet.Worksheet, rows: List[List[str]], start_row: int = 1) -> int:
    header_fill = XLPatternFill("solid", fgColor="EFF6FF")
    zebra_fill = XLPatternFill("solid", fgColor="F8FAFC")
    header_font = XLFont(bold=True, color="0F172A", size=10)
    data_font = XLFont(color="0F172A", size=10)
    thin_side = XLSide(style="thin", color="CBD5E1")
    header_bottom = XLSide(style="medium", color="93C5FD")
    cell_border = XLBorder(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
    header_border = XLBorder(left=thin_side, right=thin_side, top=thin_side, bottom=header_bottom)

    max_cols = max((len(r) for r in rows), default=1)
    for r_offset, row in enumerate(rows):
        r_num = start_row + r_offset
        is_header = r_offset == 0
        max_lines_in_row = 1
        for c_idx in range(1, max_cols + 1):
            raw = row[c_idx - 1] if (c_idx - 1) < len(row) else ""
            if is_header:
                val, num_fmt = raw.strip(), None
            else:
                val, num_fmt = _parse_excel_cell(raw)

            cell = ws.cell(row=r_num, column=c_idx, value=val)
            if is_header:
                cell.border = header_border
                cell.font = header_font
                cell.fill = header_fill
                cell.alignment = XLAlignment(horizontal="left", vertical="center", wrap_text=True)
            else:
                cell.border = cell_border
                cell.font = data_font
                if r_offset % 2 == 0:
                    cell.fill = zebra_fill
                if num_fmt:
                    cell.number_format = num_fmt
                h_align = "right" if isinstance(val, (int, float)) and not isinstance(val, bool) else "left"
                has_newlines = isinstance(val, str) and "\n" in val
                if has_newlines:
                    max_lines_in_row = max(max_lines_in_row, val.count("\n") + 1)
                cell.alignment = XLAlignment(horizontal=h_align, vertical="center", wrap_text=has_newlines)

        ws.row_dimensions[r_num].height = max(22 if is_header else 18, max_lines_in_row * 15)

    if start_row == 1 and len(rows) > 1:
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = f"A1:{get_column_letter(max_cols)}{len(rows)}"

    # Auto-fit column widths sensibly (including formatted numeric display lengths)
    for c_idx in range(1, max_cols + 1):
        col_letter = get_column_letter(c_idx)
        existing_w = ws.column_dimensions[col_letter].width or 0
        max_len = 8
        for r in range(start_row, start_row + len(rows)):
            cell_obj = ws.cell(r, c_idx)
            disp = _format_cell_display(cell_obj.value, cell_obj.number_format) if cell_obj.value is not None else ""
            for part in disp.splitlines() or [""]:
                max_len = max(max_len, len(part))
        ws.column_dimensions[col_letter].width = max(existing_w, min(52, max(10, max_len + 4)))

    return start_row + len(rows)


def pdf_to_excel(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
    excel_settings: Optional[Dict[str, Any]] = None,
) -> int:
    """Extracts bordered, borderless, and OCR tables from PDF pages into an editable XLSX workbook."""
    settings = excel_settings or {}
    sheet_mode = str(settings.get("sheet_mode", "per_table")).lower()
    ocr_mode = str(settings.get("ocr_mode", "auto")).lower()

    try:
        reader = pypdf.PdfReader(input_path)
        if reader.is_encrypted:
            raise PasswordRequiredError("This PDF is password-protected. Please unlock it first.")
    except PasswordRequiredError:
        raise
    except Exception:
        pass

    try:
        extracted_tables: List[Tuple[int, int, List[List[str]]]] = []
        notes: List[str] = []

        with pdfplumber.open(input_path) as pdf:
            for page_idx, page in enumerate(pdf.pages, start=1):
                page_tables: List[List[List[str]]] = []

                if ocr_mode != "always":
                    raw_tables = page.extract_tables() or []
                    for tbl in raw_tables:
                        clean = [
                            [
                                ("" if cell is None else "\n".join(ln.strip() for ln in str(cell).splitlines() if ln.strip()))
                                for cell in row
                            ]
                            for row in tbl
                            if row and any(cell is not None and str(cell).strip() != "" for cell in row)
                        ]
                        if clean:
                            page_tables.append(clean)

                    if not page_tables:
                        # Try text-strategy table detection for borderless tables
                        text_tables = page.extract_tables(
                            {
                                "vertical_strategy": "text",
                                "horizontal_strategy": "text",
                                "snap_tolerance": 4,
                                "join_tolerance": 4,
                            }
                        ) or []
                        for tbl in text_tables:
                            clean = [
                                [("" if cell is None else str(cell).strip()) for cell in row]
                                for row in tbl
                                if row and any(cell is not None and str(cell).strip() != "" for cell in row)
                            ]
                            if clean and max(len(r) for r in clean) >= 2:
                                page_tables.append(clean)

                    if not page_tables:
                        words = page.extract_words() or []
                        if words:
                            clustered = _cluster_words_into_table(words)
                            if clustered:
                                page_tables.append(clustered)

                plain_text = (page.extract_text() or "").strip()
                if (ocr_mode == "always") or (ocr_mode == "auto" and not page_tables and len(plain_text) < 15):
                    ocr_rows, ocr_note = _ocr_page_to_table(input_path, page_idx - 1)
                    if ocr_rows:
                        page_tables.append(ocr_rows)
                    if ocr_note:
                        notes.append(f"Page {page_idx}: {ocr_note}")

                for t_idx, tbl_rows in enumerate(page_tables, start=1):
                    extracted_tables.append((page_idx, t_idx, tbl_rows))

        wb = openpyxl.Workbook()
        default_ws = wb.active

        if extracted_tables:
            # Stitch consecutive single-table-per-page continuations sharing identical headers
            # Track (first_page, last_page, t_idx, rows) so 3+ page tables stitch into one sheet.
            stitched_records: List[List[Any]] = []
            for page_idx, t_idx, rows in extracted_tables:
                if (
                    sheet_mode in ("per_table", "single")
                    and stitched_records
                    and t_idx == 1
                    and len(rows) >= 2
                    and stitched_records[-1][1] == page_idx - 1
                    and len(stitched_records[-1][3]) >= 2
                    and len(stitched_records[-1][3][0]) == len(rows[0])
                    and [c.strip().lower() for c in stitched_records[-1][3][0]] == [c.strip().lower() for c in rows[0]]
                ):
                    stitched_records[-1][3].extend(rows[1:])
                    stitched_records[-1][1] = page_idx
                else:
                    stitched_records.append([page_idx, page_idx, t_idx, list(rows)])
            stitched_tables = [(rec[0], rec[2], rec[3]) for rec in stitched_records]

            if sheet_mode == "single":
                ws = wb.create_sheet(title="Extracted_Data")
                cursor = 1
                for page_idx, t_idx, rows in stitched_tables:
                    if cursor > 1:
                        cursor += 1
                    cursor = _write_table_to_sheet(ws, rows, start_row=cursor)
            elif sheet_mode == "per_page":
                by_page: Dict[int, List[List[List[str]]]] = {}
                for page_idx, _, rows in stitched_tables:
                    by_page.setdefault(page_idx, []).append(rows)
                for page_idx, tbl_list in by_page.items():
                    ws = wb.create_sheet(title=f"Page_{page_idx}"[:31])
                    cursor = 1
                    for rows in tbl_list:
                        if cursor > 1:
                            cursor += 1
                        cursor = _write_table_to_sheet(ws, rows, start_row=cursor)
            else:
                for page_idx, t_idx, rows in stitched_tables:
                    title = f"Page{page_idx}_Table{t_idx}"[:31]
                    ws = wb.create_sheet(title=title)
                    _write_table_to_sheet(ws, rows, start_row=1)

            if default_ws is not None:
                wb.remove(default_ws)
        else:
            if default_ws is not None:
                default_ws.title = "Extraction_Notes"
                default_ws.append(["Status", "Details"])
                default_ws.append(["No Tables Found", "No structured tabular data could be reliably extracted."])
                for note in notes:
                    default_ws.append(["Note", note])

        if notes and extracted_tables:
            notes_ws = wb.create_sheet(title="Extraction_Notes")
            notes_ws.append(["Page / Info", "Details"])
            for note in notes:
                notes_ws.append(["Note", note])

        wb.save(output_path)
        # Post-conversion XLSX validation
        val_wb = openpyxl.load_workbook(output_path)
        if not val_wb.sheetnames:
            raise PdfEngineError("PROCESSING_FAILED", "Generated XLSX contains no worksheets.")
        val_wb.close()
    except PdfEngineError:
        raise
    except Exception as exc:
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PDF to Excel: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PDF to Excel produced empty output.")

    return os.path.getsize(output_path)

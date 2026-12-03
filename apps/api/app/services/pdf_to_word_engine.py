"""
Advanced Layout-Aware PDF-to-DOCX Reconstruction Engine
=======================================================
Uses permissive-licensed libraries (pdfplumber [MIT], pypdfium2 [Apache-2.0/BSD-3],
python-docx [MIT], Pillow [MIT-CMU]) to reconstruct PDF layout, typography,
vector boxes/dividers, embedded images, rich tables, side-by-side blocks,
headers/footers, and scanned pages into standards-compliant OOXML DOCX.
"""

import io
import logging
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

import pdfplumber
import pypdfium2 as pdfium
from docx import Document as DocxDocument
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from docx.shared import Inches, Pt, RGBColor

from app.services.pdf_engines import PdfEngineError

logger = logging.getLogger(__name__)


@dataclass
class SpanStyle:
    font_name: str = "Calibri"
    font_size: float = 10.5
    bold: bool = False
    italic: bool = False
    color: Optional[Tuple[int, int, int]] = None


@dataclass
class TextRunData:
    text: str
    style: SpanStyle


@dataclass
class LineData:
    x0: float
    top: float
    x1: float
    bottom: float
    runs: List[TextRunData] = field(default_factory=list)

    @property
    def text(self) -> str:
        return "".join(r.text for r in self.runs)

    @property
    def avg_size(self) -> float:
        sizes = [r.style.font_size for r in self.runs if r.text.strip()]
        return sum(sizes) / len(sizes) if sizes else 10.5


@dataclass
class PageBlock:
    kind: str  # "paragraph" | "table" | "image" | "columns" | "divider" | "box" | "row_pair"
    top: float
    bottom: float
    x0: float
    x1: float
    payload: Any


def _clean_font_name(raw_name: Optional[str]) -> Tuple[str, bool, bool]:
    """Strips PDF subset prefix (e.g. ABCDEF+) and extracts bold/italic flags."""
    if not raw_name:
        return "Calibri", False, False
    name = raw_name.split("+", 1)[-1]
    lower = name.lower()
    bold = "bold" in lower or "black" in lower or "heavy" in lower or "semibold" in lower
    italic = "italic" in lower or "oblique" in lower

    base = re.sub(
        r"[-_,]?(Bold|Italic|Oblique|Regular|Medium|Light|Semibold|SemiBold|Black|MT|PS)+",
        "",
        name,
        flags=re.IGNORECASE,
    ).strip("-_, ")

    font_map = {
        "helvetica": "Arial",
        "times": "Times New Roman",
        "timesnewroman": "Times New Roman",
        "courier": "Courier New",
        "couriernew": "Courier New",
        "arial": "Arial",
        "calibri": "Calibri",
        "georgia": "Georgia",
        "verdana": "Verdana",
    }
    mapped = font_map.get(base.lower().replace(" ", ""), base or "Calibri")
    return mapped, bold, italic


def _parse_color(raw_color: Any) -> Optional[Tuple[int, int, int]]:
    """Converts pdfplumber stroking/non-stroking color into (R, G, B) 0-255."""
    if raw_color is None:
        return None
    if isinstance(raw_color, (int, float)):
        v = max(0, min(255, int(round(float(raw_color) * 255))))
        return (v, v, v)
    if isinstance(raw_color, (list, tuple)):
        if len(raw_color) == 1:
            v = max(0, min(255, int(round(float(raw_color[0]) * 255))))
            return (v, v, v)
        if len(raw_color) == 3:
            return tuple(max(0, min(255, int(round(float(c) * 255)))) for c in raw_color)  # type: ignore[return-value]
        if len(raw_color) == 4:
            c, m, y, k = [float(v) for v in raw_color]
            r = int(round(255 * (1 - c) * (1 - k)))
            g = int(round(255 * (1 - m) * (1 - k)))
            b = int(round(255 * (1 - y) * (1 - k)))
            return (max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)))
    return None


def _rgb_to_hex(rgb: Tuple[int, int, int]) -> str:
    return f"{rgb[0]:02X}{rgb[1]:02X}{rgb[2]:02X}"


def _inside_bbox(
    x0: float, top: float, x1: float, bottom: float, bbox: Tuple[float, float, float, float], tol: float = 2.0
) -> bool:
    cx = (x0 + x1) / 2.0
    cy = (top + bottom) / 2.0
    bx0, btop, bx1, bbottom = bbox
    return (bx0 - tol) <= cx <= (bx1 + tol) and (btop - tol) <= cy <= (bbottom + tol)


def _inside_any_bbox(
    x0: float, top: float, x1: float, bottom: float, bboxes: List[Tuple[float, float, float, float]]
) -> bool:
    return any(_inside_bbox(x0, top, x1, bottom, b) for b in bboxes)


def _chars_to_lines(chars: List[Dict[str, Any]]) -> List[LineData]:
    """Groups pdfplumber character dicts into ordered visual lines with styled runs, splitting wide gaps."""
    if not chars:
        return []

    sorted_chars = sorted(chars, key=lambda c: (round(c["top"] / 3.0) * 3.0, c["x0"]))
    line_groups: List[List[Dict[str, Any]]] = []

    for ch in sorted_chars:
        if not line_groups:
            line_groups.append([ch])
            continue
        last_line = line_groups[-1]
        ref_top = last_line[0]["top"]
        if abs(ch["top"] - ref_top) <= max(3.5, float(last_line[0].get("size", 10)) * 0.4):
            last_line.append(ch)
        else:
            line_groups.append([ch])

    lines: List[LineData] = []
    for grp in line_groups:
        grp.sort(key=lambda c: c["x0"])

        # Split horizontally separated segments (e.g. multi-column lines or form columns on same baseline)
        segments: List[List[Dict[str, Any]]] = []
        for ch in grp:
            if not segments:
                segments.append([ch])
                continue
            prev_ch = segments[-1][-1]
            prev_x1_seg = float(prev_ch.get("x1", prev_ch["x0"] + float(prev_ch.get("size", 10)) * 0.5))
            gap = float(ch["x0"]) - prev_x1_seg
            seg_size = float(prev_ch.get("size", 10.5))
            if gap > max(16.0, seg_size * 1.6):
                segments.append([ch])
            else:
                segments[-1].append(ch)

        for seg in segments:
            runs: List[TextRunData] = []
            prev_x1: Optional[float] = None

            for ch in seg:
                txt = ch.get("text", "")
                if not txt:
                    continue
                font_name, bold, italic = _clean_font_name(ch.get("fontname"))
                size = max(6.0, min(72.0, float(ch.get("size", 10.5))))
                color = _parse_color(ch.get("non_stroking_color"))
                style = SpanStyle(font_name=font_name, font_size=size, bold=bold, italic=italic, color=color)

                if prev_x1 is not None and (ch["x0"] - prev_x1) > max(1.5, size * 0.18):
                    if runs and not runs[-1].text.endswith(" ") and txt != " ":
                        runs[-1].text += " "

                if (
                    runs
                    and runs[-1].style.font_name == style.font_name
                    and abs(runs[-1].style.font_size - style.font_size) < 0.5
                    and runs[-1].style.bold == style.bold
                    and runs[-1].style.italic == style.italic
                    and runs[-1].style.color == style.color
                ):
                    runs[-1].text += txt
                else:
                    runs.append(TextRunData(text=txt, style=style))

                prev_x1 = float(ch.get("x1", ch["x0"] + size * 0.5))

            if not runs:
                continue
            x0 = min(float(c["x0"]) for c in seg)
            top = min(float(c["top"]) for c in seg)
            x1 = max(float(c.get("x1", c["x0"])) for c in seg)
            bottom = max(float(c.get("bottom", c["top"] + 10)) for c in seg)
            lines.append(LineData(x0=x0, top=top, x1=x1, bottom=bottom, runs=runs))

    lines.sort(key=lambda l: (l.top, l.x0))
    return lines


def _set_cell_borders(cell: Any, color_hex: str = "CBD5E1", sz: str = "4") -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/>'
        f'</w:tcBorders>'
    )
    tc_pr.append(borders)


def _set_cell_no_borders(cell: Any) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="none"/><w:left w:val="none"/>'
        f'<w:bottom w:val="none"/><w:right w:val="none"/>'
        f'</w:tcBorders>'
    )
    tc_pr.append(borders)


def _set_cell_shading(cell: Any, fill_hex: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tc_pr.append(shd)


def _set_cell_margins(cell: Any, top: int = 60, bottom: int = 60, left: int = 100, right: int = 100) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    mar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tc_pr.append(mar)


def _set_table_no_borders(table: Any) -> None:
    tbl_pr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="none"/><w:left w:val="none"/>'
        f'<w:bottom w:val="none"/><w:right w:val="none"/>'
        f'<w:insideH w:val="none"/><w:insideV w:val="none"/>'
        f'</w:tblBorders>'
    )
    tbl_pr.append(borders)


def _add_micro_spacer(container: Any, gap_pt: float) -> None:
    """Adds an exact-height spacer paragraph (only for gaps >= 2.5pt)."""
    if gap_pt < 2.5:
        return
    sp = container.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(0)
    sp.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    sp.paragraph_format.line_spacing = Pt(min(gap_pt, 120.0))
    r = sp.add_run()
    r.font.size = Pt(1)


def _set_table_fixed_layout(table: Any, col_widths_pt: List[float]) -> None:
    """Forces fixed column widths in Microsoft Word and LibreOffice via OOXML tblLayout & tblGrid."""
    table.autofit = False
    tbl_pr = table._tbl.tblPr
    total_twips = sum(max(360, int(round(cw * 20))) for cw in col_widths_pt)
    tbl_w = tbl_pr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblW")
    if tbl_w is not None:
        tbl_pr.remove(tbl_w)
    tbl_pr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_twips}" w:type="dxa"/>'))

    tbl_layout = tbl_pr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tblLayout")
    if tbl_layout is not None:
        tbl_pr.remove(tbl_layout)
    tbl_pr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))

    tbl_grid = table._tbl.tblGrid
    if tbl_grid is not None:
        for child in list(tbl_grid):
            tbl_grid.remove(child)
        for cw in col_widths_pt:
            w_twips = max(360, int(round(cw * 20)))
            tbl_grid.append(parse_xml(f'<w:gridCol {nsdecls("w")} w:w="{w_twips}"/>'))

    for c_idx, cw in enumerate(col_widths_pt):
        if c_idx < len(table.columns):
            table.columns[c_idx].width = Inches(max(18.0, cw) / 72.0)


def _apply_run_style(run: Any, style: SpanStyle) -> None:
    run.font.name = style.font_name
    run.font.size = Pt(style.font_size)
    run.bold = style.bold
    run.italic = style.italic
    if style.color and style.color != (0, 0, 0):
        run.font.color.rgb = RGBColor(*style.color)


def _determine_alignment(
    x0: float, x1: float, page_width: float, left_margin: float, right_margin: float
) -> WD_ALIGN_PARAGRAPH:
    content_center = (left_margin + (page_width - right_margin)) / 2.0
    line_center = (x0 + x1) / 2.0
    line_width = x1 - x0
    usable_width = max(page_width - left_margin - right_margin, 100.0)

    if line_width < usable_width * 0.78:
        if abs(line_center - page_width / 2.0) <= 12.0 and (x0 - left_margin) > 25.0:
            return WD_ALIGN_PARAGRAPH.CENTER
        if abs((page_width - right_margin) - x1) <= 12.0 and (x0 - left_margin) > usable_width * 0.45:
            return WD_ALIGN_PARAGRAPH.RIGHT
    return WD_ALIGN_PARAGRAPH.LEFT


def _write_paragraph_to_container(
    container: Any,
    para_lines: List[LineData],
    page_width: float,
    left_margin: float,
    right_margin: float,
    body_font_size: float,
    space_after_pt: float = 4.0,
    reuse_empty_first: bool = False,
) -> None:
    if (
        reuse_empty_first
        and len(container.paragraphs) == 1
        and not container.paragraphs[0].text
    ):
        p = container.paragraphs[0]
    else:
        p = container.add_paragraph()

    first = para_lines[0]
    p.alignment = _determine_alignment(
        min(l.x0 for l in para_lines),
        max(l.x1 for l in para_lines),
        page_width,
        left_margin,
        right_margin,
    )

    indent_pt = max(0.0, first.x0 - left_margin)
    if p.alignment == WD_ALIGN_PARAGRAPH.LEFT and indent_pt > 8.0:
        p.paragraph_format.left_indent = Pt(min(indent_pt, 180.0))

    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(max(0.0, min(180.0, space_after_pt)))

    if len(para_lines) > 1:
        # Preserve exact vertical pitch between lines so multi-line blocks do not expand and overflow pages
        avg_pitch = sum(
            max(para_lines[k].avg_size, para_lines[k + 1].top - para_lines[k].top)
            for k in range(len(para_lines) - 1)
        ) / (len(para_lines) - 1)
        if avg_pitch <= first.avg_size * 1.65:
            p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
            p.paragraph_format.line_spacing = Pt(max(first.avg_size * 1.05, round(avg_pitch, 1)))
        else:
            avg_gap = sum(
                max(0.0, para_lines[k + 1].top - para_lines[k].bottom)
                for k in range(len(para_lines) - 1)
            ) / (len(para_lines) - 1)
            ratio = 1.0 + (avg_gap / max(first.avg_size, 8.0))
            p.paragraph_format.line_spacing = max(1.0, min(1.5, round(ratio, 2)))

    avg_sz = first.avg_size
    if avg_sz >= body_font_size * 1.45 and len(para_lines) <= 2:
        p.paragraph_format.space_before = Pt(6)
    elif avg_sz >= body_font_size * 1.2 and len(para_lines) <= 2:
        p.paragraph_format.space_before = Pt(4)

    for line_idx, line in enumerate(para_lines):
        if line_idx > 0:
            p.add_run(" ")
        for r_data in line.runs:
            txt = r_data.text
            if not txt:
                continue
            r = p.add_run(txt)
            _apply_run_style(r, r_data.style)


def _group_lines_into_blocks(lines: List[LineData], page_width: float) -> List[PageBlock]:
    """Separates multi-column Y-bands from single-column paragraph groups."""
    if not lines:
        return []

    blocks: List[PageBlock] = []
    used = set()

    i = 0
    while i < len(lines):
        if i in used:
            i += 1
            continue

        base = lines[i]
        band_indices = [i]
        for j in range(i + 1, len(lines)):
            if j in used:
                continue
            cand = lines[j]
            if abs(cand.top - base.top) <= max(6.0, base.avg_size * 0.6):
                if cand.x0 - base.x1 > 22.0 or base.x0 - cand.x1 > 22.0:
                    band_indices.append(j)

        if len(band_indices) >= 2:
            col_lines_sorted = sorted((lines[idx] for idx in band_indices), key=lambda l: l.x0)
            mid_x = (col_lines_sorted[0].x1 + col_lines_sorted[-1].x0) / 2.0
            left_col: List[LineData] = []
            right_col: List[LineData] = []

            band_top = min(l.top for l in col_lines_sorted)
            band_bottom = max(l.bottom for l in col_lines_sorted)

            for k in range(i, len(lines)):
                if k in used:
                    continue
                ln = lines[k]
                if ln.top > band_bottom + max(18.0, ln.avg_size * 2.0):
                    break
                spans_both = ln.x0 < (mid_x - 15.0) and ln.x1 > (mid_x + 15.0)
                if spans_both:
                    break
                used.add(k)
                band_bottom = max(band_bottom, ln.bottom)
                if (ln.x0 + ln.x1) / 2.0 < mid_x:
                    left_col.append(ln)
                else:
                    right_col.append(ln)

            blocks.append(
                PageBlock(
                    kind="columns",
                    top=band_top,
                    bottom=band_bottom,
                    x0=min(l.x0 for l in left_col + right_col),
                    x1=max(l.x1 for l in left_col + right_col),
                    payload=(left_col, right_col, mid_x),
                )
            )
            continue

        para_lines = [base]
        used.add(i)
        j = i + 1
        while j < len(lines):
            if j in used:
                j += 1
                continue
            prev = para_lines[-1]
            nxt = lines[j]
            v_gap = nxt.top - prev.bottom
            has_sibling = any(
                k not in used
                and k != j
                and abs(lines[k].top - nxt.top) <= 6.0
                and (lines[k].x0 - nxt.x1 > 22.0 or nxt.x0 - lines[k].x1 > 22.0)
                for k in range(j + 1, min(j + 6, len(lines)))
            )
            if has_sibling:
                break

            is_list_start = bool(re.match(r"^(\u2022|\-|\*|\d+[\.\)])\s+", nxt.text.strip()))
            font_changed = abs(nxt.avg_size - prev.avg_size) > 1.8
            indent_changed = abs(nxt.x0 - prev.x0) > 18.0
            if v_gap > max(6.0, prev.avg_size * 0.65) or is_list_start or font_changed or indent_changed:
                break

            para_lines.append(nxt)
            used.add(j)
            j += 1

        blocks.append(
            PageBlock(
                kind="paragraph",
                top=para_lines[0].top,
                bottom=para_lines[-1].bottom,
                x0=min(l.x0 for l in para_lines),
                x1=max(l.x1 for l in para_lines),
                payload=para_lines,
            )
        )
        i += 1

    return blocks


def _cluster_lines_into_y_rows(lines: List[LineData]) -> List[List[LineData]]:
    """Groups LineData objects into visual Y-rows."""
    if not lines:
        return []
    sorted_lines = sorted(lines, key=lambda l: (l.top, l.x0))
    rows: List[List[LineData]] = []
    for ln in sorted_lines:
        if not rows:
            rows.append([ln])
            continue
        ref = rows[-1][0]
        if abs(ln.top - ref.top) <= max(4.5, ref.avg_size * 0.45):
            rows[-1].append(ln)
        else:
            rows.append([ln])
    for r in rows:
        r.sort(key=lambda l: l.x0)
    return rows


def _cluster_columns_for_rows(y_rows: List[List[LineData]]) -> List[Tuple[float, float]]:
    """Clusters segment X-intervals across rows into K non-overlapping column bounds."""
    cols: List[Tuple[float, float]] = []
    # Seed columns from the row with the most segments first for stability
    ordered_rows = sorted(y_rows, key=lambda r: -len(r))
    for row in ordered_rows:
        for seg in row:
            # Find best matching existing column that doesn't already have another seg from this row
            best_idx: Optional[int] = None
            best_score = -1e9
            for c_idx, (cx0, cx1) in enumerate(cols):
                overlap = min(seg.x1, cx1) - max(seg.x0, cx0)
                x0_close = abs(seg.x0 - cx0) <= 14.0
                if overlap > 0 or x0_close:
                    score = overlap if overlap > 0 else (14.0 - abs(seg.x0 - cx0))
                    if score > best_score:
                        best_score = score
                        best_idx = c_idx
            if best_idx is not None:
                cx0, cx1 = cols[best_idx]
                cols[best_idx] = (min(cx0, seg.x0), max(cx1, seg.x1))
            else:
                cols.append((seg.x0, seg.x1))
    cols.sort(key=lambda c: c[0])
    # Merge any overlapping columns that don't co-occur on the same row
    merged: List[Tuple[float, float]] = []
    for cx0, cx1 in cols:
        if not merged:
            merged.append((cx0, cx1))
            continue
        px0, px1 = merged[-1]
        if cx0 < px1 - 4.0:
            # Check if any single row has two segments falling into both
            co_occurs = any(
                sum(1 for s in r if (s.x0 < px1 and s.x1 > px0) or (s.x0 < cx1 and s.x1 > cx0)) >= 2
                and any(s.x0 < px1 and s.x1 > px0 for s in r)
                and any(s.x0 < cx1 and s.x1 > cx0 for s in r)
                for r in y_rows
            )
            if not co_occurs:
                merged[-1] = (min(px0, cx0), max(px1, cx1))
                continue
        merged.append((cx0, cx1))
    return merged


def _group_lines_into_word_blocks(lines: List[LineData], page_width: float) -> List[PageBlock]:
    """
    Groups lines into single-column 'paragraph' blocks and N-column 'grid' blocks
    (supporting 2, 3, 4+ columns with row-by-row alignment).
    """
    if not lines:
        return []

    y_rows = _cluster_lines_into_y_rows(lines)
    blocks: List[PageBlock] = []
    i = 0
    n = len(y_rows)

    while i < n:
        row = y_rows[i]
        if len(row) >= 2:
            # Collect contiguous multi-column band
            band_rows = [row]
            j = i + 1
            while j < n:
                nxt_row = y_rows[j]
                prev_bottom = max(l.bottom for l in band_rows[-1])
                nxt_top = min(l.top for l in nxt_row)
                v_gap = nxt_top - prev_bottom
                if v_gap > max(22.0, band_rows[-1][0].avg_size * 2.5):
                    break
                # Stop if next row is a single wide line spanning across columns
                if len(nxt_row) == 1 and (nxt_row[0].x1 - nxt_row[0].x0) > page_width * 0.55:
                    break
                band_rows.append(nxt_row)
                j += 1

            col_bounds = _cluster_columns_for_rows(band_rows)
            num_cols = len(col_bounds)
            if num_cols >= 2:
                grid_rows: List[List[List[LineData]]] = []
                for br in band_rows:
                    cells: List[List[LineData]] = [[] for _ in range(num_cols)]
                    for seg in br:
                        best_c = min(
                            range(num_cols),
                            key=lambda c: (
                                -max(0.0, min(seg.x1, col_bounds[c][1]) - max(seg.x0, col_bounds[c][0])),
                                abs(seg.x0 - col_bounds[c][0]),
                            ),
                        )
                        cells[best_c].append(seg)
                    grid_rows.append(cells)

                all_band_lines = [l for br in band_rows for l in br]
                blocks.append(
                    PageBlock(
                        kind="grid",
                        top=min(l.top for l in all_band_lines),
                        bottom=max(l.bottom for l in all_band_lines),
                        x0=min(l.x0 for l in all_band_lines),
                        x1=max(l.x1 for l in all_band_lines),
                        payload=(grid_rows, col_bounds),
                    )
                )
                i = j
                continue

        # Single-column paragraph grouping
        para_lines = [row[0]]
        j = i + 1
        while j < n:
            nxt_row = y_rows[j]
            if len(nxt_row) >= 2:
                break
            nxt = nxt_row[0]
            prev = para_lines[-1]
            v_gap = nxt.top - prev.bottom
            is_list_start = bool(re.match(r"^(\u2022|\-|\*|\d+[\.\)])\s+", nxt.text.strip()))
            font_changed = abs(nxt.avg_size - prev.avg_size) > 1.8
            indent_changed = abs(nxt.x0 - prev.x0) > 18.0
            if v_gap > max(6.0, prev.avg_size * 0.65) or is_list_start or font_changed or indent_changed:
                break
            para_lines.append(nxt)
            j += 1

        blocks.append(
            PageBlock(
                kind="paragraph",
                top=para_lines[0].top,
                bottom=para_lines[-1].bottom,
                x0=min(l.x0 for l in para_lines),
                x1=max(l.x1 for l in para_lines),
                payload=para_lines,
            )
        )
        i = j

    return blocks


def _merge_side_by_side_blocks(blocks: List[PageBlock]) -> List[PageBlock]:
    """
    Merges horizontally adjacent blocks (images, paragraphs, boxes) sharing a vertical band
    into a single 'row_group' block so logos & headers/captions sit side-by-side.
    """
    blocks.sort(key=lambda b: (b.top, b.x0))
    merged: List[PageBlock] = []
    used = set()
    eligible_kinds = ("image", "paragraph", "box")

    for i, b1 in enumerate(blocks):
        if i in used:
            continue
        if b1.kind in eligible_kinds:
            group = [b1]
            group_indices = [i]
            g_top, g_bottom = b1.top, b1.bottom
            for j in range(i + 1, len(blocks)):
                if j in used:
                    continue
                b2 = blocks[j]
                if b2.top > g_bottom + 4.0:
                    break
                if b2.kind not in eligible_kinds:
                    continue
                v_overlap = min(g_bottom, b2.bottom) - max(g_top, b2.top)
                # Ensure b2 does not horizontally overlap any block already in group
                h_disjoint = all(b2.x0 >= gb.x1 + 4.0 or gb.x0 >= b2.x1 + 4.0 for gb in group)
                if v_overlap > 6.0 and h_disjoint:
                    group.append(b2)
                    group_indices.append(j)
                    g_top = min(g_top, b2.top)
                    g_bottom = max(g_bottom, b2.bottom)

            if len(group) >= 2:
                for idx in group_indices:
                    used.add(idx)
                group.sort(key=lambda b: b.x0)
                merged.append(
                    PageBlock(
                        kind="row_group",
                        top=g_top,
                        bottom=g_bottom,
                        x0=min(b.x0 for b in group),
                        x1=max(b.x1 for b in group),
                        payload=group,
                    )
                )
                continue

        used.add(i)
        merged.append(b1)

    return merged


def _try_ocr_image_bytes(img_bytes: bytes) -> Optional[str]:
    """Runs tesseract CLI if installed on host to extract text from scanned page images."""
    tesseract_bin = shutil.which("tesseract")
    if not tesseract_bin:
        return None
    fd, tmp_png = tempfile.mkstemp(suffix=".png")
    os.close(fd)
    try:
        with open(tmp_png, "wb") as f:
            f.write(img_bytes)
        proc = subprocess.run(
            [tesseract_bin, tmp_png, "stdout", "--psm", "3"],
            capture_output=True,
            timeout=30,
        )
        if proc.returncode == 0:
            return proc.stdout.decode("utf-8", errors="ignore").strip()
    except Exception:
        return None
    finally:
        if os.path.exists(tmp_png):
            try:
                os.remove(tmp_png)
            except OSError:
                pass
    return None


def _render_grid_to_container(
    container: Any,
    grid_rows: List[List[List[LineData]]],
    col_bounds: List[Tuple[float, float]],
    usable_width_pt: float,
    body_font_size: float,
) -> Any:
    """Renders an N-column aligned grid into a borderless Word table with exact column widths."""
    num_rows = len(grid_rows)
    num_cols = len(col_bounds)
    grid_tbl = container.add_table(rows=num_rows, cols=num_cols)
    grid_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_no_borders(grid_tbl)

    # Compute exact column widths from X-coordinates, ensuring total fits usable_width_pt
    raw_widths: List[float] = []
    for c_i in range(num_cols):
        cx0 = col_bounds[c_i][0]
        if c_i + 1 < num_cols:
            w = max(24.0, col_bounds[c_i + 1][0] - cx0)
        else:
            w = max(24.0, col_bounds[c_i][1] - cx0)
        raw_widths.append(w)

    total_raw = sum(raw_widths)
    if total_raw > 0:
        scale = min(1.0, usable_width_pt / total_raw) if total_raw > usable_width_pt else (usable_width_pt / total_raw)
        # Keep proportional widths within usable_width_pt
        col_widths_pt = [max(20.0, w * (usable_width_pt / total_raw)) for w in raw_widths]
    else:
        col_widths_pt = [usable_width_pt / max(num_cols, 1)] * num_cols

    _set_table_fixed_layout(grid_tbl, col_widths_pt)
    for r_i, row_cells in enumerate(grid_rows):
        for c_i in range(num_cols):
            cell = grid_tbl.cell(r_i, c_i)
            cell.width = Inches(col_widths_pt[c_i] / 72.0)
            _set_cell_margins(cell, top=20, bottom=20, left=30, right=30)
            cell.text = ""
            seg_lines = row_cells[c_i] if c_i < len(row_cells) else []
            if seg_lines:
                _write_paragraph_to_container(
                    cell,
                    seg_lines,
                    col_bounds[c_i][1],
                    col_bounds[c_i][0],
                    0.0,
                    body_font_size,
                    space_after_pt=0.5,
                    reuse_empty_first=True,
                )
    return grid_tbl


def _render_block_into_cell(
    cell: Any,
    blk: PageBlock,
    cell_width_pt: float,
    body_font_size: float,
) -> None:
    cell.text = ""
    if blk.kind == "paragraph":
        _write_paragraph_to_container(
            cell,
            blk.payload,
            cell_width_pt,
            0.0,
            0.0,
            body_font_size,
            space_after_pt=1.0,
            reuse_empty_first=True,
        )
    elif blk.kind == "image":
        img_buf, w_pt, h_pt = blk.payload
        img_buf.seek(0)
        display_w = min(w_pt, cell_width_pt)
        scale_ratio = display_w / w_pt if w_pt > 0 else 1.0
        display_h = h_pt * scale_ratio
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.add_run().add_picture(
            img_buf,
            width=Inches(display_w / 72.0),
            height=Inches(display_h / 72.0),
        )
    elif blk.kind == "box":
        box_lines, fill_hex, stroke_hex = blk.payload
        if fill_hex:
            _set_cell_shading(cell, fill_hex)
        if stroke_hex:
            _set_cell_borders(cell, color_hex=stroke_hex, sz="6")
        for sub_idx, sub_blk in enumerate(_group_lines_into_word_blocks(box_lines, cell_width_pt)):
            if sub_blk.kind == "paragraph":
                _write_paragraph_to_container(
                    cell,
                    sub_blk.payload,
                    blk.x1,
                    blk.x0,
                    0.0,
                    body_font_size,
                    space_after_pt=1.0,
                    reuse_empty_first=(sub_idx == 0),
                )
            elif sub_blk.kind == "grid":
                grid_rows, col_bounds = sub_blk.payload
                _render_grid_to_container(cell, grid_rows, col_bounds, cell_width_pt, body_font_size)


def convert_pdf_to_docx_layout(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 120,
    use_ocr: bool = False,
    progress_callback: Optional[Callable[[int], None]] = None,
    cancel_event: Optional[threading.Event] = None,
) -> int:
    """
    High-fidelity layout-aware PDF-to-DOCX reconstruction.
    Preserves page geometry, margins, headers/footers, typography, colors,
    vector boxes/dividers, embedded images, rich formatted tables, side-by-side
    elements, multi-column blocks, and scanned pages.
    """
    deadline = time.monotonic() + timeout_seconds if timeout_seconds and timeout_seconds > 0 else None

    def _report_progress(pct: int) -> None:
        if progress_callback is not None:
            try:
                progress_callback(max(0, min(95, int(pct))))
            except Exception:
                pass

    def _check_timeout() -> None:
        if cancel_event is not None and cancel_event.is_set():
            raise PdfEngineError("PROCESSING_TIMEOUT", f"PDF to Word conversion timed out after {timeout_seconds}s.")
        if deadline is not None and time.monotonic() > deadline:
            raise PdfEngineError("PROCESSING_TIMEOUT", f"PDF to Word conversion timed out after {timeout_seconds}s.")

    try:
        _report_progress(25)
        doc = DocxDocument()
        # Reset Normal style defaults so Word does not inject 8pt space_after / 1.08 line_spacing
        normal_style = doc.styles["Normal"]
        normal_style.paragraph_format.space_before = Pt(0)
        normal_style.paragraph_format.space_after = Pt(0)
        normal_style.paragraph_format.line_spacing = 1.0
        normal_style.font.name = "Arial"
        normal_style.font.size = Pt(10.5)

        pdf_ium = pdfium.PdfDocument(input_path)

        try:
            with pdfplumber.open(input_path) as pdf:
                total_pages = len(pdf.pages)
                if total_pages == 0:
                    doc.add_paragraph("(Empty PDF)")
                    doc.save(output_path)
                    return os.path.getsize(output_path)

                _report_progress(35)

                for page_idx, page in enumerate(pdf.pages):
                    _check_timeout()
                    # Map page progress smoothly from 35% to 85%
                    page_pct = 35 + int((page_idx / max(total_pages, 1)) * 50)
                    _report_progress(page_pct)

                    page_w = float(page.width or 595.28)
                    page_h = float(page.height or 841.89)

                    section = doc.sections[0] if page_idx == 0 else doc.add_section()
                    section.page_width = Inches(page_w / 72.0)
                    section.page_height = Inches(page_h / 72.0)

                    chars = page.chars or []
                    images = page.images or []
                    rects = page.rects or []
                    lines_vec = page.lines or []

                    if chars:
                        min_x = min(float(c["x0"]) for c in chars)
                        max_x = max(float(c.get("x1", c["x0"])) for c in chars)
                        min_top = min(float(c["top"]) for c in chars)
                        left_margin_pt = max(18.0, min(90.0, min_x - 2.0))
                        right_margin_pt = max(18.0, min(90.0, page_w - max_x - 2.0))
                        top_margin_pt = max(10.0, min(68.0, min_top - 2.0))
                        bottom_margin_pt = 12.0
                    else:
                        left_margin_pt = 28.0
                        right_margin_pt = 28.0
                        top_margin_pt = 24.0
                        bottom_margin_pt = 24.0

                    section.left_margin = Inches(left_margin_pt / 72.0)
                    section.right_margin = Inches(right_margin_pt / 72.0)
                    section.top_margin = Inches(top_margin_pt / 72.0)
                    section.bottom_margin = Inches(bottom_margin_pt / 72.0)
                    section.header_distance = Inches(10.0 / 72.0)
                    section.footer_distance = Inches(10.0 / 72.0)
                    usable_width_pt = max(page_w - left_margin_pt - right_margin_pt, 144.0)
                    usable_height_pt = max(page_h - top_margin_pt - bottom_margin_pt - 8.0, 144.0)

                    render_scale = 2.0
                    _pil_page_img_cache: Optional[Any] = None

                    def _get_pil_page_img() -> Any:
                        nonlocal _pil_page_img_cache
                        if _pil_page_img_cache is None:
                            ium_page = pdf_ium[page_idx]
                            bitmap = ium_page.render(scale=render_scale)
                            _pil_page_img_cache = bitmap.to_pil()
                        return _pil_page_img_cache

                    # Scanned / image-only page detection (or forced OCR mode on image pages)
                    if (len(chars) < 10 and len(images) >= 1) or (use_ocr and len(chars) < 25):
                        pil_page_img = _get_pil_page_img()
                        buf = io.BytesIO()
                        pil_page_img.save(buf, format="PNG")
                        page_png_bytes = buf.getvalue()
                        buf.seek(0)

                        # Fit image within usable page box so Word never overflows to page 2
                        aspect = page_w / max(page_h, 1.0)
                        draw_w = usable_width_pt
                        draw_h = draw_w / max(aspect, 0.1)
                        if draw_h > usable_height_pt:
                            draw_h = usable_height_pt
                            draw_w = draw_h * aspect

                        p_img = doc.add_paragraph()
                        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        p_img.paragraph_format.space_before = Pt(0)
                        p_img.paragraph_format.space_after = Pt(0)
                        p_img.add_run().add_picture(
                            buf,
                            width=Inches(draw_w / 72.0),
                            height=Inches(draw_h / 72.0),
                        )

                        ocr_text = _try_ocr_image_bytes(page_png_bytes)
                        if ocr_text:
                            for ocr_line in ocr_text.splitlines():
                                if ocr_line.strip():
                                    doc.add_paragraph(ocr_line.strip())
                        continue

                    sizes = sorted(float(c.get("size", 10.5)) for c in chars if c.get("text", "").strip())
                    body_font_size = sizes[len(sizes) // 2] if sizes else 10.5

                    # 1. Detect tables & exact bboxes (only keep non-empty tables)
                    found_tables = page.find_tables() or []
                    table_bboxes: List[Tuple[float, float, float, float]] = []
                    blocks: List[PageBlock] = []
                    claimed_char_ids: set[int] = set()

                    # Build rich formatted table blocks
                    for tbl in found_tables:
                        extracted = tbl.extract() or []
                        if not extracted or not any(any(c is not None and str(c).strip() for c in r) for r in extracted):
                            continue
                        bx0, btop, bx1, bbottom = [float(v) for v in tbl.bbox]
                        tbbox = (bx0, btop, bx1, bbottom)
                        table_bboxes.append(tbbox)
                        for ch in chars:
                            if _inside_bbox(
                                float(ch["x0"]),
                                float(ch["top"]),
                                float(ch.get("x1", ch["x0"])),
                                float(ch.get("bottom", ch["top"])),
                                tbbox,
                                tol=1.5,
                            ):
                                claimed_char_ids.add(id(ch))
                        blocks.append(
                            PageBlock(
                                kind="table",
                                top=btop,
                                bottom=bbottom,
                                x0=bx0,
                                x1=bx1,
                                payload=(extracted, tbl),
                            )
                        )

                    # 2. Detect vector horizontal dividers & shaded/bordered callout boxes outside tables
                    box_bboxes: List[Tuple[float, float, float, float]] = []

                    for ln_v in lines_vec:
                        lx0 = float(ln_v.get("x0", 0))
                        lx1 = float(ln_v.get("x1", 0))
                        ltop = float(ln_v.get("top", 0))
                        lbot = float(ln_v.get("bottom", ltop))
                        if (lx1 - lx0) > usable_width_pt * 0.35 and abs(lbot - ltop) <= 4.0:
                            if not _inside_any_bbox(lx0, ltop, lx1, lbot, table_bboxes):
                                stroke_rgb = _parse_color(ln_v.get("stroking_color")) or (148, 163, 184)
                                lw = max(0.5, min(4.0, float(ln_v.get("linewidth", 1.0))))
                                blocks.append(
                                    PageBlock(
                                        kind="divider",
                                        top=ltop,
                                        bottom=lbot,
                                        x0=lx0,
                                        x1=lx1,
                                        payload=(_rgb_to_hex(stroke_rgb), lw),
                                    )
                                )

                    for rct in rects:
                        rx0 = float(rct.get("x0", 0))
                        rtop = float(rct.get("top", 0))
                        rx1 = float(rct.get("x1", 0))
                        rbot = float(rct.get("bottom", 0))
                        rw = rx1 - rx0
                        rh = rbot - rtop

                        if _inside_any_bbox(rx0, rtop, rx1, rbot, table_bboxes):
                            continue

                        # Thin filled rectangle -> horizontal divider
                        if rw > usable_width_pt * 0.35 and 0.5 <= rh <= 4.0 and rct.get("fill"):
                            fill_rgb = _parse_color(rct.get("non_stroking_color")) or (148, 163, 184)
                            blocks.append(
                                PageBlock(
                                    kind="divider",
                                    top=rtop,
                                    bottom=rbot,
                                    x0=rx0,
                                    x1=rx1,
                                    payload=(_rgb_to_hex(fill_rgb), rh),
                                )
                            )
                            continue

                        # Content box (shaded or bordered box containing text, not full-page background)
                        is_full_page = rw > page_w * 0.92 and rh > page_h * 0.85
                        if not is_full_page and rw > 60.0 and rh >= 14.0 and (rct.get("fill") or rct.get("stroke")):
                            fill_rgb = _parse_color(rct.get("non_stroking_color")) if rct.get("fill") else None
                            stroke_rgb = _parse_color(rct.get("stroking_color")) if rct.get("stroke") else None
                            # Skip pure white non-stroked rects (e.g. whiteout or background fills)
                            if fill_rgb == (255, 255, 255) and not stroke_rgb:
                                continue
                            box_chars = [
                                c for c in chars
                                if id(c) not in claimed_char_ids
                                and _inside_bbox(
                                    float(c["x0"]),
                                    float(c["top"]),
                                    float(c.get("x1", c["x0"])),
                                    float(c.get("bottom", c["top"])),
                                    (rx0, rtop, rx1, rbot),
                                )
                            ]
                            if box_chars:
                                for c in box_chars:
                                    claimed_char_ids.add(id(c))
                                box_bboxes.append((rx0, rtop, rx1, rbot))
                                blocks.append(
                                    PageBlock(
                                        kind="box",
                                        top=rtop,
                                        bottom=rbot,
                                        x0=rx0,
                                        x1=rx1,
                                        payload=(
                                            _chars_to_lines(box_chars),
                                            _rgb_to_hex(fill_rgb) if fill_rgb else None,
                                            _rgb_to_hex(stroke_rgb) if stroke_rgb else None,
                                        ),
                                    )
                                )

                    # 3. Extract embedded images outside tables (skip full-page backgrounds & text-behind banners)
                    image_bboxes: List[Tuple[float, float, float, float]] = []
                    for img_meta in images:
                        ix0 = max(0.0, float(img_meta.get("x0", 0)))
                        itop = max(0.0, float(img_meta.get("top", 0)))
                        ix1 = min(page_w, float(img_meta.get("x1", page_w)))
                        ibottom = min(page_h, float(img_meta.get("bottom", page_h)))
                        w_pt = ix1 - ix0
                        h_pt = ibottom - itop
                        if w_pt < 8 or h_pt < 8:
                            continue
                        # Skip full-page background / watermark images on text-bearing pages
                        if w_pt >= page_w * 0.85 and h_pt >= page_h * 0.85:
                            continue
                        if _inside_any_bbox(ix0, itop, ix1, ibottom, table_bboxes):
                            continue
                        # Skip wide background banners that have significant overlaid text
                        chars_in_img = sum(
                            1 for c in chars
                            if _inside_bbox(
                                float(c["x0"]),
                                float(c["top"]),
                                float(c.get("x1", c["x0"])),
                                float(c.get("bottom", c["top"])),
                                (ix0, itop, ix1, ibottom),
                                tol=0.0,
                            )
                        )
                        if w_pt > page_w * 0.5 and chars_in_img > 5:
                            continue

                        crop_box = (
                            int(ix0 * render_scale),
                            int(itop * render_scale),
                            int(ix1 * render_scale),
                            int(ibottom * render_scale),
                        )
                        if crop_box[2] <= crop_box[0] or crop_box[3] <= crop_box[1]:
                            continue

                        cropped = _get_pil_page_img().crop(crop_box)
                        img_buf = io.BytesIO()
                        cropped.save(img_buf, format="PNG")
                        img_buf.seek(0)
                        image_bboxes.append((ix0, itop, ix1, ibottom))
                        blocks.append(
                            PageBlock(
                                kind="image",
                                top=itop,
                                bottom=ibottom,
                                x0=ix0,
                                x1=ix1,
                                payload=(img_buf, w_pt, h_pt),
                            )
                        )

                    # 4. Filter chars outside tables & boxes (using exact claimed_char_ids so zero chars are lost)
                    non_excluded_chars = [c for c in chars if id(c) not in claimed_char_ids]

                    header_lines: List[LineData] = []
                    footer_lines: List[LineData] = []
                    body_lines: List[LineData] = []

                    has_header_image = any(itop <= page_h * 0.085 for _, itop, _, _ in image_bboxes)
                    has_footer_image = any(ibottom >= page_h * 0.915 for _, _, _, ibottom in image_bboxes)

                    all_lines = _chars_to_lines(non_excluded_chars)
                    for ln in all_lines:
                        if total_pages > 1 and not has_header_image and ln.bottom <= page_h * 0.085:
                            header_lines.append(ln)
                        elif total_pages > 1 and not has_footer_image and ln.top >= page_h * 0.915:
                            footer_lines.append(ln)
                        else:
                            body_lines.append(ln)

                    if header_lines:
                        section.header.is_linked_to_previous = False
                        _write_paragraph_to_container(
                            section.header,
                            header_lines,
                            page_w,
                            left_margin_pt,
                            right_margin_pt,
                            body_font_size,
                            reuse_empty_first=True,
                        )
                    if footer_lines:
                        section.footer.is_linked_to_previous = False
                        _write_paragraph_to_container(
                            section.footer,
                            footer_lines,
                            page_w,
                            left_margin_pt,
                            right_margin_pt,
                            body_font_size,
                            reuse_empty_first=True,
                        )

                    text_blocks = _group_lines_into_word_blocks(body_lines, usable_width_pt)
                    blocks.extend(text_blocks)

                    # Merge horizontally adjacent blocks into side-by-side rows
                    ordered_blocks = _merge_side_by_side_blocks(blocks)

                    # Scale vertical gaps if total content + gaps would overflow the PDF page height
                    total_content_h = sum(max(8.0, b.bottom - b.top) for b in ordered_blocks)
                    raw_gaps = []
                    for b_idx, blk in enumerate(ordered_blocks):
                        nxt_top = ordered_blocks[b_idx + 1].top if b_idx + 1 < len(ordered_blocks) else None
                        raw_gaps.append(max(0.0, min(140.0, nxt_top - blk.bottom)) if nxt_top is not None else 0.0)
                    initial_y_gap = max(0.0, ordered_blocks[0].top - top_margin_pt) if ordered_blocks else 0.0
                    total_raw_gaps = initial_y_gap + sum(raw_gaps)
                    avail_gap_budget = max(0.0, usable_height_pt - total_content_h)
                    gap_scale = min(1.0, avail_gap_budget / total_raw_gaps) if total_raw_gaps > avail_gap_budget and total_raw_gaps > 0 else 1.0

                    if ordered_blocks and initial_y_gap * gap_scale >= 3.0:
                        _add_micro_spacer(doc, initial_y_gap * gap_scale)

                    # 5. Write all blocks with exact proportional vertical spacing
                    for b_idx, blk in enumerate(ordered_blocks):
                        next_top = ordered_blocks[b_idx + 1].top if b_idx + 1 < len(ordered_blocks) else None
                        gap_after = raw_gaps[b_idx] * gap_scale

                        if blk.kind == "paragraph":
                            _write_paragraph_to_container(
                                doc,
                                blk.payload,
                                page_w,
                                left_margin_pt,
                                right_margin_pt,
                                body_font_size,
                                space_after_pt=gap_after,
                            )

                        elif blk.kind == "divider":
                            color_hex, lw = blk.payload
                            p_div = doc.add_paragraph()
                            p_div.paragraph_format.space_before = Pt(2)
                            p_div.paragraph_format.space_after = Pt(gap_after)
                            sz_eighths = max(4, min(24, int(round(lw * 8))))
                            p_pr = p_div._p.get_or_add_pPr()
                            p_pr.append(
                                parse_xml(
                                    f'<w:pBdr {nsdecls("w")}>'
                                    f'<w:bottom w:val="single" w:sz="{sz_eighths}" w:space="1" w:color="{color_hex}"/>'
                                    f'</w:pBdr>'
                                )
                            )

                        elif blk.kind == "box":
                            box_lines, fill_hex, stroke_hex = blk.payload
                            box_tbl = doc.add_table(rows=1, cols=1)
                            box_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                            box_w = min(max(blk.x1 - blk.x0, 100.0), usable_width_pt)
                            cell = box_tbl.cell(0, 0)
                            cell.width = Inches(box_w / 72.0)
                            _set_cell_margins(cell, top=50, bottom=50, left=100, right=100)
                            if fill_hex:
                                _set_cell_shading(cell, fill_hex)
                            if stroke_hex:
                                _set_cell_borders(cell, color_hex=stroke_hex, sz="6")
                            else:
                                _set_cell_no_borders(cell)
                            cell.text = ""
                            for sub_idx, sub_blk in enumerate(_group_lines_into_word_blocks(box_lines, box_w)):
                                if sub_blk.kind == "paragraph":
                                    _write_paragraph_to_container(
                                        cell,
                                        sub_blk.payload,
                                        blk.x1,
                                        blk.x0,
                                        0.0,
                                        body_font_size,
                                        space_after_pt=1.5,
                                        reuse_empty_first=(sub_idx == 0),
                                    )
                                elif sub_blk.kind == "grid":
                                    grid_rows, col_bounds = sub_blk.payload
                                    _render_grid_to_container(cell, grid_rows, col_bounds, box_w - 12.0, body_font_size)
                            _add_micro_spacer(doc, gap_after)

                        elif blk.kind == "row_group":
                            group_blocks: List[PageBlock] = blk.payload
                            num_g = len(group_blocks)
                            pair_tbl = doc.add_table(rows=1, cols=num_g)
                            pair_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                            _set_table_no_borders(pair_tbl)

                            raw_widths = []
                            for gi, gb in enumerate(group_blocks):
                                if gi + 1 < num_g:
                                    w = max(32.0, group_blocks[gi + 1].x0 - (left_margin_pt if gi == 0 else gb.x0))
                                else:
                                    w = max(32.0, (page_w - right_margin_pt) - gb.x0)
                                raw_widths.append(w)
                            tot_w = sum(raw_widths)
                            col_widths_pt = [max(24.0, w * (usable_width_pt / tot_w)) for w in raw_widths] if tot_w > 0 else [usable_width_pt / num_g] * num_g
                            _set_table_fixed_layout(pair_tbl, col_widths_pt)

                            for gi, gb in enumerate(group_blocks):
                                cell = pair_tbl.rows[0].cells[gi]
                                cell.width = Inches(col_widths_pt[gi] / 72.0)
                                _set_cell_margins(cell, top=0, bottom=0, left=0, right=20 if gi + 1 < num_g else 0)
                                cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                                _render_block_into_cell(cell, gb, col_widths_pt[gi] - 4.0, body_font_size)
                            _add_micro_spacer(doc, gap_after)

                        elif blk.kind == "grid":
                            grid_rows, col_bounds = blk.payload
                            _render_grid_to_container(doc, grid_rows, col_bounds, usable_width_pt, body_font_size)
                            _add_micro_spacer(doc, gap_after)

                        elif blk.kind == "image":
                            img_buf, w_pt, h_pt = blk.payload
                            img_buf.seek(0)
                            display_w = min(w_pt, usable_width_pt)
                            scale_ratio = display_w / w_pt if w_pt > 0 else 1.0
                            display_h = h_pt * scale_ratio

                            p_img = doc.add_paragraph()
                            p_img.alignment = _determine_alignment(
                                blk.x0, blk.x1, page_w, left_margin_pt, right_margin_pt
                            )
                            p_img.paragraph_format.space_before = Pt(0)
                            p_img.paragraph_format.space_after = Pt(gap_after)
                            p_img.add_run().add_picture(
                                img_buf,
                                width=Inches(display_w / 72.0),
                                height=Inches(display_h / 72.0),
                            )

                        elif blk.kind == "columns":
                            left_col, right_col, mid_x = blk.payload
                            col_tbl = doc.add_table(rows=1, cols=2)
                            col_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
                            _set_table_no_borders(col_tbl)
                            right_col_x0 = min(l.x0 for l in right_col) if right_col else mid_x
                            left_w = max(72.0, min(usable_width_pt - 72.0, right_col_x0 - left_margin_pt))
                            right_w = max(72.0, usable_width_pt - left_w)
                            _set_table_fixed_layout(col_tbl, [left_w, right_w])

                            left_cell, right_cell = col_tbl.rows[0].cells
                            left_cell.width = Inches(left_w / 72.0)
                            right_cell.width = Inches(right_w / 72.0)
                            _set_cell_margins(left_cell, top=0, bottom=0, left=0, right=40)
                            _set_cell_margins(right_cell, top=0, bottom=0, left=0, right=0)
                            left_cell.text = ""
                            right_cell.text = ""

                            if left_col:
                                for sub_blk in _group_lines_into_blocks(left_col, left_w):
                                    if sub_blk.kind == "paragraph":
                                        _write_paragraph_to_container(
                                            left_cell, sub_blk.payload, mid_x, left_margin_pt, 0.0, body_font_size, reuse_empty_first=True
                                        )
                            if right_col:
                                for sub_blk in _group_lines_into_blocks(right_col, right_w):
                                    if sub_blk.kind == "paragraph":
                                        _write_paragraph_to_container(
                                            right_cell, sub_blk.payload, page_w - right_margin_pt, right_col_x0, 0.0, body_font_size, reuse_empty_first=True
                                        )
                            _add_micro_spacer(doc, gap_after)

                        elif blk.kind == "table":
                            extracted_rows, tbl_obj = blk.payload
                            num_rows = len(extracted_rows)
                            num_cols = max(len(r) for r in extracted_rows)
                            word_tbl = doc.add_table(rows=num_rows, cols=num_cols)
                            word_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER

                            # Compute exact proportional column widths from PDF table geometry
                            tbl_width_pt = min(max(blk.x1 - blk.x0, 72.0), usable_width_pt)
                            raw_col_widths: List[float] = []
                            try:
                                for col in tbl_obj.columns:
                                    cb = col.bbox
                                    raw_col_widths.append(max(24.0, float(cb[2] - cb[0])))
                            except Exception:
                                raw_col_widths = []

                            if len(raw_col_widths) == num_cols and sum(raw_col_widths) > 0:
                                scale_w = tbl_width_pt / sum(raw_col_widths)
                                col_widths_pt = [w * scale_w for w in raw_col_widths]
                            else:
                                col_widths_pt = [tbl_width_pt / max(num_cols, 1)] * num_cols

                            _set_table_fixed_layout(word_tbl, col_widths_pt)
                            for c_idx, cw in enumerate(col_widths_pt):
                                word_tbl.columns[c_idx].width = Inches(cw / 72.0)

                            for r_i, row in enumerate(extracted_rows):
                                pdf_row_cells = tbl_obj.rows[r_i].cells if r_i < len(tbl_obj.rows) else []
                                for c_i in range(num_cols):
                                    cell = word_tbl.cell(r_i, c_i)
                                    cell.width = Inches(col_widths_pt[c_i] / 72.0)
                                    _set_cell_borders(cell)
                                    _set_cell_margins(cell, top=50, bottom=50, left=80, right=80)

                                    cell_bbox = pdf_row_cells[c_i] if c_i < len(pdf_row_cells) else None

                                    # Detect background fill from rects overlapping cell bbox
                                    cell_fill_hex: Optional[str] = None
                                    if cell_bbox:
                                        for rct in rects:
                                            if rct.get("fill") and _inside_bbox(
                                                (cell_bbox[0] + cell_bbox[2]) / 2.0,
                                                (cell_bbox[1] + cell_bbox[3]) / 2.0,
                                                (cell_bbox[0] + cell_bbox[2]) / 2.0,
                                                (cell_bbox[1] + cell_bbox[3]) / 2.0,
                                                tuple(float(v) for v in rct_bbox(rct)),  # type: ignore[arg-type]
                                            ):
                                                frgb = _parse_color(rct.get("non_stroking_color"))
                                                if frgb and frgb != (255, 255, 255):
                                                    cell_fill_hex = _rgb_to_hex(frgb)
                                                    break
                                    if cell_fill_hex:
                                        _set_cell_shading(cell, cell_fill_hex)
                                    elif r_i == 0:
                                        _set_cell_shading(cell, "EFF6FF")

                                    # Extract styled chars inside cell bbox
                                    cell.text = ""
                                    if cell_bbox:
                                        c_chars = [
                                            ch for ch in chars
                                            if _inside_bbox(
                                                float(ch["x0"]),
                                                float(ch["top"]),
                                                float(ch.get("x1", ch["x0"])),
                                                float(ch.get("bottom", ch["top"])),
                                                tuple(float(v) for v in cell_bbox),
                                                tol=1.5,
                                            )
                                        ]
                                        c_lines = _chars_to_lines(c_chars)
                                        if c_lines:
                                            _write_paragraph_to_container(
                                                cell,
                                                c_lines,
                                                float(cell_bbox[2]),
                                                float(cell_bbox[0]),
                                                0.0,
                                                body_font_size,
                                                space_after_pt=1.0,
                                                reuse_empty_first=True,
                                            )
                                            continue

                                    val = row[c_i] if c_i < len(row) and row[c_i] is not None else ""
                                    cp = cell.paragraphs[0]
                                    cp.paragraph_format.space_before = Pt(1)
                                    cp.paragraph_format.space_after = Pt(1)
                                    crun = cp.add_run(str(val).strip())
                                    crun.font.size = Pt(min(body_font_size, 10.0))
                                    if r_i == 0:
                                        crun.bold = True

                            if next_top is not None:
                                _add_micro_spacer(doc, gap_after)
        finally:
            pdf_ium.close()

        _check_timeout()
        _report_progress(90)
        doc.save(output_path)
    except PdfEngineError:
        raise
    except Exception as exc:
        logger.exception("PDF to Word conversion failed for %s", input_path)
        raise PdfEngineError("PROCESSING_FAILED", f"Failed to convert PDF to Word: {exc}")

    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("PROCESSING_FAILED", "PDF to Word produced empty output.")

    return os.path.getsize(output_path)


def rct_bbox(rct: Dict[str, Any]) -> Tuple[float, float, float, float]:
    return (
        float(rct.get("x0", 0)),
        float(rct.get("top", 0)),
        float(rct.get("x1", 0)),
        float(rct.get("bottom", 0)),
    )

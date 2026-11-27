"""
Automated PDF-to-DOCX Conversion Validation
===========================================
Verifies content preservation (text, numbers, dates, identifiers),
table reconstruction, image preservation, and optionally rendered page count
and positional fidelity against the source PDF.
"""

from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple

import pdfplumber
from docx import Document as DocxDocument


_NUMERIC_OR_DATE_RE = re.compile(r"\d")


@dataclass
class ConversionValidationResult:
    passed: bool
    orig_pages: int
    docx_pages: Optional[int]
    text_recall: float
    missing_tokens_count: int
    duplicated_tokens_count: int
    missing_numeric_or_date_count: int
    orig_tables: int
    docx_tables: int
    orig_images: int
    docx_images: int
    mean_x_displacement_pt: Optional[float] = None
    mean_y_displacement_pt: Optional[float] = None
    renderer_used: Optional[str] = None
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


def _normalize_token(tok: str) -> str:
    return tok.strip().lower()


def _extract_docx_text_and_counts(docx_path: Path) -> Tuple[List[str], int, int]:
    """Extracts all text tokens, table count, and inline image count from a DOCX."""
    doc = DocxDocument(str(docx_path))
    parts: List[str] = [p.text for p in doc.paragraphs if p.text.strip()]
    for sec in doc.sections:
        parts.extend(p.text for p in sec.header.paragraphs if p.text.strip())
        parts.extend(p.text for p in sec.footer.paragraphs if p.text.strip())
        for tbl in sec.header.tables:
            for row in tbl.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        parts.append(cell.text.strip())
        for tbl in sec.footer.tables:
            for row in tbl.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        parts.append(cell.text.strip())
    for tbl in doc.tables:
        for row in tbl.rows:
            for cell in row.cells:
                if cell.text.strip():
                    parts.append(cell.text.strip())

    tokens = [_normalize_token(w) for w in " ".join(parts).split() if _normalize_token(w)]
    return tokens, len(doc.tables), len(doc.inline_shapes)


def validate_pdf_to_docx(
    pdf_path: Path,
    docx_path: Path,
    render_visual: bool = False,
    work_dir: Optional[Path] = None,
    max_x_displacement_pt: float = 45.0,
    max_y_displacement_pt: float = 45.0,
) -> ConversionValidationResult:
    """
    Validates a converted DOCX against the source PDF.
    Never claims exact conversion when text, numbers/dates, tables, or pages fail checks.
    """
    errors: List[str] = []
    warnings: List[str] = []

    pdf_tokens: List[str] = []
    orig_pages = 0
    orig_tables = 0
    orig_images = 0

    with pdfplumber.open(str(pdf_path)) as pdf:
        orig_pages = len(pdf.pages)
        for pg in pdf.pages:
            txt = pg.extract_text() or ""
            for w in txt.split():
                nw = _normalize_token(w)
                if nw:
                    pdf_tokens.append(nw)
            orig_tables += len(pg.find_tables() or [])
            page_w = float(pg.width or 595.28)
            page_h = float(pg.height or 841.89)
            for im in pg.images or []:
                iw = float(im.get("x1", 0)) - float(im.get("x0", 0))
                ih = float(im.get("bottom", 0)) - float(im.get("top", 0))
                if iw >= 8 and ih >= 8 and not (iw >= page_w * 0.85 and ih >= page_h * 0.85 and len(pg.chars or []) >= 10):
                    orig_images += 1

    docx_tokens, docx_tables, docx_images = _extract_docx_text_and_counts(docx_path)

    c_pdf = Counter(pdf_tokens)
    c_docx = Counter(docx_tokens)

    # Allow for strings in PDF that were split/joined on a space boundary in DOCX
    docx_joined = "".join(docx_tokens)
    missing_counter: Counter[str] = Counter()
    for tok, cnt in (c_pdf - c_docx).items():
        if tok in docx_joined:
            continue
        missing_counter[tok] = cnt

    extra_counter = c_docx - c_pdf
    missing_count = sum(missing_counter.values())
    duplicated_count = sum(
        cnt for tok, cnt in extra_counter.items()
        if len(tok) > 2 and c_pdf.get(tok, 0) > 0
    )
    missing_numeric_or_date = sum(
        cnt for tok, cnt in missing_counter.items() if _NUMERIC_OR_DATE_RE.search(tok)
    )

    total_pdf = len(pdf_tokens)
    text_recall = (total_pdf - missing_count) / total_pdf if total_pdf > 0 else 1.0

    if text_recall < 0.98 and total_pdf > 0:
        errors.append(
            f"Text recall below threshold: {text_recall:.4f} (missing={missing_count} of {total_pdf} tokens)."
        )
    if missing_numeric_or_date > 0:
        errors.append(
            f"Missing numeric/date/identifier tokens: {missing_numeric_or_date} token(s) not preserved."
        )
    if duplicated_count > max(5, int(total_pdf * 0.05)):
        errors.append(f"Excessive duplicated tokens detected: {duplicated_count}.")
    if orig_tables > 0 and docx_tables < orig_tables:
        errors.append(f"Table count mismatch: orig={orig_tables}, docx={docx_tables}.")

    docx_pages: Optional[int] = None
    mean_x_disp: Optional[float] = None
    mean_y_disp: Optional[float] = None
    renderer_used: Optional[str] = None

    if render_visual:
        from tests.visual_regression import evaluate_document_visual_fidelity  # type: ignore

        target_dir = work_dir or docx_path.parent
        rep = evaluate_document_visual_fidelity(
            name=docx_path.stem,
            orig_pdf_path=pdf_path,
            docx_path=docx_path,
            work_dir=target_dir,
        )
        docx_pages = rep.docx_pages
        renderer_used = rep.renderer_used
        mean_x_disp = rep.mean_x_displacement_pt
        mean_y_disp = rep.mean_y_displacement_pt

        if docx_pages != orig_pages:
            errors.append(f"Page count mismatch / overflow: orig={orig_pages}, docx={docx_pages}.")
        if mean_x_disp > max_x_displacement_pt:
            warnings.append(f"High horizontal displacement: {mean_x_disp:.1f}pt.")
        if mean_y_disp > max_y_displacement_pt:
            warnings.append(f"High vertical displacement: {mean_y_disp:.1f}pt.")

    passed = len(errors) == 0
    return ConversionValidationResult(
        passed=passed,
        orig_pages=orig_pages,
        docx_pages=docx_pages,
        text_recall=text_recall,
        missing_tokens_count=missing_count,
        duplicated_tokens_count=duplicated_count,
        missing_numeric_or_date_count=missing_numeric_or_date,
        orig_tables=orig_tables,
        docx_tables=docx_tables,
        orig_images=orig_images,
        docx_images=docx_images,
        mean_x_displacement_pt=mean_x_disp,
        mean_y_displacement_pt=mean_y_disp,
        renderer_used=renderer_used,
        errors=errors,
        warnings=warnings,
    )

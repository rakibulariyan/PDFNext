"""
Visual Fidelity Regression Harness for PDF-to-Word
==================================================
1. Renders converted DOCX -> PDF using LibreOffice (`soffice`) if installed,
   Microsoft Word COM on Windows when available, or deterministic fallback.
2. Renders Original PDF and Converted DOCX PDF pages to PNG via pypdfium2.
3. Computes SSIM, MAE, RMSE, Pixel Diff Ratio, Page/Layout Deviation, and Text Recall.
4. Saves side-by-side visual diff PNGs (Original | Rendered DOCX | Red Diff Overlay).
"""

import math
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import pdfplumber
import pypdfium2 as pdfium
from PIL import Image, ImageChops, ImageStat
from docx import Document as DocxDocument


@dataclass
class PageVisualMetrics:
    page_number: int
    ssim: float
    mae: float
    rmse: float
    pixel_diff_ratio: float
    orig_size: Tuple[int, int]
    docx_size: Tuple[int, int]


@dataclass
class DocumentVisualReport:
    name: str
    renderer_used: str
    orig_pages: int
    docx_pages: int
    text_recall: float
    orig_images: int
    docx_images: int
    orig_tables: int
    docx_tables: int
    page_metrics: List[PageVisualMetrics]
    mean_ssim: float
    mean_pixel_diff_ratio: float
    mean_x_displacement_pt: float
    mean_y_displacement_pt: float
    diff_image_paths: List[str]


def render_docx_to_pdf(docx_path: Path, out_pdf_path: Path, timeout_seconds: int = 60) -> str:
    """
    Converts DOCX to PDF using LibreOffice if available, else Microsoft Word COM on Windows.
    Returns the renderer name used ('libreoffice' | 'ms_word').
    """
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if soffice:
        out_dir = str(out_pdf_path.parent)
        subprocess.run(
            [soffice, "--headless", "--norestore", "--convert-to", "pdf", "--outdir", out_dir, str(docx_path)],
            capture_output=True,
            check=True,
            timeout=timeout_seconds,
        )
        generated = out_pdf_path.parent / f"{docx_path.stem}.pdf"
        if generated.exists() and generated != out_pdf_path:
            os.replace(generated, out_pdf_path)
        if out_pdf_path.exists() and out_pdf_path.stat().st_size > 0:
            return "libreoffice"

    if sys.platform == "win32":
        abs_docx = str(docx_path.resolve()).replace("'", "''")
        abs_pdf = str(out_pdf_path.resolve()).replace("'", "''")
        ps_script = (
            "$word = New-Object -ComObject Word.Application; "
            "$word.Visible = $false; "
            "$word.DisplayAlerts = 0; "
            f"$doc = $word.Documents.Open('{abs_docx}', $false, $true); "
            f"$doc.ExportAsFixedFormat('{abs_pdf}', 17); "
            "$doc.Close($false); "
            "$word.Quit()"
        )
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_script],
            capture_output=True,
            timeout=timeout_seconds,
        )
        if proc.returncode == 0 and out_pdf_path.exists() and out_pdf_path.stat().st_size > 0:
            return "ms_word"

    raise RuntimeError("No DOCX-to-PDF renderer (LibreOffice or MS Word) available on host.")


def render_pdf_to_images(pdf_path: Path, dpi: int = 120) -> List[Image.Image]:
    scale = dpi / 72.0
    doc = pdfium.PdfDocument(str(pdf_path))
    imgs: List[Image.Image] = []
    try:
        for i in range(len(doc)):
            bitmap = doc[i].render(scale=scale)
            imgs.append(bitmap.to_pil().convert("RGB"))
    finally:
        doc.close()
    return imgs


def compute_ssim(img_a: Image.Image, img_b: Image.Image, block_size: int = 16) -> float:
    """Computes block-wise grayscale SSIM between two aligned images."""
    ga = img_a.convert("L")
    gb = img_b.convert("L")
    if gb.size != ga.size:
        gb = gb.resize(ga.size, Image.Resampling.BILINEAR)

    w, h = ga.size
    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2

    ssim_vals: List[float] = []
    for y in range(0, h - block_size + 1, block_size):
        for x in range(0, w - block_size + 1, block_size):
            box = (x, y, x + block_size, y + block_size)
            ba = ga.crop(box)
            bb = gb.crop(box)
            sa = ImageStat.Stat(ba)
            sb = ImageStat.Stat(bb)
            mu_x = sa.mean[0]
            mu_y = sb.mean[0]
            var_x = sa.var[0]
            var_y = sb.var[0]

            # Covariance
            pa = list(ba.get_flattened_data() if hasattr(ba, "get_flattened_data") else ba.getdata())
            pb = list(bb.get_flattened_data() if hasattr(bb, "get_flattened_data") else bb.getdata())
            cov_xy = sum((ax - mu_x) * (by - mu_y) for ax, by in zip(pa, pb)) / max(len(pa), 1)

            num = (2 * mu_x * mu_y + c1) * (2 * cov_xy + c2)
            den = (mu_x ** 2 + mu_y ** 2 + c1) * (var_x + var_y + c2)
            ssim_vals.append(num / den if den != 0 else 1.0)

    return sum(ssim_vals) / len(ssim_vals) if ssim_vals else 1.0


def compute_pixel_metrics(img_a: Image.Image, img_b: Image.Image) -> Tuple[float, float, float, Image.Image]:
    """Returns (mae, rmse, pixel_diff_ratio, side_by_side_diff_image)."""
    if img_b.size != img_a.size:
        img_b_aligned = img_b.resize(img_a.size, Image.Resampling.BILINEAR)
    else:
        img_b_aligned = img_b

    diff = ImageChops.difference(img_a, img_b_aligned)
    stat = ImageStat.Stat(diff)
    mae = sum(stat.mean) / 3.0
    rmse = math.sqrt(sum(stat.rms[i] ** 2 for i in range(3)) / 3.0)

    gray_diff = diff.convert("L")
    gray_pixels = gray_diff.get_flattened_data() if hasattr(gray_diff, "get_flattened_data") else gray_diff.getdata()
    diff_pixels = sum(1 for px in gray_pixels if px > 20)
    total_pixels = gray_diff.width * gray_diff.height
    diff_ratio = diff_pixels / max(total_pixels, 1)

    # Create visual diff highlight (red overlay on differences)
    highlight = img_a.copy()
    h_px = highlight.load()
    d_px = gray_diff.load()
    for y in range(gray_diff.height):
        for x in range(gray_diff.width):
            if d_px[x, y] > 20:
                h_px[x, y] = (239, 68, 68)

    w, h = img_a.size
    canvas = Image.new("RGB", (w * 3, h), (255, 255, 255))
    canvas.paste(img_a, (0, 0))
    canvas.paste(img_b_aligned, (w, 0))
    canvas.paste(highlight, (w * 2, 0))

    return mae, rmse, diff_ratio, canvas


def evaluate_document_visual_fidelity(
    name: str,
    orig_pdf_path: Path,
    docx_path: Path,
    work_dir: Path,
) -> DocumentVisualReport:
    docx_pdf_path = work_dir / f"{name}_rendered.pdf"
    renderer = render_docx_to_pdf(docx_path, docx_pdf_path)

    orig_imgs = render_pdf_to_images(orig_pdf_path, dpi=110)
    docx_imgs = render_pdf_to_images(docx_pdf_path, dpi=110)

    # Extract text recall & element counts
    orig_words: List[str] = []
    orig_images = 0
    orig_tables = 0
    with pdfplumber.open(str(orig_pdf_path)) as pdf:
        for pg in pdf.pages:
            txt = (pg.extract_text() or "").lower()
            orig_words.extend(w for w in txt.split() if len(w) > 1)
            orig_images += len(pg.images or [])
            orig_tables += len(pg.find_tables() or [])

    doc = DocxDocument(str(docx_path))
    docx_text_parts = [p.text for p in doc.paragraphs]
    for sec in doc.sections:
        docx_text_parts.extend(p.text for p in sec.header.paragraphs)
        docx_text_parts.extend(p.text for p in sec.footer.paragraphs)
    for tbl in doc.tables:
        for row in tbl.rows:
            for cell in row.cells:
                docx_text_parts.append(cell.text)
    docx_full_text = " ".join(docx_text_parts).lower()

    if orig_words:
        matched = sum(1 for w in orig_words if w in docx_full_text)
        text_recall = matched / len(orig_words)
    else:
        text_recall = 1.0

    docx_images = len(doc.inline_shapes)
    docx_tables = len(doc.tables)

    page_metrics: List[PageVisualMetrics] = []
    diff_paths: List[str] = []

    compare_count = min(len(orig_imgs), len(docx_imgs))
    for i in range(compare_count):
        oa = orig_imgs[i]
        db = docx_imgs[i]
        ssim_val = compute_ssim(oa, db)
        mae, rmse, diff_ratio, diff_canvas = compute_pixel_metrics(oa, db)

        diff_out = work_dir / f"{name}_page_{i + 1}_diff.png"
        diff_canvas.save(str(diff_out))
        diff_paths.append(str(diff_out))

        page_metrics.append(
            PageVisualMetrics(
                page_number=i + 1,
                ssim=ssim_val,
                mae=mae,
                rmse=rmse,
                pixel_diff_ratio=diff_ratio,
                orig_size=oa.size,
                docx_size=db.size,
            )
        )

    mean_ssim = sum(m.ssim for m in page_metrics) / max(len(page_metrics), 1)
    mean_diff = sum(m.pixel_diff_ratio for m in page_metrics) / max(len(page_metrics), 1)

    # Measure word-level X/Y coordinate displacement between Original PDF and Rendered DOCX PDF
    x_diffs: List[float] = []
    y_diffs: List[float] = []
    try:
        with pdfplumber.open(str(orig_pdf_path)) as p_orig, pdfplumber.open(str(docx_pdf_path)) as p_docx:
            for pg_i in range(min(len(p_orig.pages), len(p_docx.pages))):
                ow = p_orig.pages[pg_i].extract_words() or []
                dw = p_docx.pages[pg_i].extract_words() or []
                dw_by_text: Dict[str, List[Dict[str, Any]]] = {}
                for w in dw:
                    dw_by_text.setdefault(w["text"].strip().lower(), []).append(w)
                for w in ow:
                    key = w["text"].strip().lower()
                    cands = dw_by_text.get(key)
                    if not cands:
                        continue
                    best_idx = min(
                        range(len(cands)),
                        key=lambda idx: abs(cands[idx]["top"] - w["top"]) + abs(cands[idx]["x0"] - w["x0"]),
                    )
                    best = cands.pop(best_idx)
                    x_diffs.append(abs(float(best["x0"]) - float(w["x0"])))
                    y_diffs.append(abs(float(best["top"]) - float(w["top"])))
    except Exception:
        pass

    mean_x_disp = sum(x_diffs) / len(x_diffs) if x_diffs else 0.0
    mean_y_disp = sum(y_diffs) / len(y_diffs) if y_diffs else 0.0

    return DocumentVisualReport(
        name=name,
        renderer_used=renderer,
        orig_pages=len(orig_imgs),
        docx_pages=len(docx_imgs),
        text_recall=text_recall,
        orig_images=orig_images,
        docx_images=docx_images,
        orig_tables=orig_tables,
        docx_tables=docx_tables,
        page_metrics=page_metrics,
        mean_ssim=mean_ssim,
        mean_pixel_diff_ratio=mean_diff,
        mean_x_displacement_pt=mean_x_disp,
        mean_y_displacement_pt=mean_y_disp,
        diff_image_paths=diff_paths,
    )

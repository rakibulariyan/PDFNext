"""
OCR PDF Engine (Standard FREE & Advanced PREMIUM Tiers)
=======================================================
Converts scanned, image-only, and mixed PDFs into genuine searchable and
selectable PDFs while preserving original page appearance.

Tier 1 orchestration: OCRmyPDF + Tesseract (when installed, e.g. Ubuntu 24.04 VPS).
Tier 2 orchestration: pypdfium2 + Pillow preprocessing + Tesseract TSV +
ReportLab invisible text layer (Tr 3) merged onto original pages via pypdf.
"""

import math
import os
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List, Optional, Tuple

import pdfplumber
import pypdf
import pypdfium2 as pdfium
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from reportlab.pdfgen import canvas as rl_canvas

from app.services.pdf_engines import (
    PasswordRequiredError,
    PdfEngineError,
    ProcessingTimeoutError,
)

MAX_OCR_PAGES = 150

LANGUAGE_LABELS: Dict[str, str] = {
    "eng": "English (eng)",
    "spa": "Spanish (spa)",
    "fra": "French (fra)",
    "deu": "German (deu)",
    "ita": "Italian (ita)",
    "por": "Portuguese (por)",
    "hin": "Hindi (hin)",
    "ben": "Bengali (ben)",
    "ara": "Arabic (ara)",
    "chi_sim": "Chinese Simplified (chi_sim)",
    "chi_tra": "Chinese Traditional (chi_tra)",
    "jpn": "Japanese (jpn)",
    "kor": "Korean (kor)",
    "rus": "Russian (rus)",
    "nld": "Dutch (nld)",
    "tur": "Turkish (tur)",
}


def find_tesseract_binary() -> Optional[str]:
    path = shutil.which("tesseract")
    if path:
        return path
    if os.name == "nt":
        for candidate in (
            r"C:\Program Files\Tesseract-OCR\tesseract.exe",
            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        ):
            if os.path.exists(candidate):
                return candidate
    return None


def find_ocrmypdf_binary() -> Optional[str]:
    return shutil.which("ocrmypdf")


def get_available_ocr_languages() -> Dict[str, Any]:
    """Queries Tesseract on the server for actually installed language models."""
    tess = find_tesseract_binary()
    ocrmypdf_bin = find_ocrmypdf_binary()
    if not tess:
        return {
            "tesseract_available": False,
            "ocrmypdf_available": bool(ocrmypdf_bin),
            "languages": [],
        }

    try:
        proc = subprocess.run(
            [tess, "--list-langs"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        raw_lines = (proc.stdout or "").splitlines()
        codes: List[str] = []
        for line in raw_lines:
            code = line.strip()
            if not code or code.lower().startswith("list of available") or code == "osd":
                continue
            codes.append(code)
    except Exception:
        codes = []

    languages = [
        {"code": c, "label": LANGUAGE_LABELS.get(c, f"{c.upper()} ({c})")}
        for c in codes
    ]
    return {
        "tesseract_available": True,
        "ocrmypdf_available": bool(ocrmypdf_bin),
        "languages": languages,
    }


def analyze_pdf_ocr_needs(input_path: str) -> Dict[str, Any]:
    """
    Inspects each page to classify the PDF as 'selectable', 'scanned', or 'mixed',
    and identifies which 1-based pages need OCR vs already have selectable text.
    """
    ocr_pages: List[int] = []
    selectable_pages: List[int] = []

    with pdfplumber.open(input_path) as pdf:
        total = len(pdf.pages)
        for idx, page in enumerate(pdf.pages, start=1):
            text = (page.extract_text() or "").strip()
            # Threshold: >= 20 non-whitespace chars indicates genuine selectable text layer
            non_ws = len("".join(text.split()))
            if non_ws >= 20:
                selectable_pages.append(idx)
            else:
                ocr_pages.append(idx)

    if not ocr_pages:
        classification = "selectable"
    elif not selectable_pages:
        classification = "scanned"
    else:
        classification = "mixed"

    return {
        "total_pages": total,
        "classification": classification,
        "ocr_pages": ocr_pages,
        "selectable_pages": selectable_pages,
    }


def _preprocess_image_standard(img: Image.Image) -> Image.Image:
    """Standard OCR preprocessing: convert to grayscale and mild contrast normalization."""
    gray = ImageOps.grayscale(img)
    return ImageOps.autocontrast(gray, cutoff=1)


def _estimate_skew_angle(gray_img: Image.Image) -> float:
    """Estimates small skew angle in [-4.0, +4.0] degrees using horizontal projection variance."""
    small = gray_img.copy()
    small.thumbnail((600, 600))
    bw = small.point(lambda p: 1 if p < 160 else 0, mode="1")

    best_angle = 0.0
    best_score = -1.0
    w, h = bw.size
    for step in range(-8, 9):
        angle = step * 0.5
        rot = bw.rotate(angle, fillcolor=0)
        pixels = rot.tobytes()
        # Sample row sums via byte counts for speed
        stride = (w + 7) // 8
        row_sums: List[int] = []
        for y in range(0, h, 2):
            row_slice = pixels[y * stride : (y + 1) * stride]
            row_sums.append(sum(b.bit_count() for b in row_slice))
        if not row_sums:
            continue
        mean = sum(row_sums) / len(row_sums)
        var = sum((s - mean) ** 2 for s in row_sums) / len(row_sums)
        if var > best_score:
            best_score = var
            best_angle = angle
    return best_angle


def _preprocess_image_advanced(img: Image.Image) -> Image.Image:
    """
    Advanced OCR preprocessing:
    1. Grayscale conversion
    2. Noise removal (MedianFilter)
    3. Background illumination normalization (subtracting blurred background)
    4. Deskew correction (projection-profile angle estimation)
    5. Contrast enhancement & clean thresholding for faded/low-contrast scans
    """
    gray = ImageOps.grayscale(img)
    denoised = gray.filter(ImageFilter.MedianFilter(size=3))

    # Background cleanup: estimate uneven illumination and normalize
    bg = denoised.filter(ImageFilter.BoxBlur(18))
    # Divide/normalize in pure Pillow via ImageChops-style point table or difference
    from PIL import ImageChops

    diff = ImageChops.subtract(bg, denoised)
    inverted_clean = ImageOps.autocontrast(diff, cutoff=1)
    cleaned = ImageOps.invert(inverted_clean)

    # Deskew if noticeable tilt detected
    angle = _estimate_skew_angle(cleaned)
    if abs(angle) >= 0.5:
        cleaned = cleaned.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=255)

    # Contrast boost + adaptive-style threshold preserving anti-aliased edges
    enhanced = ImageEnhance.Contrast(cleaned).enhance(1.6)
    enhanced = ImageEnhance.Sharpness(enhanced).enhance(1.3)
    return enhanced


def _run_tesseract_tsv(
    tesseract_bin: str,
    image_path: str,
    lang_str: str,
    psm: int = 3,
    timeout_seconds: int = 60,
) -> List[Dict[str, Any]]:
    proc = subprocess.run(
        [tesseract_bin, image_path, "stdout", "-l", lang_str, "--psm", str(psm), "tsv"],
        capture_output=True,
        text=True,
        timeout=timeout_seconds,
    )
    if proc.returncode != 0:
        err = (proc.stderr or "").strip()
        if "failed loading language" in err.lower() or "error opening data file" in err.lower():
            raise PdfEngineError(
                "LANGUAGE_UNAVAILABLE",
                "Requested OCR language model is not available on the server.",
            )
        raise PdfEngineError("OCR_FAILED", f"Tesseract OCR failed: {err or 'unknown error'}")

    words: List[Dict[str, Any]] = []
    lines = proc.stdout.splitlines()
    for line in lines[1:]:
        parts = line.split("\t")
        if len(parts) < 12:
            continue
        txt = parts[11].strip()
        if not txt:
            continue
        try:
            conf = float(parts[10])
            left = float(parts[6])
            top = float(parts[7])
            width = float(parts[8])
            height = float(parts[9])
        except ValueError:
            continue
        if conf < 0:
            continue
        words.append(
            {
                "text": txt,
                "conf": conf,
                "left": left,
                "top": top,
                "width": max(1.0, width),
                "height": max(4.0, height),
            }
        )
    return words


def _create_invisible_text_overlay(
    words: List[Dict[str, Any]],
    img_width_px: int,
    img_height_px: int,
    page_width_pt: float,
    page_height_pt: float,
    overlay_pdf_path: str,
) -> None:
    """Creates a single-page PDF containing invisible (render mode 3) OCR text aligned to coordinates."""
    c = rl_canvas.Canvas(overlay_pdf_path, pagesize=(page_width_pt, page_height_pt))
    scale_x = page_width_pt / max(1, img_width_px)
    scale_y = page_height_pt / max(1, img_height_px)

    for w in words:
        text = w["text"]
        x_pt = w["left"] * scale_x
        box_h_pt = max(4.0, w["height"] * scale_y)
        box_w_pt = max(4.0, w["width"] * scale_x)
        # PDF y=0 is bottom-left; image y=0 is top-left
        y_pt = page_height_pt - ((w["top"] + w["height"]) * scale_y)
        font_size = max(4.0, min(72.0, box_h_pt * 0.9))

        t_obj = c.beginText(x_pt, max(0.0, y_pt))
        t_obj.setTextRenderMode(3)  # Invisible, selectable & searchable text
        t_obj.setFont("Helvetica", font_size)
        # Scale horizontal width so selection box matches word width
        rendered_w = c.stringWidth(text, "Helvetica", font_size)
        if rendered_w > 0:
            t_obj.setHorizScale(max(20.0, min(300.0, (box_w_pt / rendered_w) * 100.0)))
        try:
            t_obj.textOut(text)
        except Exception:
            safe = text.encode("latin-1", errors="ignore").decode("latin-1")
            if safe:
                t_obj.textOut(safe)
        c.drawText(t_obj)

    c.showPage()
    c.save()


def _validate_ocr_output(
    input_path: str,
    output_path: str,
    expected_text_pages: int,
    recognized_words_total: int,
) -> Dict[str, Any]:
    """Post-OCR quality validation: verifies readable PDF, matching page count/dimensions, and text layer."""
    if not os.path.exists(output_path) or os.path.getsize(output_path) == 0:
        raise PdfEngineError("OCR_VALIDATION_FAILED", "OCR produced an empty PDF file.")

    in_reader = pypdf.PdfReader(input_path)
    out_reader = pypdf.PdfReader(output_path)

    if len(out_reader.pages) != len(in_reader.pages):
        raise PdfEngineError(
            "OCR_VALIDATION_FAILED",
            "OCR output page count does not match the input document.",
        )

    for idx, (in_p, out_p) in enumerate(zip(in_reader.pages, out_reader.pages), start=1):
        w_diff = abs(float(in_p.mediabox.width) - float(out_p.mediabox.width))
        h_diff = abs(float(in_p.mediabox.height) - float(out_p.mediabox.height))
        if w_diff > 3.0 or h_diff > 3.0:
            raise PdfEngineError(
                "OCR_VALIDATION_FAILED",
                f"Page {idx} dimensions changed unexpectedly during OCR.",
            )

    extracted_chars = 0
    for p in out_reader.pages:
        extracted_chars += len("".join((p.extract_text() or "").split()))

    if expected_text_pages > 0 and recognized_words_total > 0 and extracted_chars == 0:
        raise PdfEngineError(
            "OCR_VALIDATION_FAILED",
            "OCR output failed searchability validation (no selectable text layer found).",
        )

    return {
        "page_count": len(out_reader.pages),
        "extracted_chars": extracted_chars,
    }


def ocr_pdf(
    input_path: str,
    output_path: str,
    timeout_seconds: int = 180,
    ocr_settings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Runs Standard (FREE) or Advanced (PREMIUM) OCR on a PDF document.
    Preserves original page appearance and adds an invisible searchable text layer.
    """
    settings = ocr_settings or {}
    tier = str(settings.get("tier", "standard")).lower()
    if tier not in ("standard", "advanced"):
        tier = "standard"
    force_ocr = bool(settings.get("force_ocr", False))
    requested_langs = settings.get("languages") or ["eng"]
    if isinstance(requested_langs, str):
        requested_langs = [l.strip() for l in requested_langs.split("+") if l.strip()]
    if not requested_langs:
        requested_langs = ["eng"]

    # Validate PDF is readable and not password-protected
    try:
        reader = pypdf.PdfReader(input_path)
        if reader.is_encrypted:
            raise PasswordRequiredError("This PDF is password-protected. Please unlock it before running OCR.")
        total_pages = len(reader.pages)
    except PasswordRequiredError:
        raise
    except Exception as exc:
        raise PdfEngineError("INVALID_PDF", f"Could not read PDF file: {exc}")

    if total_pages == 0:
        raise PdfEngineError("INVALID_PDF", "PDF contains zero pages.")
    if total_pages > MAX_OCR_PAGES:
        raise PdfEngineError(
            "PAGE_LIMIT_EXCEEDED",
            f"OCR supports up to {MAX_OCR_PAGES} pages per file.",
        )

    # Check installed Tesseract & languages (never silently substitute)
    lang_info = get_available_ocr_languages()
    if not lang_info["tesseract_available"]:
        raise PdfEngineError(
            "OCR_ENGINE_UNAVAILABLE",
            "Tesseract OCR engine is not installed on the server.",
        )
    installed_codes = {item["code"] for item in lang_info["languages"]}
    missing = [code for code in requested_langs if code not in installed_codes]
    if missing:
        raise PdfEngineError(
            "LANGUAGE_UNAVAILABLE",
            f"Requested OCR language model(s) not installed on server: {', '.join(missing)}.",
        )
    lang_str = "+".join(requested_langs)

    # Analyze which pages need OCR
    analysis = analyze_pdf_ocr_needs(input_path)
    if not force_ocr and analysis["classification"] == "selectable":
        shutil.copyfile(input_path, output_path)
        return {
            "output_size": os.path.getsize(output_path),
            "page_count": total_pages,
            "classification": "selectable",
            "ocr_pages_processed": 0,
            "tier": tier,
        }

    # Tier 1: OCRmyPDF if available
    ocrmypdf_bin = find_ocrmypdf_binary()
    if ocrmypdf_bin:
        cmd = [
            ocrmypdf_bin,
            "-l",
            lang_str,
            "--rotate-pages",
            "--jobs",
            "2",
        ]
        if force_ocr:
            cmd.append("--force-ocr")
        else:
            cmd.append("--skip-text")

        if tier == "advanced":
            cmd.extend(["--deskew", "--clean", "--oversample", "350", "--optimize", "1"])
        else:
            cmd.extend(["--oversample", "300", "--optimize", "1"])

        cmd.extend([input_path, output_path])
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_seconds)
            if proc.returncode != 0:
                raise PdfEngineError("OCR_FAILED", f"OCRmyPDF failed: {(proc.stderr or '').strip()[:200]}")
            validation = _validate_ocr_output(input_path, output_path, total_pages, 1)
            return {
                "output_size": os.path.getsize(output_path),
                "page_count": validation["page_count"],
                "classification": analysis["classification"],
                "ocr_pages_processed": total_pages if force_ocr else len(analysis["ocr_pages"]),
                "tier": tier,
            }
        except subprocess.TimeoutExpired:
            raise ProcessingTimeoutError("OCR processing timed out.")

    # Tier 2: pypdfium2 + Pillow preprocessing + Tesseract TSV + invisible ReportLab text layer
    tesseract_bin = find_tesseract_binary()
    if not tesseract_bin:
        raise PdfEngineError("OCR_ENGINE_UNAVAILABLE", "Tesseract OCR engine is not installed on the server.")

    dpi = 350 if tier == "advanced" else 300
    target_ocr_set = set(range(1, total_pages + 1)) if force_ocr else set(analysis["ocr_pages"])
    recognized_words_total = 0

    with tempfile.TemporaryDirectory(prefix="pdfflow_ocr_") as tmp_dir:
        in_reader = pypdf.PdfReader(input_path)
        writer = pypdf.PdfWriter()
        pdfium_doc = pdfium.PdfDocument(input_path)

        try:
            for page_idx in range(total_pages):
                page_num = page_idx + 1
                orig_page = in_reader.pages[page_idx]

                if page_num not in target_ocr_set:
                    writer.add_page(orig_page)
                    continue

                page_w_pt = float(orig_page.mediabox.width)
                page_h_pt = float(orig_page.mediabox.height)

                # Render page to image for OCR
                p_doc_page = pdfium_doc[page_idx]
                bitmap = p_doc_page.render(scale=dpi / 72.0)
                pil_img = bitmap.to_pil()

                if tier == "advanced":
                    proc_img = _preprocess_image_advanced(pil_img)
                else:
                    proc_img = _preprocess_image_standard(pil_img)

                img_path = os.path.join(tmp_dir, f"page_{page_num}.png")
                proc_img.save(img_path, format="PNG")

                words = _run_tesseract_tsv(tesseract_bin, img_path, lang_str, psm=3)
                # Advanced OCR retry with PSM 6 (uniform block) if PSM 3 yielded very few words
                if tier == "advanced" and len(words) < 3:
                    alt_words = _run_tesseract_tsv(tesseract_bin, img_path, lang_str, psm=6)
                    if len(alt_words) > len(words):
                        words = alt_words

                recognized_words_total += len(words)

                if words:
                    overlay_path = os.path.join(tmp_dir, f"overlay_{page_num}.pdf")
                    _create_invisible_text_overlay(
                        words,
                        proc_img.width,
                        proc_img.height,
                        page_w_pt,
                        page_h_pt,
                        overlay_path,
                    )
                    overlay_reader = pypdf.PdfReader(overlay_path)
                    orig_page.merge_page(overlay_reader.pages[0])

                writer.add_page(orig_page)
        finally:
            pdfium_doc.close()

        with open(output_path, "wb") as out_fh:
            writer.write(out_fh)

    validation = _validate_ocr_output(
        input_path,
        output_path,
        len(target_ocr_set),
        recognized_words_total,
    )
    return {
        "output_size": os.path.getsize(output_path),
        "page_count": validation["page_count"],
        "classification": analysis["classification"],
        "ocr_pages_processed": len(target_ocr_set),
        "tier": tier,
    }

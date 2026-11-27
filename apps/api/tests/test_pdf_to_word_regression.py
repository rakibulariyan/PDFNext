from pathlib import Path
from docx import Document as DocxDocument
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas as rl_canvas

from app.services.conversion_engines import pdf_to_word
from app.services.pdf_to_word_validator import validate_pdf_to_docx


FIXTURE_LAB_REPORT = Path(__file__).resolve().parents[2] / "web" / "tests" / "fixtures" / "thyrocare_report.pdf"


def test_lab_report_2_page_regression_content_and_pagination(tmp_path):
    assert FIXTURE_LAB_REPORT.exists(), f"Missing fixture: {FIXTURE_LAB_REPORT}"
    docx_path = tmp_path / "thyrocare_report.docx"

    size = pdf_to_word(str(FIXTURE_LAB_REPORT), str(docx_path))
    assert size > 0

    result = validate_pdf_to_docx(
        pdf_path=FIXTURE_LAB_REPORT,
        docx_path=docx_path,
        render_visual=True,
        work_dir=tmp_path,
    )
    assert result.orig_pages == 2
    assert result.docx_pages == 2, f"Expected 2 pages, got {result.docx_pages}: {result.errors}"
    assert result.text_recall >= 0.99, f"Low text recall {result.text_recall:.4f}: {result.errors}"
    assert result.missing_numeric_or_date_count == 0, f"Missing numeric/date tokens: {result.errors}"
    assert result.docx_tables >= 2, f"Expected reconstructed tables, got {result.docx_tables}"
    assert result.docx_images >= 4, f"Expected preserved images/logos, got {result.docx_images}"
    assert result.passed, f"Validation failed: {result.errors}"


def test_validator_flags_missing_content_and_dates(tmp_path):
    pdf_path = tmp_path / "source.pdf"
    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    _, h = A4
    c.setFont("Helvetica", 11)
    c.drawString(54, h - 60, "Patient ID: 987654  Report Date: 2026-11-27  Result: 14.2 mg/dL")
    c.showPage()
    c.save()

    bad_docx = tmp_path / "bad.docx"
    doc = DocxDocument()
    doc.add_paragraph("Patient ID: 987654  Report Date: 2025-01-01")  # Altered date & missing result
    doc.save(str(bad_docx))

    result = validate_pdf_to_docx(pdf_path=pdf_path, docx_path=bad_docx, render_visual=False)
    assert not result.passed
    assert result.missing_numeric_or_date_count >= 1
    assert any("numeric/date" in err.lower() or "recall" in err.lower() for err in result.errors)

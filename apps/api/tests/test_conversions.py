import io
import os
import openpyxl
import pypdf
from docx import Document as DocxDocument
from pptx import Presentation
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet

from app.services.conversion_engines import (
    word_to_pdf,
    powerpoint_to_pdf,
    excel_to_pdf,
    html_to_pdf,
    pdf_to_word,
    pdf_to_powerpoint,
    pdf_to_excel,
)


def _create_sample_docx_bytes() -> bytes:
    doc = DocxDocument()
    doc.add_heading("Quarterly Summary", level=1)
    doc.add_paragraph("Revenue grew 24% year-over-year across all regions.")
    tbl = doc.add_table(rows=2, cols=2)
    tbl.cell(0, 0).text = "Region"
    tbl.cell(0, 1).text = "Growth"
    tbl.cell(1, 0).text = "APAC"
    tbl.cell(1, 1).text = "28%"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _create_sample_pptx_bytes() -> bytes:
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[0])
    slide.shapes.title.text = "PDFFlow Presentation"
    slide.placeholders[1].text = "Automated Slide Deck"
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def _create_sample_xlsx_bytes() -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sales"
    ws.append(["Product", "Units", "Revenue"])
    ws.append(["Starter", 120, 2400])
    ws.append(["Pro", 85, 8500])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _create_sample_pdf_with_table_bytes(tmp_path) -> bytes:
    pdf_path = tmp_path / "rich_sample.pdf"
    styles = getSampleStyleSheet()
    doc = SimpleDocTemplate(str(pdf_path), pagesize=A4)
    tbl = Table([["Item", "Qty", "Price"], ["Widget A", "10", "100"], ["Widget B", "5", "250"]])
    tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    doc.build([Paragraph("Invoice Report 2026", styles["Heading1"]), tbl])
    return pdf_path.read_bytes()


def test_word_to_pdf_engine(tmp_path):
    inp = tmp_path / "sample.docx"
    out = tmp_path / "sample.pdf"
    inp.write_bytes(_create_sample_docx_bytes())

    size = word_to_pdf(str(inp), str(out))
    assert size > 0
    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) >= 1
    text = reader.pages[0].extract_text()
    assert "Quarterly Summary" in text


def test_powerpoint_to_pdf_engine(tmp_path):
    inp = tmp_path / "deck.pptx"
    out = tmp_path / "deck.pdf"
    inp.write_bytes(_create_sample_pptx_bytes())

    size = powerpoint_to_pdf(str(inp), str(out))
    assert size > 0
    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) == 1
    assert "PDFFlow Presentation" in reader.pages[0].extract_text()


def test_excel_to_pdf_engine(tmp_path):
    inp = tmp_path / "data.xlsx"
    out = tmp_path / "data.pdf"
    inp.write_bytes(_create_sample_xlsx_bytes())

    size = excel_to_pdf(str(inp), str(out))
    assert size > 0
    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) >= 1
    assert "Sales" in reader.pages[0].extract_text()


def test_html_to_pdf_engine_and_ssrf_safety(tmp_path):
    inp = tmp_path / "page.html"
    out = tmp_path / "page.pdf"
    inp.write_text(
        "<html><body><h1>Hello PDFFlow</h1><p>Clean HTML conversion.</p>"
        "<img src='http://127.0.0.1:8000/internal-probe.png' /></body></html>",
        encoding="utf-8",
    )

    size = html_to_pdf(str(inp), str(out))
    assert size > 0
    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) >= 1
    assert "Hello PDFFlow" in reader.pages[0].extract_text()


def test_pdf_to_word_engine(tmp_path):
    inp = tmp_path / "source.pdf"
    out = tmp_path / "converted.docx"
    inp.write_bytes(_create_sample_pdf_with_table_bytes(tmp_path))

    size = pdf_to_word(str(inp), str(out))
    assert size > 0
    doc = DocxDocument(str(out))
    all_text = "\n".join(p.text for p in doc.paragraphs)
    assert "Invoice Report" in all_text


def test_pdf_to_powerpoint_engine(tmp_path):
    inp = tmp_path / "source.pdf"
    out = tmp_path / "slides.pptx"
    inp.write_bytes(_create_sample_pdf_with_table_bytes(tmp_path))

    size = pdf_to_powerpoint(str(inp), str(out))
    assert size > 0
    prs = Presentation(str(out))
    assert len(prs.slides) == 1


def test_pdf_to_excel_engine(tmp_path):
    inp = tmp_path / "source.pdf"
    out = tmp_path / "tables.xlsx"
    inp.write_bytes(_create_sample_pdf_with_table_bytes(tmp_path))

    size = pdf_to_excel(str(inp), str(out))
    assert size > 0
    wb = openpyxl.load_workbook(str(out))
    assert len(wb.worksheets) >= 1
    rows = list(wb.worksheets[0].iter_rows(values_only=True))
    flat = " ".join(str(c) for r in rows for c in r if c is not None)
    assert "Widget A" in flat


def test_conversion_api_end_to_end_all_server_tools(client, tmp_path):
    pdf_bytes = _create_sample_pdf_with_table_bytes(tmp_path)
    cases = [
        ("word-to-pdf", "report.docx", _create_sample_docx_bytes(), "application/pdf", b"%PDF-"),
        ("powerpoint-to-pdf", "slides.pptx", _create_sample_pptx_bytes(), "application/pdf", b"%PDF-"),
        ("excel-to-pdf", "sheet.xlsx", _create_sample_xlsx_bytes(), "application/pdf", b"%PDF-"),
        ("html-to-pdf", "index.html", b"<h1>HTML Test</h1><p>Body</p>", "application/pdf", b"%PDF-"),
        ("pdf-to-word", "doc.pdf", pdf_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", b"PK"),
        ("pdf-to-powerpoint", "doc.pdf", pdf_bytes, "application/vnd.openxmlformats-officedocument.presentationml.presentation", b"PK"),
        ("pdf-to-excel", "doc.pdf", pdf_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", b"PK"),
    ]

    for slug, filename, content, expected_mime, expected_magic in cases:
        up = client.post(
            "/api/v1/uploads",
            files={"file": (filename, io.BytesIO(content), "application/octet-stream")},
            data={"tool_slug": slug},
        )
        assert up.status_code == 200, f"Upload failed for {slug}: {up.text}"
        up_data = up.json()

        job_res = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": slug,
                "storage_path": up_data["storage_path"],
                "original_name": filename,
                "size_bytes": up_data["size_bytes"],
            },
        )
        assert job_res.status_code == 201, f"Job creation failed for {slug}: {job_res.text}"
        job_id = job_res.json()["job_id"]

        dl = client.get(f"/api/v1/jobs/{job_id}/download")
        assert dl.status_code == 200, f"Download failed for {slug}: {dl.text}"
        assert dl.headers["content-type"].startswith(expected_mime)
        assert dl.content.startswith(expected_magic), f"Unexpected magic for {slug}"


def test_html_to_pdf_direct_markup_job(client):
    job_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "html-to-pdf",
            "original_name": "pasted.html",
            "html_content": "<h1>Direct HTML</h1><p>Generated without file upload.</p>",
        },
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["job_id"]

    dl = client.get(f"/api/v1/jobs/{job_id}/download")
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-")


def test_upload_rejects_forged_docx_signature(client):
    up = client.post(
        "/api/v1/uploads",
        files={"file": ("fake.docx", io.BytesIO(b"not a real zip or docx"), "application/octet-stream")},
        data={"tool_slug": "word-to-pdf"},
    )
    assert up.status_code == 400
    assert up.json()["detail"]["error"]["code"] == "INVALID_FILE_SIGNATURE"

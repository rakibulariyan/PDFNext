import io
import zipfile
from PIL import Image, ImageDraw
import pdfplumber
import pypdf
from docx import Document as DocxDocument
from docx.enum.section import WD_ORIENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from app.services.conversion_engines import word_to_pdf


def _make_logo_stream() -> io.BytesIO:
    img = Image.new("RGB", (140, 50), color=(37, 99, 235))
    draw = ImageDraw.Draw(img)
    draw.text((20, 18), "PDFFLOW", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _add_hyperlink(paragraph, text: str, url: str) -> None:
    part = paragraph.part
    r_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    new_run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    new_run.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    new_run.append(t)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def _create_rich_docx_bytes() -> bytes:
    doc = DocxDocument()
    sec = doc.sections[0]
    sec.header.paragraphs[0].text = "CONFIDENTIAL REPORT HEADER"
    sec.footer.paragraphs[0].text = "Footer Page Info"

    h = doc.add_heading("Executive Summary 2026", level=1)
    h.runs[0].font.color.rgb = RGBColor(37, 99, 235)

    p = doc.add_paragraph("This report includes embedded graphics, tables, and a link: ")
    _add_hyperlink(p, "PDFFlow Portal", "https://pdfflow.com")

    doc.add_picture(_make_logo_stream(), width=Inches(1.6))

    tbl = doc.add_table(rows=3, cols=3)
    tbl.style = "Table Grid"
    tbl.cell(0, 0).text = "Item"
    tbl.cell(0, 1).text = "Qty"
    tbl.cell(0, 2).text = "Amount"
    tbl.cell(1, 0).text = "Enterprise Plan"
    tbl.cell(1, 1).text = "2"
    tbl.cell(1, 2).text = "$398.00"
    tbl.cell(2, 0).merge(tbl.cell(2, 1))
    tbl.cell(2, 0).text = "Total Due"
    tbl.cell(2, 2).text = "$398.00"

    doc.add_page_break()
    sec2 = doc.add_section()
    sec2.orientation = WD_ORIENT.LANDSCAPE
    sec2.page_width = Inches(11.0)
    sec2.page_height = Inches(8.5)
    doc.add_paragraph("Landscape Appendix Section")

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_word_to_pdf_rich_formatting_and_selectable_text(tmp_path):
    inp = tmp_path / "rich_report.docx"
    out = tmp_path / "rich_report.pdf"
    inp.write_bytes(_create_rich_docx_bytes())

    size = word_to_pdf(str(inp), str(out))
    assert size > 0

    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) >= 2

    with pdfplumber.open(str(out)) as pdf:
        p1_text = pdf.pages[0].extract_text() or ""
        assert "Executive Summary 2026" in p1_text
        assert "Enterprise Plan" in p1_text
        assert "$398.00" in p1_text
        assert "CONFIDENTIAL REPORT HEADER" in p1_text
        assert len(pdf.pages[0].images) >= 1

        last_page = pdf.pages[-1]
        assert "Landscape Appendix Section" in (last_page.extract_text() or "")
        assert last_page.width > last_page.height


def test_word_to_pdf_multi_file_batch_and_zip_api(client):
    doc1 = DocxDocument()
    doc1.add_paragraph("First Word Document")
    b1 = io.BytesIO()
    doc1.save(b1)

    doc2 = DocxDocument()
    doc2.add_paragraph("Second Word Document")
    b2 = io.BytesIO()
    doc2.save(b2)

    job_ids = []
    for fname, data in [("memo.docx", b1.getvalue()), ("memo.docx", b2.getvalue())]:
        up = client.post(
            "/api/v1/uploads",
            files={"file": (fname, io.BytesIO(data), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"tool_slug": "word-to-pdf"},
        )
        assert up.status_code == 200
        up_data = up.json()

        jr = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "word-to-pdf",
                "storage_path": up_data["storage_path"],
                "original_name": fname,
                "size_bytes": up_data["size_bytes"],
            },
        )
        assert jr.status_code == 201
        jid = jr.json()["job_id"]
        job_ids.append(jid)

        dl = client.get(f"/api/v1/jobs/{jid}/download")
        assert dl.status_code == 200
        assert dl.content.startswith(b"%PDF-")

    zip_res = client.post("/api/v1/jobs/batch-zip", json={"job_ids": job_ids})
    assert zip_res.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
        names = zf.namelist()
        assert len(names) == 2
        assert "memo.pdf" in names
        assert "memo (2).pdf" in names
        for name in names:
            assert zf.read(name).startswith(b"%PDF-")

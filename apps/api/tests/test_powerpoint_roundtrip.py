import io
import zipfile
from PIL import Image, ImageDraw
import pdfplumber
import pypdf
from pptx import Presentation
from pptx.util import Inches
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Table, TableStyle

from app.services.conversion_engines import pdf_to_powerpoint, powerpoint_to_pdf


def _make_logo_buf() -> io.BytesIO:
    img = Image.new("RGB", (140, 50), color=(234, 88, 12))
    draw = ImageDraw.Draw(img)
    draw.text((16, 18), "SLIDE", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return buf


def _make_rich_pptx_bytes() -> bytes:
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    s1 = prs.slides.add_slide(prs.slide_layouts[1])
    s1.shapes.title.text = "Q4 Product Roadmap"
    s1.placeholders[1].text = "Key Milestones\nPerformance & Reliability"
    s1.shapes.add_picture(_make_logo_buf(), Inches(9.5), Inches(0.5), width=Inches(2.2))

    s2 = prs.slides.add_slide(prs.slide_layouts[5])
    s2.shapes.title.text = "Metrics Summary"
    tbl = s2.shapes.add_table(2, 2, Inches(1.0), Inches(1.8), Inches(8.0), Inches(2.0)).table
    tbl.cell(0, 0).text = "Metric"
    tbl.cell(0, 1).text = "Target"
    tbl.cell(1, 0).text = "Latency"
    tbl.cell(1, 1).text = "< 150ms"

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def _make_rich_pdf_bytes() -> bytes:
    buf = io.BytesIO()
    w, h = landscape(A4)
    c = rl_canvas.Canvas(buf, pagesize=(w, h))
    c.setFont("Helvetica-Bold", 18)
    c.drawString(54, h - 60, "Editable Slide Reconstruction")
    c.setFont("Helvetica", 11)
    c.drawString(54, h - 90, "Editable paragraph text block on slide.")
    c.drawImage(ImageReader(_make_logo_buf()), 54, h - 165, width=140, height=50)

    tbl = Table([["Col A", "Col B"], ["Val 1", "Val 2"]], colWidths=[120, 120])
    tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.75, colors.black)]))
    tbl.wrapOn(c, 300, 100)
    tbl.drawOn(c, 54, h - 250)
    c.showPage()
    c.save()
    return buf.getvalue()


def test_powerpoint_to_pdf_preserves_slides_and_selectable_text(tmp_path):
    inp = tmp_path / "deck.pptx"
    out = tmp_path / "deck.pdf"
    inp.write_bytes(_make_rich_pptx_bytes())

    size = powerpoint_to_pdf(str(inp), str(out))
    assert size > 0

    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) == 2

    with pdfplumber.open(str(out)) as pdf:
        assert "Q4 Product Roadmap" in (pdf.pages[0].extract_text() or "")
        assert "Metrics Summary" in (pdf.pages[1].extract_text() or "")
        assert "Latency" in (pdf.pages[1].extract_text() or "")
        assert pdf.pages[0].width > pdf.pages[0].height


def test_pdf_to_powerpoint_editable_hybrid_and_visual_modes(tmp_path):
    inp = tmp_path / "source.pdf"
    inp.write_bytes(_make_rich_pdf_bytes())

    # 1. Editable Hybrid Mode
    out_edit = tmp_path / "editable.pptx"
    size_edit = pdf_to_powerpoint(str(inp), str(out_edit), mode="editable")
    assert size_edit > 0

    prs_edit = Presentation(str(out_edit))
    assert len(prs_edit.slides) == 1
    slide = prs_edit.slides[0]
    assert prs_edit.slide_width > prs_edit.slide_height

    text_boxes = [s for s in slide.shapes if s.has_text_frame]
    tables = [s for s in slide.shapes if s.has_table]
    pictures = [s for s in slide.shapes if s.shape_type == 13]

    assert len(text_boxes) >= 2
    assert len(tables) == 1
    assert len(pictures) >= 1
    all_tb_text = " ".join(s.text_frame.text for s in text_boxes)
    assert "Editable Slide Reconstruction" in all_tb_text
    assert "Val 1" in tables[0].table.cell(1, 0).text

    # 2. Visual Fidelity Mode
    out_vis = tmp_path / "visual.pptx"
    size_vis = pdf_to_powerpoint(str(inp), str(out_vis), mode="visual")
    assert size_vis > 0
    prs_vis = Presentation(str(out_vis))
    assert len(prs_vis.slides) == 1
    assert "Editable Slide Reconstruction" in prs_vis.slides[0].notes_slide.notes_text_frame.text


def test_powerpoint_and_pdf_batch_zip_api(client):
    pptx_bytes = _make_rich_pptx_bytes()
    job_ids = []
    for fname in ("deck.pptx", "deck.pptx"):
        up = client.post(
            "/api/v1/uploads",
            files={"file": (fname, io.BytesIO(pptx_bytes), "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
            data={"tool_slug": "powerpoint-to-pdf"},
        )
        assert up.status_code == 200
        jr = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "powerpoint-to-pdf",
                "storage_path": up.json()["storage_path"],
                "original_name": fname,
                "size_bytes": up.json()["size_bytes"],
            },
        )
        assert jr.status_code == 201
        job_ids.append(jr.json()["job_id"])

    zres = client.post("/api/v1/jobs/batch-zip", json={"job_ids": job_ids})
    assert zres.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zres.content), "r") as zf:
        assert sorted(zf.namelist()) == ["deck (2).pdf", "deck.pdf"]

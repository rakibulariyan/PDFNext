import io
import zipfile
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw
from docx import Document as DocxDocument
from docx.enum.text import WD_ALIGN_PARAGRAPH
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet

from app.services.conversion_engines import pdf_to_word


def _make_logo_png_bytes() -> bytes:
    img = Image.new("RGB", (180, 60), color=(37, 99, 235))
    draw = ImageDraw.Draw(img)
    draw.rectangle([8, 8, 172, 52], outline=(255, 255, 255), width=2)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_pdf_to_word_typography_colors_and_alignment(tmp_path):
    pdf_path = tmp_path / "styled.pdf"
    docx_path = tmp_path / "styled.docx"

    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 20)
    c.setFillColorRGB(0.145, 0.388, 0.922)  # #2563EB
    c.drawCentredString(w / 2.0, h - 72, "Centered Blue Title")

    c.setFont("Helvetica", 11)
    c.setFillColorRGB(0.05, 0.05, 0.05)
    c.drawString(72, h - 110, "Left-aligned body paragraph with normal weight.")

    c.setFont("Helvetica-Oblique", 11)
    c.drawString(72, h - 135, "Italicized emphasis line.")
    c.showPage()
    c.save()

    size = pdf_to_word(str(pdf_path), str(docx_path))
    assert size > 0

    doc = DocxDocument(str(docx_path))
    non_empty = [p for p in doc.paragraphs if p.text.strip()]
    assert len(non_empty) >= 3

    title_p = non_empty[0]
    assert "Centered Blue Title" in title_p.text
    assert title_p.alignment == WD_ALIGN_PARAGRAPH.CENTER
    assert any(r.bold for r in title_p.runs)
    assert any(r.font.color.rgb is not None for r in title_p.runs)

    italic_p = [p for p in non_empty if "Italicized emphasis" in p.text][0]
    assert any(r.italic for r in italic_p.runs)


def test_pdf_to_word_preserves_embedded_images_and_logos(tmp_path):
    pdf_path = tmp_path / "with_logo.pdf"
    docx_path = tmp_path / "with_logo.docx"

    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 16)
    c.drawString(72, h - 72, "Company Brand Brief")
    c.drawImage(ImageReader(io.BytesIO(_make_logo_png_bytes())), 72, h - 160, width=180, height=60)
    c.setFont("Helvetica", 11)
    c.drawString(72, h - 200, "Text below the embedded logo.")
    c.showPage()
    c.save()

    pdf_to_word(str(pdf_path), str(docx_path))
    doc = DocxDocument(str(docx_path))
    assert len(doc.inline_shapes) >= 1
    full_text = "\n".join(p.text for p in doc.paragraphs)
    assert "Company Brand Brief" in full_text
    assert "Text below the embedded logo." in full_text


def test_pdf_to_word_table_no_duplication(tmp_path):
    pdf_path = tmp_path / "table_doc.pdf"
    docx_path = tmp_path / "table_doc.docx"

    styles = getSampleStyleSheet()
    doc_pdf = SimpleDocTemplate(str(pdf_path), pagesize=A4)
    tbl = Table(
        [
            ["SKU", "Product", "Price"],
            ["A101", "Pro License", "999"],
            ["B202", "Team Pack", "2499"],
        ]
    )
    tbl.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 1, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
            ]
        )
    )
    doc_pdf.build([Paragraph("Pricing Schedule", styles["Heading1"]), tbl])

    pdf_to_word(str(pdf_path), str(docx_path))
    doc = DocxDocument(str(docx_path))

    # Table exists with exact dimensions
    assert len(doc.tables) == 1
    wtbl = doc.tables[0]
    assert len(wtbl.rows) == 3
    assert len(wtbl.columns) == 3
    assert wtbl.cell(0, 0).text == "SKU"
    assert wtbl.cell(1, 1).text == "Pro License"

    # Body paragraphs should NOT duplicate table cell values
    body_text = "\n".join(p.text for p in doc.paragraphs)
    assert "Pricing Schedule" in body_text
    assert "Pro License" not in body_text


def test_pdf_to_word_multicolumn_layout(tmp_path):
    pdf_path = tmp_path / "two_col.pdf"
    docx_path = tmp_path / "two_col.docx"

    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    _, h = A4
    c.setFont("Helvetica-Bold", 14)
    c.drawString(54, h - 60, "Newsletter Issue 4")

    c.setFont("Helvetica", 10.5)
    c.drawString(54, h - 100, "Left column line one.")
    c.drawString(54, h - 116, "Left column line two.")
    c.drawString(320, h - 100, "Right column line one.")
    c.drawString(320, h - 116, "Right column line two.")
    c.showPage()
    c.save()

    pdf_to_word(str(pdf_path), str(docx_path))
    doc = DocxDocument(str(docx_path))

    # Two-column layout reconstructed via 2-column borderless table
    assert len(doc.tables) >= 1
    col_tbl = doc.tables[0]
    assert len(col_tbl.columns) == 2
    assert "Left column line one." in col_tbl.cell(0, 0).text
    assert "Right column line one." in col_tbl.cell(0, 1).text


def test_pdf_to_word_headers_footers_and_landscape(tmp_path):
    pdf_path = tmp_path / "multi_hf.pdf"
    docx_path = tmp_path / "multi_hf.docx"

    c = rl_canvas.Canvas(str(pdf_path), pagesize=landscape(A4))
    w, h = landscape(A4)
    for page_num in (1, 2):
        c.setFont("Helvetica", 9)
        c.drawString(54, h - 30, "ACME CORP CONFIDENTIAL")
        c.setFont("Helvetica", 12)
        c.drawString(54, h - 120, f"Main body content on page {page_num}.")
        c.setFont("Helvetica", 9)
        c.drawString(54, 24, f"Page {page_num} of 2")
        c.showPage()
    c.save()

    pdf_to_word(str(pdf_path), str(docx_path))
    doc = DocxDocument(str(docx_path))
    assert len(doc.sections) == 2
    assert doc.sections[0].page_width > doc.sections[0].page_height
    assert "ACME CORP CONFIDENTIAL" in doc.sections[0].header.paragraphs[0].text
    assert "Page 1 of 2" in doc.sections[0].footer.paragraphs[0].text


def test_pdf_to_word_scanned_image_only_pdf(tmp_path):
    pdf_path = tmp_path / "scanned.pdf"
    docx_path = tmp_path / "scanned.docx"

    # Create a pure image-only PDF (0 selectable text characters)
    img = Image.new("RGB", (600, 800), color=(250, 250, 250))
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 40, 560, 760], outline=(30, 41, 59), width=4)
    draw.text((80, 100), "SCANNED RECEIPT #4021", fill=(15, 23, 42))
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_buf.seek(0)

    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    w, h = A4
    c.drawImage(ImageReader(img_buf), 0, 0, width=w, height=h)
    c.showPage()
    c.save()

    pdf_to_word(str(pdf_path), str(docx_path))
    doc = DocxDocument(str(docx_path))
    # Preserves original scanned page image instead of outputting a blank DOCX
    assert len(doc.inline_shapes) == 1


def _assert_valid_ooxml_docx(docx_path):
    """Verifies DOCX is a valid OOXML archive with well-formed XML and zero macros."""
    with zipfile.ZipFile(str(docx_path), "r") as zf:
        names = set(zf.namelist())
        assert "[Content_Types].xml" in names
        assert "word/document.xml" in names
        assert "word/styles.xml" in names
        assert "word/vbaProject.bin" not in names
        for xml_name in ("[Content_Types].xml", "word/document.xml", "word/styles.xml"):
            ET.fromstring(zf.read(xml_name))


def test_pdf_to_word_side_by_side_logo_divider_callout_and_financial_table(tmp_path):
    pdf_path = tmp_path / "financial_invoice.pdf"
    docx_path = tmp_path / "financial_invoice.docx"

    c = rl_canvas.Canvas(str(pdf_path), pagesize=A4)
    w, h = A4

    # 1. Side-by-side Logo (left) + Company Title (right)
    c.drawImage(ImageReader(io.BytesIO(_make_logo_png_bytes())), 48, h - 90, width=120, height=40)
    c.setFont("Helvetica-Bold", 16)
    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.drawString(200, h - 72, "ACME FINANCIAL STATEMENT")

    # 2. Horizontal divider line
    c.setStrokeColorRGB(0.145, 0.388, 0.922)
    c.setLineWidth(1.5)
    c.line(48, h - 105, w - 48, h - 105)

    # 3. Shaded callout/form box containing text
    c.setFillColorRGB(0.93, 0.96, 1.0)
    c.setStrokeColorRGB(0.75, 0.85, 0.98)
    c.rect(48, h - 165, w - 96, 44, stroke=1, fill=1)
    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.setFont("Helvetica-Bold", 10.5)
    c.drawString(60, h - 140, "Account Holder: Rakibul Ariyan   |   Statement Period: Nov 2026")

    # 4. Financial table with unequal column widths
    tbl = Table(
        [
            ["Line Item Description", "Qty", "Amount"],
            ["Cloud Compute Node", "2", "$120.00"],
            ["Managed Database", "1", "$85.00"],
        ],
        colWidths=[280, 70, 110],
    )
    tbl.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.75, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )
    tbl.wrapOn(c, w - 96, 200)
    tbl.drawOn(c, 48, h - 270)

    c.showPage()
    c.save()

    size = pdf_to_word(str(pdf_path), str(docx_path))
    assert size > 0
    _assert_valid_ooxml_docx(docx_path)

    doc = DocxDocument(str(docx_path))
    # Logo preserved
    assert len(doc.inline_shapes) >= 1
    # Tables: row_pair (logo + title), callout box (1x1), and financial table (3x3)
    assert len(doc.tables) >= 3

    fin_tbl = doc.tables[-1]
    assert len(fin_tbl.rows) == 3
    assert len(fin_tbl.columns) == 3
    # First column must be wider than second column (proportional widths preserved!)
    assert fin_tbl.columns[0].width > fin_tbl.columns[1].width
    assert "Cloud Compute Node" in fin_tbl.cell(1, 0).text
    assert "$120.00" in fin_tbl.cell(1, 2).text


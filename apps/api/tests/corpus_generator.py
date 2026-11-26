"""
Reusable 10-document PDF test corpus generator for visual fidelity regression testing.
"""

import io
import os
from pathlib import Path
from typing import Dict

from PIL import Image, ImageDraw
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def _make_logo_bytes(color=(37, 99, 235), w=180, h=60, label="ACME") -> bytes:
    img = Image.new("RGB", (w, h), color=color)
    draw = ImageDraw.Draw(img)
    draw.rectangle([6, 6, w - 7, h - 7], outline=(255, 255, 255), width=2)
    draw.text((16, h // 2 - 6), label, fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def generate_test_corpus(output_dir: Path) -> Dict[str, Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    corpus: Dict[str, Path] = {}
    styles = getSampleStyleSheet()

    # 1. Simple text document
    p1 = output_dir / "01_simple_text.pdf"
    c = rl_canvas.Canvas(str(p1), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 18)
    c.drawString(54, h - 60, "Quarterly Engineering Update")
    c.setFont("Helvetica", 11)
    c.drawString(54, h - 92, "This document summarizes key reliability milestones achieved during Q4.")
    c.drawString(54, h - 110, "All background workers operated within target memory and latency thresholds.")
    c.setFont("Helvetica-Bold", 13)
    c.drawString(54, h - 145, "Highlights")
    c.setFont("Helvetica", 11)
    c.drawString(72, h - 168, "- Reduced average job latency by 28 percent.")
    c.drawString(72, h - 186, "- Eliminated duplicate table text extraction.")
    c.showPage()
    c.save()
    corpus["simple_text"] = p1

    # 2. Financial statement
    p2 = output_dir / "02_financial_statement.pdf"
    doc2 = SimpleDocTemplate(str(p2), pagesize=A4, leftMargin=48, rightMargin=48, topMargin=48, bottomMargin=48)
    tbl2 = Table(
        [
            ["Account Category", "Q3 (INR)", "Q4 (INR)", "Change"],
            ["Subscription Revenue", "420,000", "585,000", "+39.3%"],
            ["Infrastructure Hosting", "48,000", "52,000", "+8.3%"],
            ["Net Operating Margin", "372,000", "533,000", "+43.3%"],
        ],
        colWidths=[220, 90, 90, 80],
    )
    tbl2.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.75, colors.HexColor("#94A3B8")),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
            ]
        )
    )
    doc2.build([Paragraph("Annual Financial Statement 2026", styles["Heading1"]), Spacer(1, 12), tbl2])
    corpus["financial_statement"] = p2

    # 3. Invoice
    p3 = output_dir / "03_invoice.pdf"
    c = rl_canvas.Canvas(str(p3), pagesize=A4)
    w, h = A4
    c.drawImage(ImageReader(io.BytesIO(_make_logo_bytes(label="PDFFLOW"))), 48, h - 88, width=120, height=40)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(200, h - 70, "INVOICE #INV-2026-104")
    c.setStrokeColorRGB(0.145, 0.388, 0.922)
    c.setLineWidth(1.5)
    c.line(48, h - 104, w - 48, h - 104)
    c.setFillColorRGB(0.94, 0.97, 1.0)
    c.setStrokeColorRGB(0.75, 0.85, 0.98)
    c.rect(48, h - 160, w - 96, 40, stroke=1, fill=1)
    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.setFont("Helvetica-Bold", 10.5)
    c.drawString(60, h - 138, "Bill To: BarakWebsoft Technologies   |   Due Date: Dec 15, 2026")
    inv_tbl = Table(
        [
            ["Service Description", "Qty", "Unit Price", "Total"],
            ["PDFFlow Pro Annual Plan", "1", "$199.00", "$199.00"],
            ["Dedicated Support Add-on", "2", "$49.00", "$98.00"],
        ],
        colWidths=[240, 50, 90, 90],
    )
    inv_tbl.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.75, colors.grey),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )
    inv_tbl.wrapOn(c, w - 96, 200)
    inv_tbl.drawOn(c, 48, h - 255)
    c.showPage()
    c.save()
    corpus["invoice"] = p3

    # 4. Official form
    p4 = output_dir / "04_official_form.pdf"
    c = rl_canvas.Canvas(str(p4), pagesize=LETTER)
    w, h = LETTER
    c.setFont("Helvetica-Bold", 16)
    c.drawCentredString(w / 2.0, h - 54, "APPLICATION FOR DOCUMENT PROCESSING")
    c.setStrokeColorRGB(0.2, 0.2, 0.2)
    c.rect(48, h - 130, w - 96, 44, stroke=1, fill=0)
    c.setFont("Helvetica", 10.5)
    c.drawString(60, h - 105, "Applicant Full Name: __________________________________")
    c.rect(48, h - 190, w - 96, 44, stroke=1, fill=0)
    c.drawString(60, h - 165, "Department / Organization: _____________________________")
    c.drawString(48, h - 240, "Signature: ________________________    Date: ____________")
    c.showPage()
    c.save()
    corpus["official_form"] = p4

    # 5. Logos and images
    p5 = output_dir / "05_logos_and_images.pdf"
    c = rl_canvas.Canvas(str(p5), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 15)
    c.drawString(54, h - 54, "Brand Visual Assets")
    c.drawImage(ImageReader(io.BytesIO(_make_logo_bytes((37, 99, 235), 160, 60, "LOGO 1"))), 54, h - 140, width=160, height=60)
    c.drawImage(ImageReader(io.BytesIO(_make_logo_bytes((16, 163, 74), 160, 60, "LOGO 2"))), 54, h - 240, width=160, height=60)
    c.setFont("Helvetica", 11)
    c.drawString(54, h - 275, "Primary and secondary brand marks shown above.")
    c.showPage()
    c.save()
    corpus["logos_and_images"] = p5

    # 6. Multi-column document
    p6 = output_dir / "06_multicolumn.pdf"
    c = rl_canvas.Canvas(str(p6), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 16)
    c.drawString(54, h - 54, "Monthly Technical Digest")
    c.setFont("Helvetica", 10.5)
    c.drawString(54, h - 95, "Column 1: Browser-first PDF tools")
    c.drawString(54, h - 112, "run locally in client memory.")
    c.drawString(320, h - 95, "Column 2: Server workers handle")
    c.drawString(320, h - 112, "heavy document conversions.")
    c.showPage()
    c.save()
    corpus["multicolumn"] = p6

    # 7. Complex tables
    p7 = output_dir / "07_complex_tables.pdf"
    doc7 = SimpleDocTemplate(str(p7), pagesize=A4, leftMargin=42, rightMargin=42, topMargin=42, bottomMargin=42)
    tbl7 = Table(
        [
            ["ID", "Module Name", "Owner", "Status", "Notes"],
            ["01", "PDF-to-Word Engine", "Backend", "Active", "Layout-aware reconstruction"],
            ["02", "Repair PDF", "Backend", "Active", "Multi-stage xref recovery"],
            ["03", "OCR PDF", "Web", "Active", "Tesseract.js WASM worker"],
            ["04", "Compress PDF", "Backend", "Active", "Ghostscript presets"],
        ],
        colWidths=[35, 130, 75, 65, 185],
    )
    tbl7.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.6, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#DBEAFE")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )
    doc7.build([Paragraph("System Module Matrix", styles["Heading2"]), Spacer(1, 10), tbl7])
    corpus["complex_tables"] = p7

    # 8. Scanned document (image-only)
    p8 = output_dir / "08_scanned_document.pdf"
    scan_img = Image.new("RGB", (600, 800), color=(248, 250, 252))
    draw = ImageDraw.Draw(scan_img)
    draw.rectangle([30, 30, 570, 770], outline=(30, 41, 59), width=3)
    draw.text((60, 80), "SCANNED DOCUMENT ARCHIVE #884", fill=(15, 23, 42))
    draw.text((60, 120), "This page has zero selectable text objects.", fill=(51, 65, 85))
    scan_buf = io.BytesIO()
    scan_img.save(scan_buf, format="PNG")
    scan_buf.seek(0)
    c = rl_canvas.Canvas(str(p8), pagesize=A4)
    c.drawImage(ImageReader(scan_buf), 0, 0, width=A4[0], height=A4[1])
    c.showPage()
    c.save()
    corpus["scanned_document"] = p8

    # 9. Mixed text and images
    p9 = output_dir / "09_mixed_text_and_images.pdf"
    c = rl_canvas.Canvas(str(p9), pagesize=A4)
    w, h = A4
    c.setFont("Helvetica-Bold", 15)
    c.drawString(54, h - 54, "Product Architecture Overview")
    c.setFont("Helvetica", 11)
    c.drawString(54, h - 84, "Below is a diagram block followed by summary notes.")
    c.drawImage(ImageReader(io.BytesIO(_make_logo_bytes((124, 58, 237), 240, 80, "DIAGRAM"))), 54, h - 185, width=240, height=80)
    c.drawString(54, h - 220, "Summary: Temporary files are auto-purged after 60 minutes.")
    c.showPage()
    c.save()
    corpus["mixed_text_and_images"] = p9

    # 10. Landscape multi-page with headers and footers
    p10 = output_dir / "10_landscape_multipage.pdf"
    c = rl_canvas.Canvas(str(p10), pagesize=landscape(A4))
    w, h = landscape(A4)
    for idx in (1, 2):
        c.setFont("Helvetica", 9)
        c.drawString(54, h - 28, "PDFFLOW ENTERPRISE REPORT")
        c.setFont("Helvetica-Bold", 14)
        c.drawString(54, h - 100, f"Section {idx}: Operational Summary")
        c.setFont("Helvetica", 11)
        c.drawString(54, h - 125, f"Landscape content block on page {idx}.")
        c.setFont("Helvetica", 9)
        c.drawString(54, 24, f"Page {idx} of 2")
        c.showPage()
    c.save()
    corpus["landscape_multipage"] = p10

    return corpus

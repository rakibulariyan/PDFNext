import io
import zipfile
from datetime import date
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
import pypdf
import pdfplumber
import pytest
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Paragraph, SimpleDocTemplate, Table, TableStyle

from app.services.conversion_engines import excel_to_pdf, pdf_to_excel
from app.services.pdf_engines import PasswordRequiredError, PdfEngineError


def _create_rich_xlsx(path) -> None:
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Financials"
    ws1["A1"] = "Q4 Financial Summary"
    ws1.merge_cells("A1:D1")
    ws1["A1"].font = Font(bold=True, size=14, color="FFFFFF")
    ws1["A1"].fill = PatternFill("solid", fgColor="1D4ED8")
    ws1["A1"].alignment = Alignment(horizontal="center")

    headers = ["Category", "Amount", "Share", "Date"]
    for idx, h in enumerate(headers, start=1):
        c = ws1.cell(row=2, column=idx, value=h)
        c.font = Font(bold=True)
        c.fill = PatternFill("solid", fgColor="ECFDF5")

    ws1.append(["Cloud Infra", 12500.50, 0.425, date(2026, 11, 1)])
    ws1["B3"].number_format = "$#,##0.00"
    ws1["C3"].number_format = "0.0%"

    ws1.append(["Hidden Secret Row", 999, 0.1, date(2026, 11, 2)])
    ws1.row_dimensions[4].hidden = True

    ws2 = wb.create_sheet(title="Notes")
    ws2["A1"] = "Internal Notes Sheet"

    wb.save(path)


def test_excel_to_pdf_rich_formatting_hidden_rows_and_settings(tmp_path):
    xlsx_path = tmp_path / "financials.xlsx"
    out_pdf = tmp_path / "financials.pdf"
    _create_rich_xlsx(xlsx_path)

    size = excel_to_pdf(
        str(xlsx_path),
        str(out_pdf),
        excel_settings={
            "sheet_scope": "selected",
            "selected_sheets": "Financials",
            "orientation": "landscape",
            "page_size": "A3",
            "gridlines": "on",
            "repeat_header": True,
        },
    )
    assert size > 0
    reader = pypdf.PdfReader(str(out_pdf))
    assert len(reader.pages) >= 1
    assert float(reader.pages[0].mediabox.width) > float(reader.pages[0].mediabox.height)

    with pdfplumber.open(str(out_pdf)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "Q4 Financial Summary" in text
    assert "$12,500.50" in text
    assert "42.5%" in text
    assert "Hidden Secret Row" not in text
    assert "Internal Notes Sheet" not in text


def test_excel_to_pdf_rupee_unicode_symbol_preserved(tmp_path):
    xlsx_path = tmp_path / "rupee.xlsx"
    out_pdf = tmp_path / "rupee.pdf"
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Price List"
    ws.append(["Test Name", "Price (₹)"])
    ws.append(["A/G Ratio", 150.0])
    ws["B2"].number_format = "₹#,##0.00"
    wb.save(xlsx_path)

    size = excel_to_pdf(str(xlsx_path), str(out_pdf))
    assert size > 0
    with pdfplumber.open(str(out_pdf)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "₹" in text
    assert "₹150.00" in text


def test_excel_to_pdf_csv_and_encrypted_rejection(tmp_path):
    csv_path = tmp_path / "sales.csv"
    csv_path.write_text("Region,Revenue,Growth\nAPAC,$4500.00,18.5%\nEMEA,$3200.00,12.0%\n", encoding="utf-8")
    out_pdf = tmp_path / "sales.pdf"

    size = excel_to_pdf(str(csv_path), str(out_pdf))
    assert size > 0
    with pdfplumber.open(str(out_pdf)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "APAC" in text
    assert "EMEA" in text

    enc_xlsx = tmp_path / "encrypted.xlsx"
    enc_xlsx.write_bytes(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 64)
    with pytest.raises(PasswordRequiredError):
        excel_to_pdf(str(enc_xlsx), str(tmp_path / "enc.pdf"))


def test_pdf_to_excel_bordered_borderless_and_typed_cells(tmp_path):
    # 1. Bordered multi-table PDF
    bordered_pdf = tmp_path / "invoice.pdf"
    styles = getSampleStyleSheet()
    doc = SimpleDocTemplate(str(bordered_pdf), pagesize=A4)
    t1 = Table(
        [
            ["Item", "Qty", "Total", "Margin", "Date"],
            ["Enterprise Plan", "2", "$1,250.00", "24.5%", "2026-11-27"],
            ["Support Add-on", "1", "$300.00", "50%", "2026-11-27"],
        ]
    )
    t1.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    doc.build([Paragraph("Invoice #INV-101", styles["Heading1"]), t1])

    out_xlsx = tmp_path / "invoice.xlsx"
    size = pdf_to_excel(str(bordered_pdf), str(out_xlsx), excel_settings={"sheet_mode": "per_table"})
    assert size > 0

    wb = openpyxl.load_workbook(str(out_xlsx), data_only=False)
    assert len(wb.sheetnames) >= 1
    ws = wb.active
    assert ws["A1"].value == "Item"
    assert ws["B2"].value == 2
    assert isinstance(ws["C2"].value, (int, float))
    assert float(ws["C2"].value) == 1250.0
    assert "$" in ws["C2"].number_format
    assert isinstance(ws["D2"].value, float)
    assert abs(ws["D2"].value - 0.245) < 1e-6
    assert "%" in ws["D2"].number_format

    # 2. Borderless financial table (positioned text without grid lines)
    borderless_pdf = tmp_path / "statement.pdf"
    c = rl_canvas.Canvas(str(borderless_pdf), pagesize=A4)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(50, 760, "Account")
    c.drawString(240, 760, "Q1")
    c.drawString(360, 760, "Q2")
    c.setFont("Helvetica", 10)
    c.drawString(50, 735, "Operating Revenue")
    c.drawString(240, 735, "$10,500")
    c.drawString(360, 735, "$12,800")
    c.drawString(50, 715, "Net Margin")
    c.drawString(240, 715, "19.2%")
    c.drawString(360, 715, "21.4%")
    c.save()

    out_borderless_xlsx = tmp_path / "statement.xlsx"
    pdf_to_excel(str(borderless_pdf), str(out_borderless_xlsx))
    wb2 = openpyxl.load_workbook(str(out_borderless_xlsx))
    ws2 = wb2.active
    # Ensure multi-column reconstruction occurred (not all dumped into column A)
    assert ws2.max_column >= 3
    assert ws2["B2"].value == 10500
    assert ws2["C2"].value == 12800


def test_pdf_to_excel_scanned_pdf_and_encrypted_rejection(tmp_path):
    # Blank/image-only PDF without selectable text
    img_pdf = tmp_path / "scanned_empty.pdf"
    writer = pypdf.PdfWriter()
    writer.add_blank_page(width=400, height=400)
    with open(img_pdf, "wb") as fh:
        writer.write(fh)

    out_xlsx = tmp_path / "scanned.xlsx"
    size = pdf_to_excel(str(img_pdf), str(out_xlsx))
    assert size > 0
    wb = openpyxl.load_workbook(str(out_xlsx))
    assert "Extraction_Notes" in wb.sheetnames

    # Encrypted PDF check
    enc_pdf = tmp_path / "locked.pdf"
    w = pypdf.PdfWriter()
    w.add_blank_page(width=200, height=200)
    w.encrypt("secret")
    with open(enc_pdf, "wb") as fh:
        w.write(fh)
    with pytest.raises(PasswordRequiredError):
        pdf_to_excel(str(enc_pdf), str(tmp_path / "locked.xlsx"))


def test_excel_and_pdf_multi_file_batch_api_and_zip(client, tmp_path):
    # 1. Excel-to-PDF batch (XLSX + CSV)
    xl1 = tmp_path / "b1.xlsx"
    _create_rich_xlsx(xl1)
    csv_bytes = b"Name,Score\nAlice,95\nBob,88\n"

    excel_job_ids = []
    for fname, content, mime in [
        ("b1.xlsx", xl1.read_bytes(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        ("b2.csv", csv_bytes, "text/csv"),
    ]:
        up = client.post("/api/v1/uploads", files={"file": (fname, content, mime)}, data={"tool_slug": "excel-to-pdf"})
        assert up.status_code == 200, up.text
        u = up.json()
        jr = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "excel-to-pdf",
                "storage_path": u["storage_path"],
                "original_name": u["original_name"],
                "size_bytes": u["size_bytes"],
                "excel_settings": {"orientation": "landscape", "page_size": "A4"},
            },
        )
        assert jr.status_code == 201, jr.text
        jid = jr.json()["job_id"]
        assert client.get(f"/api/v1/jobs/{jid}").json()["status"] == "completed"
        dl = client.get(f"/api/v1/jobs/{jid}/download")
        assert dl.status_code == 200 and dl.content[:4] == b"%PDF"
        excel_job_ids.append(jid)

    zip_res = client.post("/api/v1/jobs/batch-zip", json={"job_ids": excel_job_ids})
    assert zip_res.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
        assert len(zf.namelist()) == 2
        assert all(n.lower().endswith(".pdf") for n in zf.namelist())

    # 2. PDF-to-Excel batch
    p1 = tmp_path / "p1.pdf"
    doc = SimpleDocTemplate(str(p1), pagesize=A4)
    tbl = Table([["ColA", "ColB"], ["100", "200"]])
    tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    doc.build([tbl])
    p_bytes = p1.read_bytes()

    pdf_job_ids = []
    for fname in ("p1.pdf", "p2.pdf"):
        up = client.post("/api/v1/uploads", files={"file": (fname, p_bytes, "application/pdf")}, data={"tool_slug": "pdf-to-excel"})
        assert up.status_code == 200, up.text
        u = up.json()
        jr = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "pdf-to-excel",
                "storage_path": u["storage_path"],
                "original_name": u["original_name"],
                "size_bytes": u["size_bytes"],
                "excel_settings": {"sheet_mode": "per_table", "ocr_mode": "auto"},
            },
        )
        assert jr.status_code == 201, jr.text
        jid = jr.json()["job_id"]
        assert client.get(f"/api/v1/jobs/{jid}").json()["status"] == "completed"
        dl = client.get(f"/api/v1/jobs/{jid}/download")
        assert dl.status_code == 200 and dl.content[:2] == b"PK"
        pdf_job_ids.append(jid)

    zip_res2 = client.post("/api/v1/jobs/batch-zip", json={"job_ids": pdf_job_ids})
    assert zip_res2.status_code == 200
    with zipfile.ZipFile(io.BytesIO(zip_res2.content), "r") as zf:
        assert len(zf.namelist()) == 2
        assert all(n.lower().endswith(".xlsx") for n in zf.namelist())


def test_excel_page_numbers_margins_and_multipage_table_stitching(tmp_path):
    xlsx_path = tmp_path / "nums.xlsx"
    _create_rich_xlsx(xlsx_path)
    out_pdf = tmp_path / "nums.pdf"

    excel_to_pdf(
        str(xlsx_path),
        str(out_pdf),
        excel_settings={"margin_preset": "narrow", "page_numbers": True},
    )
    with pdfplumber.open(str(out_pdf)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "Page 1" in text

    # Multi-page PDF with identical table header across 2 pages -> stitched into 1 sheet
    from reportlab.platypus import PageBreak

    mp_pdf = tmp_path / "multipage_table.pdf"
    doc = SimpleDocTemplate(str(mp_pdf), pagesize=A4)
    t_p1 = Table([["Account", "Amount"], ["Hosting", "$100.00"], ["Storage", "$50.00"]])
    t_p1.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    t_p2 = Table([["Account", "Amount"], ["Bandwidth", "$75.00"]])
    t_p2.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 1, colors.black)]))
    doc.build([t_p1, PageBreak(), t_p2])

    mp_xlsx = tmp_path / "multipage_table.xlsx"
    pdf_to_excel(str(mp_pdf), str(mp_xlsx), excel_settings={"sheet_mode": "per_table"})
    wb = openpyxl.load_workbook(str(mp_xlsx))
    assert len(wb.sheetnames) == 1
    ws = wb.active
    assert ws.max_row == 4  # 1 header + 3 data rows stitched
    assert ws["A4"].value == "Bandwidth"
    assert float(ws["B4"].value) == 75.0

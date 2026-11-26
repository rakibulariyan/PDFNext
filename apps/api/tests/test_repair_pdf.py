import io
import pypdf
from reportlab.pdfgen import canvas as rl_canvas
from app.services.conversion_engines import repair_pdf
from app.services.pdf_engines import PdfEngineError


def _make_valid_pdf_bytes(text: str = "PDFFlow Repair Test") -> bytes:
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf)
    c.setFont("Helvetica", 14)
    c.drawString(72, 720, text)
    c.showPage()
    c.save()
    return buf.getvalue()


def test_repair_valid_pdf(tmp_path):
    inp = tmp_path / "valid.pdf"
    out = tmp_path / "repaired.pdf"
    inp.write_bytes(_make_valid_pdf_bytes("Valid Page Content"))

    res = repair_pdf(str(inp), str(out))
    assert res["output_size"] > 0
    assert res["recovered_pages"] == 1
    assert res["repair_status"] == "repaired_full"

    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) == 1
    assert "Valid Page Content" in reader.pages[0].extract_text()


def test_repair_damaged_xref_and_missing_eof(tmp_path):
    raw = _make_valid_pdf_bytes("Damaged XRef Content")
    # Truncate xref table, trailer, and %%EOF
    xref_idx = raw.find(b"\nxref")
    if xref_idx == -1:
        xref_idx = raw.find(b"\rxref")
    assert xref_idx > 0
    corrupted = raw[:xref_idx]

    inp = tmp_path / "damaged_xref.pdf"
    out = tmp_path / "repaired_xref.pdf"
    inp.write_bytes(corrupted)

    res = repair_pdf(str(inp), str(out))
    assert res["output_size"] > 0
    assert res["recovered_pages"] == 1
    assert any("%%EOF" in issue or "cross-reference" in issue for issue in res["issues_found"])

    reader = pypdf.PdfReader(str(out))
    assert len(reader.pages) == 1
    assert "Damaged XRef Content" in reader.pages[0].extract_text()


def test_repair_leading_garbage_via_api(client):
    raw = _make_valid_pdf_bytes("Recovered Header Content")
    # Prepend leading garbage bytes before %PDF-
    corrupted = b"GARBAGE_BYTES_12345" + raw

    up = client.post(
        "/api/v1/uploads",
        files={"file": ("corrupt_header.pdf", io.BytesIO(corrupted), "application/pdf")},
        data={"tool_slug": "repair-pdf"},
    )
    assert up.status_code == 200, up.text
    up_data = up.json()

    job_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "repair-pdf",
            "storage_path": up_data["storage_path"],
            "original_name": "corrupt_header.pdf",
            "size_bytes": up_data["size_bytes"],
        },
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["job_id"]

    dl = client.get(f"/api/v1/jobs/{job_id}/download")
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-")
    reader = pypdf.PdfReader(io.BytesIO(dl.content))
    assert len(reader.pages) == 1
    assert "Recovered Header Content" in reader.pages[0].extract_text()


def test_repair_severely_corrupted_pdf_fails_gracefully(tmp_path):
    inp = tmp_path / "severely_corrupt.pdf"
    out = tmp_path / "out.pdf"
    inp.write_bytes(b"%PDF-1.4\ncompletely broken binary garbage \x00\xff\xfe\xfd")

    try:
        repair_pdf(str(inp), str(out))
        assert False, "Expected PdfEngineError for severely corrupted PDF"
    except PdfEngineError as exc:
        assert exc.code == "REPAIR_UNSUCCESSFUL"


def test_repair_invalid_non_pdf_rejected_by_upload(client):
    up = client.post(
        "/api/v1/uploads",
        files={"file": ("not_a_pdf.pdf", io.BytesIO(b"Plain text without PDF header"), "application/pdf")},
        data={"tool_slug": "repair-pdf"},
    )
    assert up.status_code == 400
    assert up.json()["detail"]["error"]["code"] == "INVALID_FILE_SIGNATURE"

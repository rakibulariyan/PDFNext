import io
import zipfile
from PIL import Image, ImageDraw
from docx import Document as DocxDocument
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas

from app.services.entitlements import DEFAULT_TOOL_FEATURE_ACCESS


def _make_text_pdf(text: str) -> bytes:
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=A4)
    c.setFont("Helvetica", 12)
    c.drawString(60, 760, text)
    c.showPage()
    c.save()
    return buf.getvalue()


def _make_scanned_pdf() -> bytes:
    img = Image.new("RGB", (400, 200), color=(248, 250, 252))
    draw = ImageDraw.Draw(img)
    draw.text((40, 80), "SCANNED BATCH PAGE", fill=(15, 23, 42))
    ibuf = io.BytesIO()
    img.save(ibuf, format="PNG")
    ibuf.seek(0)

    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=A4)
    c.drawImage(ImageReader(ibuf), 50, 500, width=300, height=150)
    c.showPage()
    c.save()
    return buf.getvalue()


def test_pdf_to_word_multi_file_batch_and_zip_download(client):
    inputs = [
        ("report.pdf", _make_text_pdf("First Batch Document"), False),
        ("report.pdf", _make_text_pdf("Duplicate Filename Document"), False),
        ("scanned.pdf", _make_scanned_pdf(), True),
    ]

    job_ids = []
    for fname, pdf_bytes, use_ocr in inputs:
        up = client.post(
            "/api/v1/uploads",
            files={"file": (fname, io.BytesIO(pdf_bytes), "application/pdf")},
            data={"tool_slug": "pdf-to-word"},
        )
        assert up.status_code == 200
        up_data = up.json()

        jr = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "pdf-to-word",
                "storage_path": up_data["storage_path"],
                "original_name": fname,
                "size_bytes": up_data["size_bytes"],
                "ocr": use_ocr,
            },
        )
        assert jr.status_code == 201
        jid = jr.json()["job_id"]
        job_ids.append(jid)

        # Individual DOCX download works
        dl = client.get(f"/api/v1/jobs/{jid}/download")
        assert dl.status_code == 200
        assert dl.content.startswith(b"PK")
        doc = DocxDocument(io.BytesIO(dl.content))
        assert len(doc.paragraphs) >= 1

    # Batch ZIP download packages all 3 outputs with deduplicated filenames
    zip_res = client.post("/api/v1/jobs/batch-zip", json={"job_ids": job_ids})
    assert zip_res.status_code == 200
    assert zip_res.headers["content-type"] == "application/zip"

    with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
        names = zf.namelist()
        assert len(names) == 3
        assert "report.docx" in names
        assert "report (2).docx" in names
        assert "scanned.docx" in names
        for name in names:
            doc = DocxDocument(io.BytesIO(zf.read(name)))
            assert len(doc.paragraphs) >= 1


def test_pdf_to_word_entitlements_free_now_and_premium_ready(client, monkeypatch):
    # 1. Default FREE state
    opt = client.get("/api/v1/jobs/tool-options/pdf-to-word")
    assert opt.status_code == 200
    assert opt.json()["features"]["no_ocr"] == "FREE"
    assert opt.json()["features"]["ocr"] == "FREE"

    pdf_bytes = _make_text_pdf("Entitlement Check")
    up = client.post(
        "/api/v1/uploads",
        files={"file": ("ent.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        data={"tool_slug": "pdf-to-word"},
    )
    up_data = up.json()

    # Guest can use OCR when FREE
    ok_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "ent.pdf",
            "size_bytes": up_data["size_bytes"],
            "ocr": True,
        },
    )
    assert ok_res.status_code == 201

    # 2. Simulate future PREMIUM configuration for OCR
    monkeypatch.setitem(DEFAULT_TOOL_FEATURE_ACCESS["pdf-to-word"], "ocr", "PREMIUM")

    opt_prem = client.get("/api/v1/jobs/tool-options/pdf-to-word")
    assert opt_prem.json()["features"]["ocr"] == "PREMIUM"

    blocked_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "ent.pdf",
            "size_bytes": up_data["size_bytes"],
            "ocr": True,
        },
    )
    assert blocked_res.status_code == 403
    assert blocked_res.json()["detail"]["error"]["code"] == "PREMIUM_REQUIRED"

    # No OCR remains FREE even when OCR is PREMIUM
    free_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "ent.pdf",
            "size_bytes": up_data["size_bytes"],
            "ocr": False,
        },
    )
    assert free_res.status_code == 201


def test_pdf_to_word_failure_and_timeout_surface_status(client, monkeypatch):
    pdf_bytes = _make_text_pdf("Failure Test")
    up = client.post(
        "/api/v1/uploads",
        files={"file": ("fail.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        data={"tool_slug": "pdf-to-word"},
    )
    assert up.status_code == 200
    up_data = up.json()

    # 1. Unhandled exception in converter -> job marked failed with PROCESSING_FAILED & error_message
    def _boom(*args, **kwargs):
        raise RuntimeError("simulated converter crash")

    monkeypatch.setattr("app.worker.pdf_to_word", _boom)

    jr = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "fail.pdf",
            "size_bytes": up_data["size_bytes"],
            "ocr": False,
        },
    )
    assert jr.status_code == 201
    jid = jr.json()["job_id"]

    st = client.get(f"/api/v1/jobs/{jid}")
    assert st.status_code == 200
    st_data = st.json()
    assert st_data["status"] == "failed"
    assert st_data["error_code"] == "PROCESSING_FAILED"
    assert st_data["error_message"]

    # 2. Timeout error -> job marked failed with PROCESSING_TIMEOUT & timeout error_message
    from app.services.pdf_engines import PdfEngineError

    def _timeout(*args, **kwargs):
        raise PdfEngineError("PROCESSING_TIMEOUT", "PDF to Word conversion timed out after 120s.")

    monkeypatch.setattr("app.worker.pdf_to_word", _timeout)

    jr2 = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "fail.pdf",
            "size_bytes": up_data["size_bytes"],
            "ocr": False,
        },
    )
    assert jr2.status_code == 201
    jid2 = jr2.json()["job_id"]

    st2 = client.get(f"/api/v1/jobs/{jid2}")
    assert st2.status_code == 200
    st2_data = st2.json()
    assert st2_data["status"] == "failed"
    assert st2_data["error_code"] == "PROCESSING_TIMEOUT"
    assert "timed out" in st2_data["error_message"].lower()


def test_pdf_to_word_font_normalization_and_fallback_chain(tmp_path, monkeypatch):
    from app.services.conversion_engines import (
        _clean_subset_font_name,
        _normalize_docx_fonts,
        pdf_to_word,
    )
    from app.core.config import settings

    # 1. Subsetted & PostScript font name normalization
    assert _clean_subset_font_name("ABCDEF+Arial-BoldMT") == "Arial"
    assert _clean_subset_font_name("XYZABC+Calibri-Italic") == "Calibri"
    assert _clean_subset_font_name("QWERTY+TimesNewRomanPS-BoldMT") == "Times New Roman"
    assert _clean_subset_font_name("Helvetica-Oblique") == "Arial"

    docx_file = tmp_path / "fonts.docx"
    d = DocxDocument()
    p = d.add_paragraph()
    r = p.add_run("Sample")
    r.font.name = "ABCDEF+Arial-BoldMT"
    d.save(str(docx_file))
    _normalize_docx_fonts(str(docx_file))
    d2 = DocxDocument(str(docx_file))
    assert d2.paragraphs[0].runs[0].font.name == "Arial"

    # 2. Tier 1 skipped when creds unset -> Tier 2 (pdf2docx) runs -> Tier 3 fallback if Tier 2 fails
    monkeypatch.setattr(settings, "PDF_SERVICES_CLIENT_ID", "")
    monkeypatch.setattr(settings, "PDF_SERVICES_CLIENT_SECRET", "")

    pdf_path = tmp_path / "sample.pdf"
    pdf_path.write_bytes(_make_text_pdf("Fallback Chain Test"))
    out_docx = tmp_path / "out.docx"

    called = {"tier2": 0, "tier3": 0}

    def _fail_tier2(*args, **kwargs):
        called["tier2"] += 1
        raise RuntimeError("simulated pdf2docx failure")

    def _mock_tier3(inp, outp, timeout_seconds=120):
        called["tier3"] += 1
        d3 = DocxDocument()
        d3.add_paragraph("LibreOffice fallback output")
        d3.save(outp)
        return len(open(outp, "rb").read())

    monkeypatch.setattr("app.services.conversion_engines._pdf_to_word_pdf2docx", _fail_tier2)
    monkeypatch.setattr("app.services.conversion_engines._pdf_to_word_libreoffice", _mock_tier3)

    size = pdf_to_word(str(pdf_path), str(out_docx))
    assert size > 0
    assert called["tier2"] == 1
    assert called["tier3"] == 1

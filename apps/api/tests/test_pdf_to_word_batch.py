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
    from docx.oxml.ns import qn
    from app.services.conversion_engines import (
        _clean_subset_font_name,
        _normalize_docx_fonts,
        pdf_to_word,
    )
    from app.core.config import settings

    # 1. Subsetted & PostScript font name normalization + w:rFonts XML attributes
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
    run2 = d2.paragraphs[0].runs[0]
    assert run2.font.name == "Arial"
    r_fonts = run2._r.rPr.find(qn("w:rFonts"))
    assert r_fonts is not None
    assert r_fonts.get(qn("w:ascii")) == "Arial"
    assert r_fonts.get(qn("w:hAnsi")) == "Arial"
    assert r_fonts.get(qn("w:cs")) == "Arial"

    # 2. Free Exact mode produces valid DOCX with behindDoc='1' background & wp:anchor floating text boxes
    pdf_path = tmp_path / "sample.pdf"
    pdf_path.write_bytes(_make_text_pdf("Exact Visual Mode Test"))
    exact_docx = tmp_path / "exact.docx"
    exact_size = pdf_to_word(str(pdf_path), str(exact_docx), user_tier="free", layout_mode="exact")
    assert exact_size > 0
    with zipfile.ZipFile(str(exact_docx), "r") as zf:
        doc_xml = zf.read("word/document.xml").decode("utf-8")
        assert 'behindDoc="1"' in doc_xml
        assert "txbxContent" in doc_xml
        assert "noAutofit" in doc_xml
        assert "Exact Visual Mode Test" in doc_xml

    # 3. Pro tier atomic slot reservation: reserves slot, releases on failure, falls back when at limit
    from app.services import adobe_quota
    monkeypatch.setattr(settings, "STORAGE_ROOT", str(tmp_path))
    monkeypatch.setattr(settings, "PDF_SERVICES_CLIENT_ID", "test-id")
    monkeypatch.setattr(settings, "PDF_SERVICES_CLIENT_SECRET", "test-secret")
    monkeypatch.setattr(settings, "ADOBE_MONTHLY_LIMIT", 2)

    # Simulate Redis unavailable so file-based atomic quota runs deterministically in test
    monkeypatch.setattr(adobe_quota, "get_redis_connection", lambda: (_ for _ in ()).throw(RuntimeError("no redis")))

    called = {"adobe": 0, "flowing": 0}
    engines_reported = []

    def _mock_adobe(inp, outp, cid, csec, ocr=False):
        called["adobe"] += 1
        if called["adobe"] == 2:
            return None  # Simulate failure on 2nd call -> slot must be released!
        d3 = DocxDocument()
        d3.add_paragraph("Adobe Pro Output")
        d3.save(outp)
        return len(open(outp, "rb").read())

    def _mock_flowing(inp, outp):
        called["flowing"] += 1
        d4 = DocxDocument()
        d4.add_paragraph("PurePython Flowing Fallback")
        d4.save(outp)
        return len(open(outp, "rb").read())

    monkeypatch.setattr("app.services.conversion_engines._pdf_to_word_adobe", _mock_adobe)
    monkeypatch.setattr("app.services.conversion_engines._pdf_to_word_flowing", _mock_flowing)

    # Call 1 succeeds -> uses slot 1 of 2
    assert pdf_to_word(str(pdf_path), str(tmp_path / "pro1.docx"), user_tier="pro", layout_mode="flowing", engine_callback=engines_reported.append) > 0
    assert adobe_quota.get_monthly_adobe_usage() == 1
    assert engines_reported[-1] == "adobe"

    # Call 2 fails Adobe -> releases slot back to 1, falls back to flowing
    assert pdf_to_word(str(pdf_path), str(tmp_path / "pro2.docx"), user_tier="pro", layout_mode="flowing", engine_callback=engines_reported.append) > 0
    assert adobe_quota.get_monthly_adobe_usage() == 1
    assert engines_reported[-1] == "pure_python_flowing"

    # Call 3 succeeds -> uses slot 2 of 2
    assert pdf_to_word(str(pdf_path), str(tmp_path / "pro3.docx"), user_tier="pro", layout_mode="flowing", engine_callback=engines_reported.append) > 0
    assert adobe_quota.get_monthly_adobe_usage() == 2

    # Call 4 hits ADOBE_MONTHLY_LIMIT=2 -> skips Adobe and falls back to flowing
    assert pdf_to_word(str(pdf_path), str(tmp_path / "pro4.docx"), user_tier="pro", layout_mode="flowing", engine_callback=engines_reported.append) > 0
    assert called["adobe"] == 3
    assert called["flowing"] == 2
    assert engines_reported[-1] == "pure_python_flowing"


def test_pdf_to_word_api_validates_layout_mode_and_enforces_tier(client, monkeypatch):
    pdf_bytes = _make_text_pdf("Tier Enforcement Test")
    up = client.post(
        "/api/v1/uploads",
        files={"file": ("tier.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        data={"tool_slug": "pdf-to-word"},
    )
    assert up.status_code == 200
    up_data = up.json()

    # Invalid layout_mode rejected with 400
    bad = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "tier.pdf",
            "size_bytes": up_data["size_bytes"],
            "layout_mode": "invalid_mode",
        },
    )
    assert bad.status_code == 400
    assert bad.json()["detail"]["error"]["code"] == "INVALID_LAYOUT_MODE"

    # Spoofed user_tier='pro' from guest caller is downgraded server-side to 'free'
    captured = {}

    def _spy_pdf_to_word(*args, **kwargs):
        captured["user_tier"] = kwargs.get("user_tier")
        captured["layout_mode"] = kwargs.get("layout_mode")
        if kwargs.get("engine_callback"):
            kwargs["engine_callback"]("pure_python_exact")
        d = DocxDocument()
        d.add_paragraph("OK")
        d.save(args[1])
        return len(open(args[1], "rb").read())

    monkeypatch.setattr("app.worker.pdf_to_word", _spy_pdf_to_word)

    ok = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "pdf-to-word",
            "storage_path": up_data["storage_path"],
            "original_name": "tier.pdf",
            "size_bytes": up_data["size_bytes"],
            "user_tier": "pro",
            "layout_mode": "exact",
        },
    )
    assert ok.status_code == 201
    assert captured["user_tier"] == "free"
    assert captured["layout_mode"] == "exact"

    st = client.get(f"/api/v1/jobs/{ok.json()['job_id']}")
    assert st.status_code == 200
    assert st.json()["engine_used"] == "pure_python_exact"

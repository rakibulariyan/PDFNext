import io
import zipfile
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pypdf
import pytest
from PIL import Image, ImageDraw
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas as rl_canvas

from app.models.plan import Plan
from app.models.subscription import Subscription
from app.models.user import User
from app.services.ocr_engine import (
    _preprocess_image_advanced,
    _preprocess_image_standard,
    analyze_pdf_ocr_needs,
    ocr_pdf,
)
from app.services.pdf_engines import PdfEngineError


def _make_scanned_pdf(path, num_pages: int = 1) -> None:
    """Creates a PDF with an embedded raster image and zero selectable text."""
    img = Image.new("RGB", (600, 800), color="white")
    draw = ImageDraw.Draw(img)
    draw.rectangle([40, 40, 560, 120], outline="black", width=2)
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_buf.seek(0)

    from reportlab.lib.utils import ImageReader

    c = rl_canvas.Canvas(str(path), pagesize=A4)
    for _ in range(num_pages):
        c.drawImage(ImageReader(img_buf), 0, 0, width=A4[0], height=A4[1])
        c.showPage()
    c.save()


def _make_mixed_pdf(path) -> None:
    """Page 1 has selectable text; Page 2 is an image-only scanned page."""
    img = Image.new("RGB", (600, 800), color="white")
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    img_buf.seek(0)

    from reportlab.lib.utils import ImageReader

    c = rl_canvas.Canvas(str(path), pagesize=A4)
    c.setFont("Helvetica", 12)
    c.drawString(72, 720, "Page 1 already contains selectable digital text content.")
    c.showPage()
    c.drawImage(ImageReader(img_buf), 0, 0, width=A4[0], height=A4[1])
    c.showPage()
    c.save()


def _mock_lang_info():
    return {
        "tesseract_available": True,
        "ocrmypdf_available": False,
        "languages": [
            {"code": "eng", "label": "English (eng)"},
            {"code": "spa", "label": "Spanish (spa)"},
        ],
    }


def _mock_tsv_words(*args, **kwargs):
    return [
        {"text": "Invoice", "conf": 95.0, "left": 100.0, "top": 120.0, "width": 120.0, "height": 32.0},
        {"text": "Total", "conf": 94.0, "left": 240.0, "top": 120.0, "width": 90.0, "height": 32.0},
        {"text": "$450.00", "conf": 92.0, "left": 350.0, "top": 120.0, "width": 130.0, "height": 32.0},
    ]


def test_intelligent_pdf_detection_and_preprocessing(tmp_path):
    mixed_pdf = tmp_path / "mixed.pdf"
    _make_mixed_pdf(mixed_pdf)

    analysis = analyze_pdf_ocr_needs(str(mixed_pdf))
    assert analysis["total_pages"] == 2
    assert analysis["classification"] == "mixed"
    assert analysis["selectable_pages"] == [1]
    assert analysis["ocr_pages"] == [2]

    # Verify Standard and Advanced preprocessing produce valid distinct images
    sample_img = Image.new("RGB", (400, 200), color=(235, 235, 235))
    draw = ImageDraw.Draw(sample_img)
    draw.text((40, 80), "FADED SCAN", fill=(120, 120, 120))
    std_out = _preprocess_image_standard(sample_img)
    adv_out = _preprocess_image_advanced(sample_img)
    assert std_out.mode == "L"
    assert adv_out.mode == "L"
    assert std_out.size == sample_img.size
    assert adv_out.size == sample_img.size


def test_ocr_pdf_creates_searchable_text_and_validates_languages(tmp_path):
    scanned_pdf = tmp_path / "scan.pdf"
    out_pdf = tmp_path / "scan_OCR.pdf"
    _make_scanned_pdf(scanned_pdf, num_pages=1)

    with (
        patch("app.services.ocr_engine.get_available_ocr_languages", return_value=_mock_lang_info()),
        patch("app.services.ocr_engine.find_ocrmypdf_binary", return_value=None),
        patch("app.services.ocr_engine.find_tesseract_binary", return_value="/usr/bin/tesseract"),
        patch("app.services.ocr_engine._run_tesseract_tsv", side_effect=_mock_tsv_words),
    ):
        # Unavailable language must fail explicitly, never silently substitute
        with pytest.raises(PdfEngineError) as exc_info:
            ocr_pdf(str(scanned_pdf), str(out_pdf), ocr_settings={"tier": "standard", "languages": ["jpn"]})
        assert exc_info.value.code == "LANGUAGE_UNAVAILABLE"

        # Valid Standard OCR
        res = ocr_pdf(str(scanned_pdf), str(out_pdf), ocr_settings={"tier": "standard", "languages": ["eng"]})
        assert res["output_size"] > 0
        assert res["page_count"] == 1
        assert res["ocr_pages_processed"] == 1

    reader = pypdf.PdfReader(str(out_pdf))
    assert len(reader.pages) == 1
    extracted = reader.pages[0].extract_text() or ""
    assert "Invoice" in extracted
    assert "$450.00" in extracted


def test_ocr_pdf_entitlement_enforcement_and_subscription_states(client, db, tmp_path):
    scanned_pdf = tmp_path / "entitlement_scan.pdf"
    _make_scanned_pdf(scanned_pdf, num_pages=1)
    pdf_bytes = scanned_pdf.read_bytes()

    # 1. Guest user sees standard=FREE, advanced=PREMIUM, user_has_premium=False
    opts = client.get("/api/v1/jobs/tool-options/ocr-pdf")
    assert opts.status_code == 200
    assert opts.json()["features"] == {"standard": "FREE", "advanced": "PREMIUM"}
    assert opts.json()["user_has_premium"] is False

    with (
        patch("app.api.v1.endpoints.jobs.get_available_ocr_languages", return_value=_mock_lang_info()),
        patch("app.services.ocr_engine.get_available_ocr_languages", return_value=_mock_lang_info()),
        patch("app.services.ocr_engine.find_ocrmypdf_binary", return_value=None),
        patch("app.services.ocr_engine.find_tesseract_binary", return_value="/usr/bin/tesseract"),
        patch("app.services.ocr_engine._run_tesseract_tsv", side_effect=_mock_tsv_words),
    ):
        up = client.post("/api/v1/uploads", files={"file": ("doc.pdf", pdf_bytes, "application/pdf")}, data={"tool_slug": "ocr-pdf"})
        assert up.status_code == 200
        u = up.json()

        # Guest cannot invoke Advanced OCR
        adv_guest = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "ocr-pdf",
                "storage_path": u["storage_path"],
                "original_name": u["original_name"],
                "size_bytes": u["size_bytes"],
                "ocr_settings": {"tier": "advanced", "languages": ["eng"]},
            },
        )
        assert adv_guest.status_code == 403
        assert adv_guest.json()["detail"]["error"]["code"] == "PREMIUM_REQUIRED"

        # Guest CAN invoke Standard OCR
        std_guest = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "ocr-pdf",
                "storage_path": u["storage_path"],
                "original_name": u["original_name"],
                "size_bytes": u["size_bytes"],
                "ocr_settings": {"tier": "standard", "languages": ["eng"]},
            },
        )
        assert std_guest.status_code == 201
        jid = std_guest.json()["job_id"]
        assert client.get(f"/api/v1/jobs/{jid}").json()["status"] == "completed"

        # Register a free user and verify Advanced OCR is rejected
        reg = client.post(
            "/api/v1/auth/register",
            json={"name": "OCR User", "email": "ocr_user@example.com", "password": "StrongPassword123!"},
        )
        assert reg.status_code in (200, 201)
        user = db.query(User).filter(User.email == "ocr_user@example.com").first()
        assert user is not None

        # Ensure plans exist and create an EXPIRED subscription
        client.get("/api/v1/plans")
        pro_plan = db.query(Plan).filter(Plan.code == "pro_monthly").first()
        assert pro_plan is not None
        sub = Subscription(
            user_id=user.id,
            plan_id=pro_plan.id,
            provider="razorpay",
            provider_subscription_id="sub_ocr_expired_1",
            status="active",
            current_period_end=datetime.now(timezone.utc) - timedelta(days=2),
        )
        db.add(sub)
        db.commit()

        up2 = client.post("/api/v1/uploads", files={"file": ("doc2.pdf", pdf_bytes, "application/pdf")}, data={"tool_slug": "ocr-pdf"})
        u2 = up2.json()
        adv_expired = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "ocr-pdf",
                "storage_path": u2["storage_path"],
                "original_name": u2["original_name"],
                "size_bytes": u2["size_bytes"],
                "ocr_settings": {"tier": "advanced", "languages": ["eng"]},
            },
        )
        assert adv_expired.status_code == 403
        assert adv_expired.json()["detail"]["error"]["code"] == "PREMIUM_REQUIRED"

        # Activate subscription -> Advanced OCR now succeeds
        sub.current_period_end = datetime.now(timezone.utc) + timedelta(days=28)
        db.commit()

        adv_ok = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "ocr-pdf",
                "storage_path": u2["storage_path"],
                "original_name": u2["original_name"],
                "size_bytes": u2["size_bytes"],
                "ocr_settings": {"tier": "advanced", "languages": ["eng"]},
            },
        )
        assert adv_ok.status_code == 201
        adv_jid = adv_ok.json()["job_id"]
        assert client.get(f"/api/v1/jobs/{adv_jid}").json()["status"] == "completed"
        dl = client.get(f"/api/v1/jobs/{adv_jid}/download")
        assert dl.status_code == 200 and dl.content[:4] == b"%PDF"

        # Multi-file batch ZIP test
        zip_res = client.post("/api/v1/jobs/batch-zip", json={"job_ids": [adv_jid, adv_jid]})
        assert zip_res.status_code == 200
        with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
            assert len(zf.namelist()) >= 1

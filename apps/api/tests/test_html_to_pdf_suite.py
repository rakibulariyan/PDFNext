import io
import zipfile
import pytest
import pdfplumber
import pypdf

from app.services.conversion_engines import html_to_pdf
from app.services.pdf_engines import PdfEngineError
from app.services.url_security import validate_public_http_url


def test_html_to_pdf_modern_css_svg_js_and_page_settings(tmp_path):
    html_file = tmp_path / "modern.html"
    out_pdf = tmp_path / "modern.pdf"

    html_file.write_text(
        """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Modern Layout</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 0; color: #0f172a; }
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 24px;
      background: linear-gradient(135deg, #1d4ed8, #0f172a);
      color: white;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      padding: 24px;
    }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; }
  </style>
</head>
<body>
  <div class="hero">
    <h1>PDFFlow HTML Report</h1>
    <svg width="48" height="48" viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="20" fill="#38bdf8" />
    </svg>
  </div>
  <div class="grid">
    <div class="card">Flexbox &amp; Grid Active</div>
    <div class="card" id="js-target">Waiting for JS...</div>
  </div>
  <script>
    document.getElementById("js-target").textContent = "JS Rendered Metric: 99.8%";
  </script>
</body>
</html>""",
        encoding="utf-8",
    )

    size = html_to_pdf(
        str(html_file),
        str(out_pdf),
        html_settings={
            "page_size": "A3",
            "orientation": "landscape",
            "margin": "narrow",
            "print_background": True,
            "scale": 100,
        },
    )
    assert size > 0
    assert out_pdf.exists()

    reader = pypdf.PdfReader(str(out_pdf))
    assert len(reader.pages) >= 1
    page = reader.pages[0]
    width = float(page.mediabox.width)
    height = float(page.mediabox.height)
    # Landscape A3 should be wider than tall (~1190 x 842 pt)
    assert width > height

    with pdfplumber.open(str(out_pdf)) as pdf:
        full_text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "PDFFlow HTML Report" in full_text
    assert "Flexbox & Grid Active" in full_text
    assert "JS Rendered Metric: 99.8%" in full_text


def test_html_to_pdf_zip_bundle_with_css_and_zipslip_rejection(tmp_path):
    good_zip = tmp_path / "bundle.zip"
    out_pdf = tmp_path / "bundle.pdf"

    with zipfile.ZipFile(good_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(
            "site/index.html",
            """<!DOCTYPE html>
<html>
<head><link rel="stylesheet" href="styles.css" /></head>
<body><h1 class="banner">ZIP Bundle Rendered</h1></body>
</html>""",
        )
        zf.writestr("site/styles.css", ".banner { color: #dc2626; font-size: 28px; }")

    size = html_to_pdf(str(good_zip), str(out_pdf))
    assert size > 0

    with pdfplumber.open(str(out_pdf)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
    assert "ZIP Bundle Rendered" in text

    bad_zip = tmp_path / "zipslip.zip"
    bad_out = tmp_path / "zipslip.pdf"
    with zipfile.ZipFile(bad_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("../../evil.html", "<h1>Escape</h1>")

    with pytest.raises(PdfEngineError) as exc_info:
        html_to_pdf(str(bad_zip), str(bad_out))
    assert exc_info.value.code == "INVALID_ARCHIVE"


@pytest.mark.parametrize(
    "malicious_url",
    [
        "http://127.0.0.1:8000/docs",
        "http://localhost/admin",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
        "ftp://example.com/resource",
    ],
)
def test_ssrf_url_validation_blocks_private_and_non_http_urls(client, malicious_url):
    with pytest.raises(PdfEngineError) as exc_info:
        validate_public_http_url(malicious_url)
    assert exc_info.value.code in {"INVALID_URL", "BLOCKED_URL", "UNREACHABLE_URL"}

    job_res = client.post(
        "/api/v1/jobs",
        json={
            "tool_slug": "html-to-pdf",
            "webpage_url": malicious_url,
            "html_settings": {"page_size": "A4", "orientation": "portrait"},
        },
    )
    assert job_res.status_code == 400


def test_html_to_pdf_multi_file_batch_api_and_zip_download(client):
    files_to_upload = [
        ("doc1.html", b"<!DOCTYPE html><html><body><h1>First HTML Doc</h1></body></html>"),
        ("doc2.html", b"<!DOCTYPE html><html><body><h1>Second HTML Doc</h1></body></html>"),
    ]

    job_ids = []
    for filename, content in files_to_upload:
        up_res = client.post(
            "/api/v1/uploads",
            files={"file": (filename, content, "text/html")},
            data={"tool_slug": "html-to-pdf"},
        )
        assert up_res.status_code == 200, up_res.text
        up_data = up_res.json()

        job_res = client.post(
            "/api/v1/jobs",
            json={
                "tool_slug": "html-to-pdf",
                "storage_path": up_data["storage_path"],
                "original_name": up_data["original_name"],
                "size_bytes": up_data["size_bytes"],
                "html_settings": {
                    "page_size": "A4",
                    "orientation": "portrait",
                    "margin": "default",
                    "print_background": True,
                },
            },
        )
        assert job_res.status_code == 201, job_res.text
        job_data = job_res.json()
        job_id = job_data["job_id"]
        job_ids.append(job_id)

        status_res = client.get(f"/api/v1/jobs/{job_id}")
        assert status_res.status_code == 200
        assert status_res.json()["status"] == "completed"

        dl_res = client.get(f"/api/v1/jobs/{job_id}/download")
        assert dl_res.status_code == 200
        assert dl_res.content[:4] == b"%PDF"

    zip_res = client.post("/api/v1/jobs/batch-zip", json={"job_ids": job_ids})
    assert zip_res.status_code == 200, zip_res.text
    with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
        names = zf.namelist()
        assert len(names) == 2
        for name in names:
            assert name.lower().endswith(".pdf")
            assert zf.read(name)[:4] == b"%PDF"

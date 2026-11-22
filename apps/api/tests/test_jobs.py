import io
import uuid
import pypdf
from app.models.job import Job

def create_valid_test_pdf() -> bytes:
    writer = pypdf.PdfWriter()
    writer.add_blank_page(width=300, height=300)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()

def test_job_pipeline_end_to_end(client, db):
    # 1. Upload valid PDF
    pdf_content = create_valid_test_pdf()
    files = {"file": ("test.pdf", io.BytesIO(pdf_content), "application/pdf")}
    upload_res = client.post("/api/v1/uploads", files=files)
    assert upload_res.status_code == 200
    upload_data = upload_res.json()

    # 2. Create Job
    job_payload = {
        "tool_slug": "compress-pdf",
        "storage_path": upload_data["storage_path"],
        "original_name": upload_data["original_name"],
        "size_bytes": upload_data["size_bytes"],
    }
    create_res = client.post("/api/v1/jobs", json=job_payload)
    assert create_res.status_code == 201
    job_data = create_res.json()
    job_id = job_data["job_id"]

    # 3. Check Job Status
    status_res = client.get(f"/api/v1/jobs/{job_id}")
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["job_id"] == job_id
    assert status_data["status"] == "completed"
    assert status_data["progress"] == 100
    assert status_data["has_download"] is True

    # 4. Download Processed File
    download_res = client.get(f"/api/v1/jobs/{job_id}/download")
    assert download_res.status_code == 200
    assert download_res.headers["content-type"] == "application/pdf"
    assert len(download_res.content) > 0

    # 5. User-requested file deletion
    delete_res = client.delete(f"/api/v1/jobs/{job_id}")
    assert delete_res.status_code == 200
    assert delete_res.json()["status"] == "success"

    # Confirm download is now 404 because file was deleted
    download_after_delete = client.get(f"/api/v1/jobs/{job_id}/download")
    assert download_after_delete.status_code == 404

def test_job_ownership_isolation(client):
    # Session 1 uploads and creates a job
    pdf_content = create_valid_test_pdf()
    files = {"file": ("doc1.pdf", io.BytesIO(pdf_content), "application/pdf")}
    upload_res = client.post("/api/v1/uploads", files=files)
    job_payload = {
        "tool_slug": "compress-pdf",
        "storage_path": upload_res.json()["storage_path"],
        "original_name": "doc1.pdf",
        "size_bytes": upload_res.json()["size_bytes"],
    }
    job_res = client.post("/api/v1/jobs", json=job_payload)
    job_id = job_res.json()["job_id"]

    # Session 2 tries to access Session 1's job
    client.cookies.clear() # Clear guest cookie to simulate different visitor
    alien_access = client.get(f"/api/v1/jobs/{job_id}")
    assert alien_access.status_code == 404
    assert alien_access.json()["detail"]["error"]["code"] == "JOB_NOT_FOUND"

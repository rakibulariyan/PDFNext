import io
import os
import pypdf
from app.services.pdf_engines import (
    compress_pdf,
    protect_pdf,
    unlock_pdf,
    InvalidPasswordError,
    PasswordRequiredError,
)

def create_sample_pdf_bytes() -> bytes:
    writer = pypdf.PdfWriter()
    page = writer.add_blank_page(width=300, height=300)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()

def test_compress_pdf(tmp_path):
    input_file = tmp_path / "sample.pdf"
    output_file = tmp_path / "compressed.pdf"
    input_file.write_bytes(create_sample_pdf_bytes())

    size = compress_pdf(str(input_file), str(output_file), preset="ebook")
    assert size > 0
    assert os.path.exists(output_file)

    reader = pypdf.PdfReader(str(output_file))
    assert len(reader.pages) == 1
    assert not reader.is_encrypted

def test_protect_and_unlock_pdf(tmp_path):
    input_file = tmp_path / "clear.pdf"
    encrypted_file = tmp_path / "encrypted.pdf"
    unlocked_file = tmp_path / "unlocked.pdf"

    input_file.write_bytes(create_sample_pdf_bytes())

    # 1. Protect PDF with password
    protect_pdf(str(input_file), str(encrypted_file), password="SecretPassword123")
    assert os.path.exists(encrypted_file)

    reader_enc = pypdf.PdfReader(str(encrypted_file))
    assert reader_enc.is_encrypted is True

    # 2. Try unlock with wrong password
    try:
        unlock_pdf(str(encrypted_file), str(unlocked_file), password="WrongPassword")
        assert False, "Should have raised InvalidPasswordError"
    except InvalidPasswordError as e:
        assert e.code == "INVALID_PASSWORD"

    # 3. Unlock with valid password
    unlock_pdf(str(encrypted_file), str(unlocked_file), password="SecretPassword123")
    assert os.path.exists(unlocked_file)

    reader_unlocked = pypdf.PdfReader(str(unlocked_file))
    assert reader_unlocked.is_encrypted is False
    assert len(reader_unlocked.pages) == 1

def test_server_job_protect_and_unlock_api_pipeline(client):
    # 1. Upload sample document
    files = {"file": ("contract.pdf", io.BytesIO(create_sample_pdf_bytes()), "application/pdf")}
    upload_res = client.post("/api/v1/uploads", files=files)
    assert upload_res.status_code == 200
    upload_data = upload_res.json()

    # 2. Create protect-pdf job
    job_payload = {
        "tool_slug": "protect-pdf",
        "storage_path": upload_data["storage_path"],
        "original_name": "contract.pdf",
        "size_bytes": upload_data["size_bytes"],
        "password": "VaultPass2026!",
    }
    protect_res = client.post("/api/v1/jobs", json=job_payload)
    assert protect_res.status_code == 201
    protect_job_id = protect_res.json()["job_id"]

    # 3. Verify protect job completed
    status_res = client.get(f"/api/v1/jobs/{protect_job_id}")
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "completed"

    # 4. Download protected PDF
    download_res = client.get(f"/api/v1/jobs/{protect_job_id}/download")
    assert download_res.status_code == 200
    protected_bytes = download_res.content

    # Verify protected bytes are truly encrypted
    reader = pypdf.PdfReader(io.BytesIO(protected_bytes))
    assert reader.is_encrypted is True

    # 5. Upload protected PDF to unlock-pdf
    upload_enc_res = client.post(
        "/api/v1/uploads",
        files={"file": ("protected.pdf", io.BytesIO(protected_bytes), "application/pdf")}
    )
    assert upload_enc_res.status_code == 200

    # 6. Run unlock job
    unlock_payload = {
        "tool_slug": "unlock-pdf",
        "storage_path": upload_enc_res.json()["storage_path"],
        "original_name": "protected.pdf",
        "size_bytes": upload_enc_res.json()["size_bytes"],
        "password": "VaultPass2026!",
    }
    unlock_res = client.post("/api/v1/jobs", json=unlock_payload)
    assert unlock_res.status_code == 201
    unlock_job_id = unlock_res.json()["job_id"]

    # 7. Verify unlock completed
    unlock_status = client.get(f"/api/v1/jobs/{unlock_job_id}")
    assert unlock_status.json()["status"] == "completed"

    # 8. Download unlocked result & verify not encrypted
    unlocked_download = client.get(f"/api/v1/jobs/{unlock_job_id}/download")
    assert unlocked_download.status_code == 200
    reader_final = pypdf.PdfReader(io.BytesIO(unlocked_download.content))
    assert reader_final.is_encrypted is False

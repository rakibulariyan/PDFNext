import io

def test_upload_valid_pdf(client):
    # Valid PDF signature %PDF-
    pdf_content = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
    files = {"file": ("document.pdf", io.BytesIO(pdf_content), "application/pdf")}

    response = client.post("/api/v1/uploads", files=files)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["size_bytes"] == len(pdf_content)
    assert "storage_path" in data
    assert "sha256" in data

def test_reject_invalid_magic_bytes(client):
    # Non-PDF file with .pdf extension
    fake_content = b"This is plain text without PDF header"
    files = {"file": ("fake.pdf", io.BytesIO(fake_content), "application/pdf")}

    response = client.post("/api/v1/uploads", files=files)
    assert response.status_code == 400
    data = response.json()
    assert data["detail"]["error"]["code"] == "INVALID_FILE_SIGNATURE"

def test_reject_wrong_extension(client):
    files = {"file": ("malicious.exe", io.BytesIO(b"%PDF-"), "application/octet-stream")}
    response = client.post("/api/v1/uploads", files=files)
    assert response.status_code == 400
    assert response.json()["detail"]["error"]["code"] == "INVALID_EXTENSION"

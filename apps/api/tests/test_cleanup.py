import os
from datetime import datetime, timezone, timedelta
from app.services.storage import clean_expired_jobs_and_files
from app.models.job import Job
from app.models.job_file import JobFile
from app.models.tool import Tool
from app.models.guest_session import GuestSession

def test_clean_expired_jobs_and_files(db, tmp_path):
    # Create guest session and tool
    guest = GuestSession(
        token_hash="expired_test_hash",
        first_seen=datetime.now(timezone.utc),
        last_seen=datetime.now(timezone.utc),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )
    db.add(guest)
    tool = Tool(
        slug="compress-test",
        name="Compress Test",
        category="Optimize",
        processing_mode="server",
        enabled=True,
        max_file_mb=40,
        max_files=1,
        timeout_seconds=60,
    )
    db.add(tool)
    db.commit()

    # Create temporary file
    temp_file = tmp_path / "old_job_file.pdf"
    temp_file.write_bytes(b"%PDF-old-file")

    # Create old job (older than 60 mins)
    past_time = datetime.now(timezone.utc) - timedelta(minutes=75)
    old_job = Job(
        tool_id=tool.id,
        guest_session_id=guest.id,
        status="completed",
        progress=100,
        created_at=past_time,
        expires_at=past_time + timedelta(minutes=60),
    )
    db.add(old_job)
    db.commit()

    job_file = JobFile(
        job_id=old_job.id,
        role="output",
        storage_path=str(temp_file),
        mime_type="application/pdf",
        size_bytes=len(b"%PDF-old-file"),
        created_at=past_time,
    )
    db.add(job_file)
    db.commit()

    assert os.path.exists(temp_file)

    # Run cleanup
    cleaned = clean_expired_jobs_and_files(db, retention_minutes=60)
    assert cleaned >= 1
    assert not os.path.exists(temp_file) # File deleted from disk

    # Re-verify DB state
    db.refresh(old_job)
    assert old_job.status == "expired"
    db.refresh(job_file)
    assert job_file.deleted_at is not None

    # Idempotent re-run
    cleaned_again = clean_expired_jobs_and_files(db, retention_minutes=60)
    assert cleaned_again == 0

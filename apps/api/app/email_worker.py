"""
Standalone background email queue runner.
Run via cron / systemd timer / Supervisor:
    python -m app.email_worker
"""
import logging
from app.db.session import SessionLocal
from app.services.email_hub import process_due_emails

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("pdfnext.email_worker")


def run_once(limit: int = 100):
    db = SessionLocal()
    try:
        summary = process_due_emails(db, limit=limit)
        logger.info("Email queue run complete: %s", summary)
        return summary
    finally:
        db.close()


if __name__ == "__main__":
    run_once()

import os
import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Literal
from sqlalchemy.orm import Session
from app.models.subscription import Subscription

AccessLevel = Literal["FREE", "PREMIUM"]

# Centralized tool feature entitlement configuration.
# Change PDFFLOW_PDF_TO_WORD_OCR_ACCESS=PREMIUM in environment to gate OCR behind Pro later.
DEFAULT_TOOL_FEATURE_ACCESS: Dict[str, Dict[str, AccessLevel]] = {
    "pdf-to-word": {
        "no_ocr": "FREE",
        "ocr": "PREMIUM" if os.getenv("PDFFLOW_PDF_TO_WORD_OCR_ACCESS", "FREE").upper() == "PREMIUM" else "FREE",
    },
    "ocr-pdf": {
        "standard": "FREE",
        "advanced": "PREMIUM",
    },
}


def get_tool_feature_access(tool_slug: str) -> Dict[str, AccessLevel]:
    return DEFAULT_TOOL_FEATURE_ACCESS.get(tool_slug, {})

FREE_TIER_ENTITLEMENTS: Dict[str, Any] = {
    "tier": "free",
    "max_file_mb": 40,
    "max_files": 1,
    "priority_processing": False,
    "retention_hours": 1,
    "unlimited_concurrency": False,
}

PRO_TIER_ENTITLEMENTS: Dict[str, Any] = {
    "tier": "pro",
    "max_file_mb": 200,
    "max_files": 10,
    "priority_processing": True,
    "retention_hours": 24,
    "unlimited_concurrency": True,
}

def get_user_entitlements(db: Session, user_id: uuid.UUID) -> Dict[str, Any]:
    """
    Returns the user's active entitlements based on their subscription status.
    Never relies on client-reported tier.
    """
    now = datetime.now(timezone.utc)
    active_sub = (
        db.query(Subscription)
        .filter(
            Subscription.user_id == user_id,
            Subscription.status.in_(["active", "authenticated"]),
        )
        .first()
    )

    if not active_sub:
        return FREE_TIER_ENTITLEMENTS

    # Check expiration date if present
    if active_sub.current_period_end:
        end_time = (
            active_sub.current_period_end
            if active_sub.current_period_end.tzinfo
            else active_sub.current_period_end.replace(tzinfo=timezone.utc)
        )
        if end_time < now:
            return FREE_TIER_ENTITLEMENTS

    if active_sub.plan and active_sub.plan.entitlements:
        return active_sub.plan.entitlements

    return PRO_TIER_ENTITLEMENTS

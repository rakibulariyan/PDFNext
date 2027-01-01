import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from app.models.monetization import BillingSetting, UsageEvent
from app.models.tool import Tool
from app.services.entitlements import get_user_entitlements

ROLLING_WINDOW_MINUTES = 60
DEFAULT_FREE_HOURLY_LIMIT = 4


def _ensure_tz(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def get_or_init_billing_settings(db: Session) -> BillingSetting:
    row = db.query(BillingSetting).first()
    if not row:
        row = BillingSetting(
            default_currency="INR",
            tax_rate_bps=1800,
            tax_label="GST",
            free_default_hourly_limit=DEFAULT_FREE_HOURLY_LIMIT,
            global_worker_concurrency=2,
            invoice_prefix="PDFN-",
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _resolve_tool_limit(
    db: Session,
    tool_slug: str,
    user_id: Optional[uuid.UUID],
) -> Dict[str, Any]:
    tool = db.query(Tool).filter(Tool.slug == tool_slug).first()
    billing_cfg = get_or_init_billing_settings(db)

    is_pro = False
    if user_id:
        ent = get_user_entitlements(db, user_id)
        is_pro = str(ent.get("tier", "free")).lower() == "pro"

    default_free = billing_cfg.free_default_hourly_limit or DEFAULT_FREE_HOURLY_LIMIT
    free_limit = tool.free_hourly_limit if (tool and tool.free_hourly_limit is not None) else default_free
    pro_limit = tool.pro_hourly_limit if tool else None
    concurrent_limit = tool.concurrent_job_limit if tool else 2

    limit = pro_limit if is_pro else free_limit
    return {
        "tool_slug": tool_slug,
        "tool_name": tool.name if tool else tool_slug.replace("-", " ").title(),
        "tier": "pro" if is_pro else "free",
        "is_unlimited": is_pro and pro_limit is None,
        "limit": limit,
        "concurrent_limit": concurrent_limit,
        "window_minutes": ROLLING_WINDOW_MINUTES,
    }


def _active_events_query(
    db: Session,
    tool_slug: str,
    now: datetime,
    user_id: Optional[uuid.UUID],
    guest_session_id: Optional[uuid.UUID],
):
    q = db.query(UsageEvent).filter(
        UsageEvent.tool_slug == tool_slug,
        UsageEvent.status.in_(["reserved", "completed"]),
        UsageEvent.window_expires_at > now,
    )
    if user_id is not None:
        q = q.filter(UsageEvent.user_id == user_id)
    elif guest_session_id is not None:
        q = q.filter(UsageEvent.guest_session_id == guest_session_id)
    else:
        return None
    return q.order_by(UsageEvent.window_expires_at.asc())


def check_tool_quota(
    db: Session,
    tool_slug: str,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    """Returns authoritative per-tool rolling 60-minute quota status."""
    now = datetime.now(timezone.utc)
    meta = _resolve_tool_limit(db, tool_slug, user_id)

    if meta["is_unlimited"]:
        return {
            **meta,
            "used": 0,
            "remaining": None,
            "allowed": True,
            "next_available_at": None,
            "retry_after_seconds": 0,
            "server_time": now.isoformat(),
        }

    q = _active_events_query(db, tool_slug, now, user_id, guest_session_id)
    events = q.all() if q is not None else []
    used = len(events)
    limit = int(meta["limit"] or 0)
    remaining = max(0, limit - used)
    allowed = used < limit

    next_available_at = None
    retry_after_seconds = 0
    if not allowed and events:
        earliest_expiry = _ensure_tz(events[0].window_expires_at)
        next_available_at = earliest_expiry.isoformat()
        retry_after_seconds = max(0, int((earliest_expiry - now).total_seconds()))

    return {
        **meta,
        "used": used,
        "remaining": remaining,
        "allowed": allowed,
        "next_available_at": next_available_at,
        "retry_after_seconds": retry_after_seconds,
        "server_time": now.isoformat(),
    }


def reserve_tool_quota(
    db: Session,
    tool_slug: str,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
    idempotency_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Atomically reserves a quota slot before processing starts.
    Idempotent by idempotency_key. Logs limit_exceeded events when blocked.
    """
    if user_id is None and guest_session_id is None:
        raise ValueError("Either user_id or guest_session_id is required.")

    if idempotency_key:
        existing = (
            db.query(UsageEvent)
            .filter(UsageEvent.idempotency_key == idempotency_key)
            .first()
        )
        if existing:
            status_info = check_tool_quota(db, tool_slug, user_id, guest_session_id)
            return {
                "reservation_id": str(existing.id),
                "reserved": existing.status in ("reserved", "completed"),
                "duplicate": True,
                "quota": status_info,
            }

    now = datetime.now(timezone.utc)
    status_info = check_tool_quota(db, tool_slug, user_id, guest_session_id)

    # Check concurrent active reservations for fair-use protection
    active_reserved_q = db.query(UsageEvent).filter(
        UsageEvent.tool_slug == tool_slug,
        UsageEvent.status == "reserved",
        UsageEvent.window_expires_at > now,
    )
    if user_id is not None:
        active_reserved_q = active_reserved_q.filter(UsageEvent.user_id == user_id)
    else:
        active_reserved_q = active_reserved_q.filter(UsageEvent.guest_session_id == guest_session_id)

    if active_reserved_q.count() >= int(status_info["concurrent_limit"]):
        return {
            "reservation_id": None,
            "reserved": False,
            "reason": "CONCURRENT_LIMIT_REACHED",
            "quota": status_info,
        }

    if not status_info["allowed"]:
        # Record limit_exceeded event for admin tool analytics (does not consume quota)
        db.add(
            UsageEvent(
                user_id=user_id,
                guest_session_id=None if user_id else guest_session_id,
                tool_slug=tool_slug,
                status="limit_exceeded",
                reserved_at=now,
                window_expires_at=now,
                created_at=now,
            )
        )
        db.commit()
        return {
            "reservation_id": None,
            "reserved": False,
            "reason": "QUOTA_EXCEEDED",
            "quota": status_info,
        }

    window_expires_at = now + timedelta(minutes=ROLLING_WINDOW_MINUTES)
    event = UsageEvent(
        user_id=user_id,
        guest_session_id=None if user_id else guest_session_id,
        tool_slug=tool_slug,
        status="reserved",
        idempotency_key=idempotency_key,
        reserved_at=now,
        window_expires_at=window_expires_at,
        created_at=now,
    )
    db.add(event)
    try:
        db.commit()
        db.refresh(event)
    except IntegrityError:
        db.rollback()
        if idempotency_key:
            existing = (
                db.query(UsageEvent)
                .filter(UsageEvent.idempotency_key == idempotency_key)
                .first()
            )
            if existing:
                return {
                    "reservation_id": str(existing.id),
                    "reserved": True,
                    "duplicate": True,
                    "quota": check_tool_quota(db, tool_slug, user_id, guest_session_id),
                }
        raise

    return {
        "reservation_id": str(event.id),
        "reserved": True,
        "duplicate": False,
        "quota": check_tool_quota(db, tool_slug, user_id, guest_session_id),
    }


def finalize_tool_quota(
    db: Session,
    reservation_id: uuid.UUID,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    event = db.query(UsageEvent).filter(UsageEvent.id == reservation_id).first()
    if not event:
        raise ValueError("Reservation not found.")
    if user_id and event.user_id and event.user_id != user_id:
        raise PermissionError("Not authorized for this reservation.")
    if not user_id and guest_session_id and event.guest_session_id and event.guest_session_id != guest_session_id:
        raise PermissionError("Not authorized for this reservation.")

    if event.status == "reserved":
        now = datetime.now(timezone.utc)
        event.status = "completed"
        event.finalized_at = now
        event.window_expires_at = now + timedelta(minutes=ROLLING_WINDOW_MINUTES)
        db.commit()

    return check_tool_quota(db, event.tool_slug, user_id, guest_session_id)


def release_tool_quota(
    db: Session,
    reservation_id: uuid.UUID,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
) -> Dict[str, Any]:
    event = db.query(UsageEvent).filter(UsageEvent.id == reservation_id).first()
    if not event:
        raise ValueError("Reservation not found.")
    if user_id and event.user_id and event.user_id != user_id:
        raise PermissionError("Not authorized for this reservation.")
    if not user_id and guest_session_id and event.guest_session_id and event.guest_session_id != guest_session_id:
        raise PermissionError("Not authorized for this reservation.")

    if event.status == "reserved":
        event.status = "released"
        event.finalized_at = datetime.now(timezone.utc)
        db.commit()

    return check_tool_quota(db, event.tool_slug, user_id, guest_session_id)


def migrate_guest_usage_to_user(
    db: Session,
    guest_session_id: uuid.UUID,
    user_id: uuid.UUID,
) -> int:
    """
    Preserves consumed guest usage when a guest signs in or registers.
    Never resets consumed quota!
    """
    events = (
        db.query(UsageEvent)
        .filter(UsageEvent.guest_session_id == guest_session_id)
        .all()
    )
    for ev in events:
        ev.user_id = user_id
        ev.guest_session_id = None
    if events:
        db.commit()
    return len(events)


def get_all_tools_quota(
    db: Session,
    user_id: Optional[uuid.UUID] = None,
    guest_session_id: Optional[uuid.UUID] = None,
) -> List[Dict[str, Any]]:
    tools = db.query(Tool).filter(Tool.enabled.is_(True)).order_by(Tool.sort_order.asc(), Tool.name.asc()).all()
    return [check_tool_quota(db, t.slug, user_id, guest_session_id) for t in tools]

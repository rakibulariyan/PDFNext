import json
import os
import threading
from datetime import datetime, timezone
from typing import Tuple
from app.core.config import settings
from app.queue.redis import get_redis_connection

_file_lock = threading.Lock()


def _current_month_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def _quota_file_path() -> str:
    root = settings.STORAGE_ROOT or "./storage/tmp"
    os.makedirs(root, exist_ok=True)
    return os.path.join(root, "adobe_monthly_usage.json")


def _read_file_usage(month_key: str) -> int:
    path = _quota_file_path()
    if not os.path.exists(path):
        return 0
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return max(0, int(data.get(month_key, 0)))
    except Exception:
        return 0


def _adjust_file_usage(month_key: str, delta: int) -> int:
    path = _quota_file_path()
    with _file_lock:
        data = {}
        if os.path.exists(path):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
            except Exception:
                data = {}
        current = max(0, int(data.get(month_key, 0)) + delta)
        data = {month_key: current}
        tmp_path = f"{path}.tmp"
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(data, f)
        os.replace(tmp_path, path)
        return current


def get_monthly_adobe_usage() -> int:
    """Returns current UTC calendar month's Adobe ExportPDF transaction count."""
    month_key = _current_month_key()
    try:
        conn = get_redis_connection()
        val = conn.get(f"pdfflow:adobe_tx:{month_key}")
        if val is not None:
            return max(0, int(val))
    except Exception:
        pass
    return _read_file_usage(month_key)


def can_use_adobe(limit: int | None = None) -> bool:
    """Read-only check whether current monthly Adobe usage is below the safety threshold."""
    cap = settings.ADOBE_MONTHLY_LIMIT if limit is None else limit
    if cap <= 0:
        return False
    return get_monthly_adobe_usage() < cap


def reserve_adobe_slot(limit: int | None = None) -> Tuple[bool, int]:
    """
    Atomically reserves an Adobe monthly quota slot before calling the API.
    Uses Redis INCR (rolling back via DECR if > limit) with locked file fallback.
    Returns (reserved, current_count).
    """
    cap = settings.ADOBE_MONTHLY_LIMIT if limit is None else limit
    if cap <= 0:
        return False, 0

    month_key = _current_month_key()
    try:
        conn = get_redis_connection()
        redis_key = f"pdfflow:adobe_tx:{month_key}"
        val = int(conn.incr(redis_key))
        conn.expire(redis_key, 60 * 60 * 24 * 35)
        if val > cap:
            conn.decr(redis_key)
            return False, cap
        _adjust_file_usage(month_key, 1)
        return True, val
    except Exception:
        with _file_lock:
            current = _read_file_usage(month_key)
            if current + 1 > cap:
                return False, current
        new_val = _adjust_file_usage(month_key, 1)
        if new_val > cap:
            _adjust_file_usage(month_key, -1)
            return False, cap
        return True, new_val


def release_adobe_slot() -> int:
    """Releases a previously reserved Adobe quota slot when an API call fails."""
    month_key = _current_month_key()
    new_file_val = _adjust_file_usage(month_key, -1)
    try:
        conn = get_redis_connection()
        redis_key = f"pdfflow:adobe_tx:{month_key}"
        val = int(conn.decr(redis_key))
        if val < 0:
            conn.set(redis_key, 0)
            return 0
        return val
    except Exception:
        return new_file_val

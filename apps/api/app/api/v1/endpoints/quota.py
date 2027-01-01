import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.auth_security import get_optional_current_user
from app.core.security import GUEST_COOKIE_NAME, hash_token
from app.db.session import get_db
from app.models.guest_session import GuestSession
from app.models.user import User
from app.services.quota_service import (
    check_tool_quota,
    finalize_tool_quota,
    get_all_tools_quota,
    release_tool_quota,
    reserve_tool_quota,
)

router = APIRouter()


class ReserveQuotaRequest(BaseModel):
    tool_slug: str = Field(..., min_length=1, max_length=100)
    idempotency_key: Optional[str] = Field(None, max_length=128)


class QuotaReservationActionRequest(BaseModel):
    reservation_id: uuid.UUID


def _resolve_owner(request: Request, db: Session, current_user: Optional[User]):
    if current_user:
        return current_user.id, None
    raw_guest = request.cookies.get(GUEST_COOKIE_NAME)
    if not raw_guest:
        return None, None
    guest = (
        db.query(GuestSession)
        .filter(GuestSession.token_hash == hash_token(raw_guest))
        .first()
    )
    return None, guest.id if guest else None


@router.get("/me")
def get_my_quota(
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    return {
        "tier": "pro" if any(t.get("tier") == "pro" for t in get_all_tools_quota(db, user_id, guest_id)[:1]) else "free",
        "tools": get_all_tools_quota(db, user_id, guest_id),
    }


@router.get("/tools/{tool_slug}")
def get_tool_quota(
    tool_slug: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    return check_tool_quota(db, tool_slug, user_id, guest_id)


@router.post("/reserve")
def reserve_quota(
    req: ReserveQuotaRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    if not user_id and not guest_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "error": {
                    "code": "SESSION_REQUIRED",
                    "message": "A guest or user session is required to reserve quota.",
                }
            },
        )
    res = reserve_tool_quota(
        db=db,
        tool_slug=req.tool_slug,
        user_id=user_id,
        guest_session_id=guest_id,
        idempotency_key=req.idempotency_key,
    )
    if not res["reserved"]:
        code = res.get("reason", "QUOTA_EXCEEDED")
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "error": {
                    "code": code,
                    "message": "You have reached the free usage limit for this tool.",
                },
                "quota": res["quota"],
            },
        )
    return res


@router.post("/finalize")
def finalize_quota(
    req: QuotaReservationActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    try:
        return finalize_tool_quota(db, req.reservation_id, user_id, guest_id)
    except ValueError:
        raise HTTPException(status_code=404, detail={"error": {"code": "RESERVATION_NOT_FOUND", "message": "Reservation not found."}})
    except PermissionError:
        raise HTTPException(status_code=403, detail={"error": {"code": "FORBIDDEN", "message": "Not authorized."}})


@router.post("/release")
def release_quota(
    req: QuotaReservationActionRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    user_id, guest_id = _resolve_owner(request, db, current_user)
    try:
        return release_tool_quota(db, req.reservation_id, user_id, guest_id)
    except ValueError:
        raise HTTPException(status_code=404, detail={"error": {"code": "RESERVATION_NOT_FOUND", "message": "Reservation not found."}})
    except PermissionError:
        raise HTTPException(status_code=403, detail={"error": {"code": "FORBIDDEN", "message": "Not authorized."}})

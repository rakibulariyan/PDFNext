import uuid
from datetime import datetime, timezone
from sqlalchemy import String, SmallInteger, BigInteger, DateTime, ForeignKey, CheckConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base

class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tool_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tools.id"), nullable=False
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=True
    )
    guest_session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("guest_sessions.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="queued"
    ) # queued, processing, completed, failed, cancelled, expired
    progress: Mapped[int] = mapped_column(SmallInteger, default=0, nullable=False)
    error_code: Mapped[str | None] = mapped_column(String(100), nullable=True)
    engine_used: Mapped[str | None] = mapped_column(String(40), nullable=True)
    input_bytes: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    output_bytes: Mapped[int] = mapped_column(BigInteger, default=0, nullable=False)
    queue_job_id: Mapped[str | None] = mapped_column(String(160), nullable=True)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )

    # Relationships
    tool = relationship("Tool", back_populates="jobs")
    user = relationship("User", back_populates="jobs")
    guest_session = relationship("GuestSession", back_populates="jobs")
    files = relationship("JobFile", back_populates="job", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(
            "(user_id IS NOT NULL AND guest_session_id IS NULL) OR (user_id IS NULL AND guest_session_id IS NOT NULL)",
            name="chk_jobs_single_owner"
        ),
        CheckConstraint("progress >= 0 AND progress <= 100", name="chk_jobs_progress_range"),
        Index("idx_jobs_guest_session_created", "guest_session_id", "created_at"),
        Index("idx_jobs_status_created", "status", "created_at"),
        Index("idx_jobs_expires_at", "expires_at"),
    )

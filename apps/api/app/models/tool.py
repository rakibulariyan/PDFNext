import uuid
from sqlalchemy import String, Boolean, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base

class Tool(Base):
    __tablename__ = "tools"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    processing_mode: Mapped[str] = mapped_column(String(20), nullable=False) # 'browser' | 'server'
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    max_file_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    max_files: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    timeout_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=120)
    free_hourly_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    pro_hourly_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    batch_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    concurrent_job_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    seo_title: Mapped[str | None] = mapped_column(Text, nullable=True)
    seo_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Relationships
    jobs = relationship("Job", back_populates="tool")

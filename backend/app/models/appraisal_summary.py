import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, ForeignKey, Integer, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class SummaryStatus(str, enum.Enum):
    DRAFT = "draft"
    GENERATED = "generated"
    MANAGER_REVIEWED = "manager_reviewed"
    FINALIZED = "finalized"


class AppraisalSummary(Base):
    __tablename__ = "appraisal_summaries"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    appraisal_period: Mapped[str] = mapped_column(
        String(50), nullable=False
    )  # e.g., "2025-2026"
    ai_generated_summary: Mapped[str] = mapped_column(Text, nullable=True)
    manager_comments: Mapped[str] = mapped_column(Text, nullable=True)
    strengths: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    areas_of_improvement: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    skill_recommendations: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    overall_rating: Mapped[int] = mapped_column(Integer, nullable=True)  # 1-5
    status: Mapped[SummaryStatus] = mapped_column(
        SQLEnum(SummaryStatus), default=SummaryStatus.DRAFT
    )
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    employee = relationship("Employee", back_populates="appraisal_summaries")

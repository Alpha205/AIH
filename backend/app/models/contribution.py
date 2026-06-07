import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, ForeignKey, Float, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class ContributionCategory(str, enum.Enum):
    PROJECT_DELIVERY = "project_delivery"
    BUG_FIX = "bug_fix"
    CODE_REVIEW = "code_review"
    MENTORING = "mentoring"
    INNOVATION = "innovation"
    PROCESS_IMPROVEMENT = "process_improvement"
    DOCUMENTATION = "documentation"
    LEADERSHIP = "leadership"
    CLIENT_ENGAGEMENT = "client_engagement"
    CERTIFICATION = "certification"
    COE = "coe"
    HACKATHON = "hackathon"
    TRAINING_CONDUCTED = "training_conducted"
    VOLUNTEER_ACTIVITY = "volunteer_activity"
    EVENT = "event"
    AWARD = "award"
    CLIENT_APPRECIATION = "client_appreciation"
    PEER_APPRECIATION = "peer_appreciation"
    OTHER = "other"


class ContributionSource(str, enum.Enum):
    JIRA = "jira"
    ZOHO = "zoho"
    SERVICENOW = "servicenow"
    MANUAL = "manual"
    EMAIL = "email"
    CERTIFICATION = "certification"
    APPRECIATION = "appreciation"


class ContributionStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    NEEDS_REVIEW = "needs_review"


class Contribution(Base):
    __tablename__ = "contributions"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    category: Mapped[ContributionCategory] = mapped_column(
        SQLEnum(ContributionCategory), nullable=False
    )
    source: Mapped[ContributionSource] = mapped_column(
        SQLEnum(ContributionSource), nullable=False
    )
    source_reference: Mapped[str] = mapped_column(
        String(500), nullable=True
    )  # Jira ticket ID, email ID, etc.
    project_name: Mapped[str] = mapped_column(String(255), nullable=True)
    status: Mapped[ContributionStatus] = mapped_column(
        SQLEnum(ContributionStatus), default=ContributionStatus.PENDING
    )
    impact_score: Mapped[float] = mapped_column(Float, nullable=True)
    contribution_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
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
    employee = relationship("Employee", back_populates="contributions")
    approval = relationship("Approval", back_populates="contribution", uselist=False)

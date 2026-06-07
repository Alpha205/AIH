import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, Float, Integer, Boolean
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AppraisalCriteria(Base):
    """Admin-configured criteria for scoring employees."""
    __tablename__ = "appraisal_criteria"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    weightage: Mapped[float] = mapped_column(Float, nullable=False)  # percentage out of 100
    category_key: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    # Maps to: org_contribution, project_contribution, certification, peer_appreciation,
    # client_appreciation, innovation, leadership, hackathon, training, volunteer, coe
    # Multiple categories can be mapped via category_keys (JSON array)
    category_keys: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array of ContributionCategory values
    designation: Mapped[str] = mapped_column(String(100), nullable=True)  # If set, applies only to this designation
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class DesignationKRA(Base):
    """KRA weightage configuration per designation/job title."""
    __tablename__ = "designation_kras"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    designation: Mapped[str] = mapped_column(String(100), nullable=False)
    kra_name: Mapped[str] = mapped_column(String(200), nullable=False)
    weightage: Mapped[float] = mapped_column(Float, nullable=False)  # percentage
    category_keys: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array of contribution category values
    description: Mapped[str] = mapped_column(Text, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

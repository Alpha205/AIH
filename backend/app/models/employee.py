import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class Role(str, enum.Enum):
    EMPLOYEE = "employee"
    MANAGER = "manager"
    PROJECT_MANAGER = "project_manager"
    HR = "hr"
    ADMIN = "admin"


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    department: Mapped[str] = mapped_column(String(100), nullable=True)
    designation: Mapped[str] = mapped_column(String(100), nullable=True)
    manager_id: Mapped[str] = mapped_column(String(36), nullable=True)
    role: Mapped[Role] = mapped_column(
        SQLEnum(Role), default=Role.EMPLOYEE, nullable=False
    )
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    jira_account_id: Mapped[str] = mapped_column(String(100), nullable=True)
    zoho_employee_id: Mapped[str] = mapped_column(String(100), nullable=True)
    skills: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array of skill strings
    # Profile fields
    phone: Mapped[str] = mapped_column(String(20), nullable=True)
    birthday: Mapped[str] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD
    blood_group: Mapped[str] = mapped_column(String(5), nullable=True)
    bio: Mapped[str] = mapped_column(Text, nullable=True)
    location: Mapped[str] = mapped_column(String(200), nullable=True)
    linkedin_url: Mapped[str] = mapped_column(String(300), nullable=True)
    github_url: Mapped[str] = mapped_column(String(300), nullable=True)
    profile_pic_url: Mapped[str] = mapped_column(String(500), nullable=True)
    emergency_contact: Mapped[str] = mapped_column(String(200), nullable=True)
    joining_date: Mapped[str] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    contributions = relationship("Contribution", back_populates="employee")
    certifications = relationship("Certification", back_populates="employee")
    appraisal_summaries = relationship("AppraisalSummary", back_populates="employee")

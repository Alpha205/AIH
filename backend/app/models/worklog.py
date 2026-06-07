import uuid
from datetime import datetime, timezone, date
from sqlalchemy import String, DateTime, Date, Text, ForeignKey, Float, Integer, Enum as SQLEnum, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship
import enum

from app.core.database import Base


class WorkCategory(str, enum.Enum):
    DEVELOPMENT = "development"
    BUG_FIXING = "bug_fixing"
    SUPPORT = "support"
    PRODUCTION_ISSUE = "production_issue"
    RESEARCH = "research"
    ARCHITECTURE = "architecture"
    DOCUMENTATION = "documentation"
    TESTING = "testing"
    DEPLOYMENT = "deployment"
    DEVOPS = "devops"
    DATABASE = "database"
    INTEGRATION = "integration"
    SECURITY = "security"
    PERFORMANCE_OPTIMIZATION = "performance_optimization"
    CODE_REVIEW = "code_review"
    MEETING = "meeting"
    PLANNING = "planning"
    MENTORING = "mentoring"
    OTHER = "other"


class ActivitySource(str, enum.Enum):
    MANUAL = "manual"
    GITHUB = "github"
    JIRA = "jira"
    AZURE_DEVOPS = "azure_devops"
    TEAMS = "teams"
    OUTLOOK = "outlook"
    SLACK = "slack"
    GOOGLE_CALENDAR = "google_calendar"
    AI_GENERATED = "ai_generated"


class ActivityType(str, enum.Enum):
    TASK_COMPLETED = "task_completed"
    TASK_IN_PROGRESS = "task_in_progress"
    MEETING = "meeting"
    DECISION = "decision"
    RISK = "risk"
    BLOCKER = "blocker"
    ACTION_ITEM = "action_item"
    FOLLOW_UP = "follow_up"
    REVIEW = "review"
    RESEARCH = "research"
    PRODUCTION_SUPPORT = "production_support"
    DOCUMENTATION = "documentation"
    DEPLOYMENT = "deployment"
    COMMUNICATION = "communication"


class WorklogEntry(Base):
    __tablename__ = "worklog_entries"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=True)
    category: Mapped[WorkCategory] = mapped_column(
        SQLEnum(WorkCategory), default=WorkCategory.OTHER
    )
    activity_type: Mapped[ActivityType] = mapped_column(
        SQLEnum(ActivityType), default=ActivityType.TASK_COMPLETED
    )
    source: Mapped[ActivitySource] = mapped_column(
        SQLEnum(ActivitySource), default=ActivitySource.MANUAL
    )
    source_reference: Mapped[str] = mapped_column(String(500), nullable=True)
    project_name: Mapped[str] = mapped_column(String(255), nullable=True)
    tags: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array of tags
    hours_spent: Mapped[float] = mapped_column(Float, nullable=True)
    activity_date: Mapped[date] = mapped_column(Date, nullable=False)
    start_time: Mapped[str] = mapped_column(String(10), nullable=True)  # HH:MM format
    end_time: Mapped[str] = mapped_column(String(10), nullable=True)
    is_auto_generated: Mapped[bool] = mapped_column(Boolean, default=False)
    ai_confidence: Mapped[float] = mapped_column(Float, nullable=True)  # 0-1
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    employee = relationship("Employee", backref="worklog_entries")


class DailySummary(Base):
    __tablename__ = "daily_summaries"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    summary_date: Mapped[date] = mapped_column(Date, nullable=False)
    ai_summary: Mapped[str] = mapped_column(Text, nullable=True)
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0)
    meetings_attended: Mapped[int] = mapped_column(Integer, default=0)
    hours_logged: Mapped[float] = mapped_column(Float, default=0.0)
    reviews_done: Mapped[int] = mapped_column(Integer, default=0)
    blockers: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    decisions: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    follow_ups: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    accomplishments: Mapped[str] = mapped_column(Text, nullable=True)  # JSON array
    productivity_score: Mapped[float] = mapped_column(Float, nullable=True)  # 0-100
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    employee = relationship("Employee", backref="daily_summaries")


class WeeklySummary(Base):
    __tablename__ = "weekly_summaries"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    week_start: Mapped[date] = mapped_column(Date, nullable=False)
    week_end: Mapped[date] = mapped_column(Date, nullable=False)
    ai_summary: Mapped[str] = mapped_column(Text, nullable=True)
    total_tasks: Mapped[int] = mapped_column(Integer, default=0)
    total_meetings: Mapped[int] = mapped_column(Integer, default=0)
    total_hours: Mapped[float] = mapped_column(Float, default=0.0)
    focus_hours: Mapped[float] = mapped_column(Float, default=0.0)
    meeting_hours: Mapped[float] = mapped_column(Float, default=0.0)
    delivery_rate: Mapped[float] = mapped_column(Float, nullable=True)  # percentage
    key_accomplishments: Mapped[str] = mapped_column(Text, nullable=True)  # JSON
    skills_demonstrated: Mapped[str] = mapped_column(Text, nullable=True)  # JSON
    productivity_score: Mapped[float] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    employee = relationship("Employee", backref="weekly_summaries")


class ProductivityMetrics(Base):
    __tablename__ = "productivity_metrics"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    metric_date: Mapped[date] = mapped_column(Date, nullable=False)
    tasks_per_day: Mapped[float] = mapped_column(Float, default=0)
    meetings_count: Mapped[int] = mapped_column(Integer, default=0)
    focus_hours: Mapped[float] = mapped_column(Float, default=0)
    deep_work_hours: Mapped[float] = mapped_column(Float, default=0)
    collaboration_hours: Mapped[float] = mapped_column(Float, default=0)
    delivery_rate: Mapped[float] = mapped_column(Float, default=0)
    review_participation: Mapped[int] = mapped_column(Integer, default=0)
    overall_score: Mapped[float] = mapped_column(Float, default=0)  # 0-100
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    employee = relationship("Employee", backref="productivity_metrics")


class TaskUpdate(Base):
    __tablename__ = "task_updates"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    worklog_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("worklog_entries.id", ondelete="CASCADE"), nullable=False
    )
    employee_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("employees.id"), nullable=False
    )
    update_text: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(50), nullable=True)  # in_progress, completed, blocked, etc.
    hours_spent: Mapped[float] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    worklog = relationship("WorklogEntry", backref="updates")
    employee = relationship("Employee")

import uuid
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, Text, Boolean, Enum as SQLEnum
from sqlalchemy.orm import Mapped, mapped_column
import enum

from app.core.database import Base


class ExtensionStatus(str, enum.Enum):
    CONNECTED = "connected"
    CONFIGURED = "configured"
    DISCONNECTED = "disconnected"
    ERROR = "error"


class Extension(Base):
    __tablename__ = "extensions"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    extension_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[ExtensionStatus] = mapped_column(
        SQLEnum(ExtensionStatus), default=ExtensionStatus.DISCONNECTED
    )
    config: Mapped[str] = mapped_column(Text, nullable=True)  # Encrypted JSON config
    connected_by: Mapped[str] = mapped_column(String(36), nullable=True)
    last_sync_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

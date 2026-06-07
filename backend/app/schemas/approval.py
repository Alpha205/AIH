from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.models.approval import ApprovalStatus


class ApprovalAction(BaseModel):
    status: ApprovalStatus
    comments: Optional[str] = None


class ApprovalResponse(BaseModel):
    id: str
    contribution_id: str
    manager_id: str
    status: ApprovalStatus
    comments: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True

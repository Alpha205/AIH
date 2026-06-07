from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.models.appraisal_summary import SummaryStatus


class GenerateSummaryRequest(BaseModel):
    appraisal_period: str  # e.g., "2025-2026"


class AppraisalSummaryResponse(BaseModel):
    id: str
    employee_id: str
    appraisal_period: str
    ai_generated_summary: Optional[str] = None
    manager_comments: Optional[str] = None
    strengths: Optional[str] = None
    areas_of_improvement: Optional[str] = None
    skill_recommendations: Optional[str] = None
    overall_rating: Optional[int] = None
    status: SummaryStatus
    generated_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ManagerReviewRequest(BaseModel):
    manager_comments: Optional[str] = None
    overall_rating: Optional[int] = None
    status: SummaryStatus = SummaryStatus.MANAGER_REVIEWED

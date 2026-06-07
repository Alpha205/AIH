from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.models.contribution import (
    ContributionCategory,
    ContributionSource,
    ContributionStatus,
)


class ContributionCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: ContributionCategory
    source: ContributionSource = ContributionSource.MANUAL
    source_reference: Optional[str] = None
    impact_score: Optional[float] = None
    project_name: Optional[str] = None
    contribution_date: datetime


class ContributionUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[ContributionCategory] = None
    impact_score: Optional[float] = None
    project_name: Optional[str] = None


class ContributionResponse(BaseModel):
    id: str
    employee_id: str
    title: str
    description: Optional[str] = None
    category: ContributionCategory
    source: ContributionSource
    source_reference: Optional[str] = None
    project_name: Optional[str] = None
    status: ContributionStatus
    impact_score: Optional[float] = None
    contribution_date: datetime
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ContributionListResponse(BaseModel):
    contributions: list[ContributionResponse]
    total: int
    page: int
    page_size: int

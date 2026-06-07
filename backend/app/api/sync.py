from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee
from app.schemas.contribution import ContributionResponse
from app.services.sync_service import SyncService

router = APIRouter(prefix="/sync", tags=["Data Sync"])


@router.post("/jira", response_model=list[ContributionResponse])
async def sync_jira(
    start_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: str = Query(..., description="End date (YYYY-MM-DD)"),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sync Jira contributions for the current user."""
    service = SyncService(db)
    contributions = await service.sync_jira_contributions(
        current_user, start_date, end_date
    )
    return contributions

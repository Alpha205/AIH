"""Badge counts for sidebar notifications."""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from pydantic import BaseModel

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.contribution import Contribution, ContributionStatus

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class BadgeCounts(BaseModel):
    pending_approvals: int
    my_pending: int
    my_needs_review: int


@router.get("/badges", response_model=BadgeCounts)
async def get_badge_counts(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get notification badge counts for sidebar."""
    # Pending approvals (for managers)
    pending_approvals = 0
    if current_user.role in [Role.MANAGER, Role.HR, Role.ADMIN]:
        emp_query = select(Employee.id).where(Employee.manager_id == current_user.id)
        emp_result = await db.execute(emp_query)
        emp_ids = [r[0] for r in emp_result.all()]
        if emp_ids:
            count = (await db.execute(
                select(func.count()).select_from(Contribution).where(
                    Contribution.employee_id.in_(emp_ids),
                    Contribution.status == ContributionStatus.PENDING,
                )
            )).scalar() or 0
            pending_approvals = count

    # My pending contributions
    my_pending = (await db.execute(
        select(func.count()).select_from(Contribution).where(
            Contribution.employee_id == current_user.id,
            Contribution.status == ContributionStatus.PENDING,
        )
    )).scalar() or 0

    # My returned/needs-review contributions
    my_needs_review = (await db.execute(
        select(func.count()).select_from(Contribution).where(
            Contribution.employee_id == current_user.id,
            Contribution.status == ContributionStatus.NEEDS_REVIEW,
        )
    )).scalar() or 0

    return BadgeCounts(
        pending_approvals=pending_approvals,
        my_pending=my_pending,
        my_needs_review=my_needs_review,
    )

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timezone
from typing import Optional

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.approval import Approval, ApprovalStatus
from app.models.contribution import Contribution, ContributionStatus
from app.schemas.approval import ApprovalAction, ApprovalResponse
from app.schemas.contribution import ContributionResponse, ContributionListResponse
from app.services.contribution_service import ContributionService
from pydantic import BaseModel

router = APIRouter(prefix="/approvals", tags=["Approvals"])


# ─── Extended schemas for approval views ───

class EmployeeBrief(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None

    class Config:
        from_attributes = True


class ApprovalHistoryItem(BaseModel):
    id: str
    status: ApprovalStatus
    comments: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    reviewer: Optional[EmployeeBrief] = None

    class Config:
        from_attributes = True


class ContributionWithEmployee(BaseModel):
    id: str
    employee_id: str
    employee: EmployeeBrief
    title: str
    description: Optional[str] = None
    category: str
    source: str
    source_reference: Optional[str] = None
    status: str
    impact_score: Optional[float] = None
    contribution_date: datetime
    created_at: datetime
    approval_history: list[ApprovalHistoryItem] = []

    class Config:
        from_attributes = True


class PendingApprovalsResponse(BaseModel):
    items: list[ContributionWithEmployee]
    total: int
    page: int
    page_size: int


# ─── Endpoints ───

@router.get("/pending", response_model=PendingApprovalsResponse)
async def get_pending_approvals(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    employee_id: Optional[str] = Query(None, description="Filter by specific reportee ID"),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get contributions pending approval with full employee details."""
    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can view approvals")

    # Get employees managed by this manager
    emp_query = select(Employee).where(Employee.manager_id == current_user.id)
    emp_result = await db.execute(emp_query)
    managed_employees = {e.id: e for e in emp_result.scalars().all()}

    if not managed_employees:
        return PendingApprovalsResponse(items=[], total=0, page=page, page_size=page_size)

    # Filter by specific employee if provided
    target_employee_ids = list(managed_employees.keys())
    if employee_id and employee_id in managed_employees:
        target_employee_ids = [employee_id]

    # Get pending contributions
    query = select(Contribution).where(
        Contribution.employee_id.in_(target_employee_ids),
        Contribution.status == ContributionStatus.PENDING,
    )

    count_query = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_query)).scalar()

    query = query.order_by(Contribution.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    contributions = result.scalars().all()

    # Build response with employee info
    items = []
    for c in contributions:
        emp = managed_employees[c.employee_id]
        items.append(ContributionWithEmployee(
            id=c.id,
            employee_id=c.employee_id,
            employee=EmployeeBrief(
                id=emp.id,
                full_name=emp.full_name,
                email=emp.email,
                department=emp.department,
                designation=emp.designation,
            ),
            title=c.title,
            description=c.description,
            category=c.category.value if hasattr(c.category, 'value') else c.category,
            source=c.source.value if hasattr(c.source, 'value') else c.source,
            source_reference=c.source_reference,
            status=c.status.value if hasattr(c.status, 'value') else c.status,
            impact_score=c.impact_score,
            contribution_date=c.contribution_date,
            created_at=c.created_at,
        ))

    return PendingApprovalsResponse(items=items, total=total, page=page, page_size=page_size)


@router.post("/{contribution_id}", response_model=ApprovalResponse)
async def approve_or_reject(
    contribution_id: str,
    action: ApprovalAction,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Approve, reject, or return a contribution with comments."""
    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can approve")

    service = ContributionService(db)
    contribution = await service.get_by_id(contribution_id)
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    # Map approval status to contribution status
    status_map = {
        ApprovalStatus.APPROVED: ContributionStatus.APPROVED,
        ApprovalStatus.REJECTED: ContributionStatus.REJECTED,
        ApprovalStatus.RETURNED: ContributionStatus.NEEDS_REVIEW,
    }
    contribution_status = status_map.get(action.status)
    if contribution_status:
        await service.update_status(contribution_id, contribution_status)

    # Create approval record
    approval = Approval(
        contribution_id=contribution_id,
        manager_id=current_user.id,
        status=action.status,
        comments=action.comments,
        reviewed_at=datetime.now(timezone.utc),
    )
    db.add(approval)
    await db.commit()
    await db.refresh(approval)

    return approval


@router.get("/past", response_model=PendingApprovalsResponse)
async def get_past_approvals(
    status_filter: Optional[str] = Query(None, description="Filter: approved, rejected, needs_review, or all"),
    employee_id: Optional[str] = Query(None, description="Filter by specific reportee ID"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get past (reviewed) contributions for the manager's team with status filter."""
    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can view approvals")

    # Get employees managed by this manager
    emp_query = select(Employee).where(Employee.manager_id == current_user.id)
    emp_result = await db.execute(emp_query)
    managed_employees = {e.id: e for e in emp_result.scalars().all()}

    if not managed_employees:
        return PendingApprovalsResponse(items=[], total=0, page=page, page_size=page_size)

    # Filter by specific employee if provided
    target_employee_ids = list(managed_employees.keys())
    if employee_id and employee_id in managed_employees:
        target_employee_ids = [employee_id]

    # Build query based on filter
    query = select(Contribution).where(
        Contribution.employee_id.in_(target_employee_ids),
    )

    if status_filter and status_filter != 'all':
        status_map = {
            'approved': ContributionStatus.APPROVED,
            'rejected': ContributionStatus.REJECTED,
            'needs_review': ContributionStatus.NEEDS_REVIEW,
            'pending': ContributionStatus.PENDING,
        }
        target_status = status_map.get(status_filter)
        if target_status:
            query = query.where(Contribution.status == target_status)
    else:
        # Default: show all non-pending (reviewed) items
        query = query.where(Contribution.status != ContributionStatus.PENDING)

    count_query = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_query)).scalar()

    query = query.order_by(Contribution.updated_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    contributions = result.scalars().all()

    # Build response with employee info and approval comments
    items = []
    for c in contributions:
        emp = managed_employees.get(c.employee_id)
        if not emp:
            continue

        # Fetch latest approval record for this contribution
        approval_result = await db.execute(
            select(Approval)
            .where(Approval.contribution_id == c.id)
            .order_by(Approval.created_at.desc())
            .limit(1)
        )
        approval = approval_result.scalar_one_or_none()

        approval_history = []
        if approval:
            approval_history.append(ApprovalHistoryItem(
                id=approval.id,
                status=approval.status,
                comments=approval.comments,
                reviewed_at=approval.reviewed_at,
                reviewer=None,
            ))

        items.append(ContributionWithEmployee(
            id=c.id,
            employee_id=c.employee_id,
            employee=EmployeeBrief(
                id=emp.id,
                full_name=emp.full_name,
                email=emp.email,
                department=emp.department,
                designation=emp.designation,
            ),
            title=c.title,
            description=c.description,
            category=c.category.value if hasattr(c.category, 'value') else c.category,
            source=c.source.value if hasattr(c.source, 'value') else c.source,
            source_reference=c.source_reference,
            status=c.status.value if hasattr(c.status, 'value') else c.status,
            impact_score=c.impact_score,
            contribution_date=c.contribution_date,
            created_at=c.created_at,
            approval_history=approval_history,
        ))

    return PendingApprovalsResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/history/{contribution_id}", response_model=list[ApprovalHistoryItem])
async def get_approval_history(
    contribution_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get approval history for a contribution (visible to both employee and manager)."""
    # Verify access: either the contribution owner or a manager
    service = ContributionService(db)
    contribution = await service.get_by_id(contribution_id)
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")

    is_owner = contribution.employee_id == current_user.id
    is_manager = current_user.role in [Role.MANAGER, Role.HR, Role.ADMIN]
    if not is_owner and not is_manager:
        raise HTTPException(status_code=403, detail="Access denied")

    # Fetch approval records
    result = await db.execute(
        select(Approval)
        .where(Approval.contribution_id == contribution_id)
        .order_by(Approval.created_at.desc())
    )
    approvals = result.scalars().all()

    # Attach reviewer info
    items = []
    for a in approvals:
        reviewer = None
        if a.manager_id:
            mgr_result = await db.execute(
                select(Employee).where(Employee.id == a.manager_id)
            )
            mgr = mgr_result.scalar_one_or_none()
            if mgr:
                reviewer = EmployeeBrief(
                    id=mgr.id,
                    full_name=mgr.full_name,
                    email=mgr.email,
                    department=mgr.department,
                    designation=mgr.designation,
                )
        items.append(ApprovalHistoryItem(
            id=a.id,
            status=a.status,
            comments=a.comments,
            reviewed_at=a.reviewed_at,
            reviewer=reviewer,
        ))

    return items

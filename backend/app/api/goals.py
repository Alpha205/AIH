"""Goal/OKR tracking endpoints."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
from pydantic import BaseModel
from datetime import date
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.goal import Goal, GoalStatus, GoalPriority

router = APIRouter(prefix="/goals", tags=["Goals"])


class GoalCreate(BaseModel):
    title: str
    description: Optional[str] = None
    key_results: Optional[list[str]] = None
    priority: GoalPriority = GoalPriority.MEDIUM
    target_date: Optional[date] = None
    quarter: Optional[str] = None


class GoalUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[GoalStatus] = None
    progress: Optional[int] = None
    key_results: Optional[list[str]] = None
    manager_comments: Optional[str] = None


class GoalResponse(BaseModel):
    id: str
    employee_id: str
    title: str
    description: Optional[str] = None
    key_results: Optional[list[str]] = None
    status: str
    priority: str
    progress: int
    target_date: Optional[date] = None
    quarter: Optional[str] = None
    manager_comments: Optional[str] = None
    created_at: str

    class Config:
        from_attributes = True


@router.post("/", response_model=GoalResponse)
async def create_goal(
    data: GoalCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new goal/OKR."""
    goal = Goal(
        employee_id=current_user.id,
        title=data.title,
        description=data.description,
        key_results=json.dumps(data.key_results) if data.key_results else None,
        priority=data.priority,
        target_date=data.target_date,
        quarter=data.quarter,
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    return _to_response(goal)


@router.get("/", response_model=list[GoalResponse])
async def list_goals(
    status: Optional[GoalStatus] = None,
    employee_id: Optional[str] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List goals. Employees see own, managers see team."""
    target_id = employee_id or current_user.id

    # Access check
    if target_id != current_user.id:
        if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
            raise HTTPException(status_code=403, detail="Access denied")

    query = select(Goal).where(Goal.employee_id == target_id)
    if status:
        query = query.where(Goal.status == status)
    query = query.order_by(Goal.created_at.desc())

    result = await db.execute(query)
    goals = result.scalars().all()
    return [_to_response(g) for g in goals]


@router.put("/{goal_id}", response_model=GoalResponse)
async def update_goal(
    goal_id: str,
    data: GoalUpdate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a goal. Owner updates progress/status, manager adds comments."""
    result = await db.execute(select(Goal).where(Goal.id == goal_id))
    goal = result.scalar_one_or_none()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")

    # Owner or manager can update
    is_owner = goal.employee_id == current_user.id
    is_manager = current_user.role in [Role.MANAGER, Role.HR, Role.ADMIN]
    if not is_owner and not is_manager:
        raise HTTPException(status_code=403, detail="Access denied")

    if data.title is not None:
        goal.title = data.title
    if data.description is not None:
        goal.description = data.description
    if data.status is not None:
        goal.status = data.status
    if data.progress is not None:
        goal.progress = min(max(data.progress, 0), 100)
    if data.key_results is not None:
        goal.key_results = json.dumps(data.key_results)
    if data.manager_comments is not None:
        goal.manager_comments = data.manager_comments

    await db.commit()
    await db.refresh(goal)
    return _to_response(goal)


@router.delete("/{goal_id}")
async def delete_goal(
    goal_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a goal."""
    result = await db.execute(select(Goal).where(Goal.id == goal_id))
    goal = result.scalar_one_or_none()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found")
    if goal.employee_id != current_user.id and current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Access denied")

    await db.delete(goal)
    await db.commit()
    return {"status": "deleted"}


@router.post("/sync/zoho", response_model=list[GoalResponse])
async def sync_goals_from_zoho(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sync goals from Zoho People for the current user."""
    if not current_user.zoho_employee_id:
        raise HTTPException(status_code=400, detail="No Zoho employee ID linked to your account. Ask admin to configure Zoho extension.")

    try:
        from app.integrations.zoho_client import ZohoClient
        zoho = ZohoClient()
        zoho_goals = await zoho.get_goals(current_user.zoho_employee_id)
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Failed to fetch from Zoho: {str(e)[:200]}")

    # Parse Zoho goals and create local records
    new_goals = []
    if isinstance(zoho_goals, dict):
        # Zoho returns nested response
        records = zoho_goals.get("response", {}).get("result", [])
        if isinstance(records, list):
            zoho_goals = records
        else:
            zoho_goals = []

    for zg in zoho_goals:
        # Extract fields from Zoho goal format
        if isinstance(zg, dict):
            title = zg.get("Goal Name") or zg.get("goalName") or zg.get("title") or str(zg)[:100]
            description = zg.get("Description") or zg.get("description") or ""
            status_raw = (zg.get("Status") or zg.get("status") or "not_started").lower()
            target_date_raw = zg.get("Due Date") or zg.get("dueDate") or None

            # Map Zoho status to local
            status_map = {
                "completed": GoalStatus.COMPLETED,
                "in progress": GoalStatus.IN_PROGRESS,
                "not started": GoalStatus.NOT_STARTED,
                "on hold": GoalStatus.ON_HOLD,
            }
            status = status_map.get(status_raw, GoalStatus.NOT_STARTED)

            # Check if goal already exists (by title match)
            existing = await db.execute(
                select(Goal).where(
                    Goal.employee_id == current_user.id,
                    Goal.title == title,
                )
            )
            if existing.scalar_one_or_none():
                continue

            # Parse target date
            target_date = None
            if target_date_raw:
                try:
                    from datetime import datetime as dt
                    target_date = dt.strptime(target_date_raw, "%Y-%m-%d").date()
                except (ValueError, TypeError):
                    try:
                        target_date = dt.strptime(target_date_raw, "%d-%b-%Y").date()
                    except (ValueError, TypeError):
                        pass

            goal = Goal(
                employee_id=current_user.id,
                title=title,
                description=description,
                status=status,
                priority=GoalPriority.MEDIUM,
                target_date=target_date,
                quarter=f"Q{((target_date.month - 1) // 3) + 1}-{target_date.year}" if target_date else None,
            )
            db.add(goal)
            new_goals.append(goal)

    await db.commit()
    for g in new_goals:
        await db.refresh(g)

    return [_to_response(g) for g in new_goals]


def _to_response(g: Goal) -> GoalResponse:
    kr = None
    if g.key_results:
        try:
            kr = json.loads(g.key_results)
        except (json.JSONDecodeError, TypeError):
            kr = None
    return GoalResponse(
        id=g.id,
        employee_id=g.employee_id,
        title=g.title,
        description=g.description,
        key_results=kr,
        status=g.status.value if hasattr(g.status, 'value') else g.status,
        priority=g.priority.value if hasattr(g.priority, 'value') else g.priority,
        progress=g.progress,
        target_date=g.target_date,
        quarter=g.quarter,
        manager_comments=g.manager_comments,
        created_at=str(g.created_at),
    )

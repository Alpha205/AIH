from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete as sql_delete
from typing import Optional
from pydantic import BaseModel
from datetime import datetime

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.project import Project, ProjectMember
from app.models.worklog import WorklogEntry

router = APIRouter(prefix="/projects", tags=["Projects"])


# ─── Schemas ───

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class MemberAdd(BaseModel):
    employee_id: str
    is_project_manager: bool = False


class EmployeeBrief(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str

    class Config:
        from_attributes = True


class ProjectMemberResponse(BaseModel):
    id: str
    employee_id: str
    employee: EmployeeBrief
    is_project_manager: bool
    added_at: datetime

    class Config:
        from_attributes = True


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    is_active: bool
    created_by: str
    created_at: datetime
    members_count: int = 0
    project_managers: list[str] = []

    class Config:
        from_attributes = True


class ProjectDetailResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    is_active: bool
    created_by: str
    created_at: datetime
    members: list[ProjectMemberResponse] = []

    class Config:
        from_attributes = True


# ─── Helpers ───

def _can_manage_projects(user: Employee) -> bool:
    """Admins can create/delete projects. Project managers can manage their own projects."""
    return user.role in [Role.ADMIN, Role.PROJECT_MANAGER]


# ─── Endpoints ───

@router.get("/", response_model=list[ProjectResponse])
async def list_projects(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all projects. Admins see all, others see projects they belong to."""
    if current_user.role == Role.ADMIN:
        result = await db.execute(select(Project).order_by(Project.name))
    else:
        # Get projects user is a member of
        member_project_ids = select(ProjectMember.project_id).where(
            ProjectMember.employee_id == current_user.id
        )
        result = await db.execute(
            select(Project).where(Project.id.in_(member_project_ids)).order_by(Project.name)
        )

    projects = result.scalars().all()
    items = []
    for p in projects:
        # Get member count and PM names
        members_result = await db.execute(
            select(ProjectMember).where(ProjectMember.project_id == p.id)
        )
        members = members_result.scalars().all()
        pm_names = []
        for m in members:
            if m.is_project_manager:
                emp_result = await db.execute(select(Employee).where(Employee.id == m.employee_id))
                emp = emp_result.scalar_one_or_none()
                if emp:
                    pm_names.append(emp.full_name)

        items.append(ProjectResponse(
            id=p.id,
            name=p.name,
            description=p.description,
            is_active=p.is_active,
            created_by=p.created_by,
            created_at=p.created_at,
            members_count=len(members),
            project_managers=pm_names,
        ))

    return items


@router.post("/", response_model=ProjectResponse, status_code=201)
async def create_project(
    data: ProjectCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a project. Admins only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can create projects")

    # Check name uniqueness
    existing = await db.execute(select(Project).where(func.lower(Project.name) == data.name.lower()))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Project with this name already exists")

    project = Project(
        name=data.name,
        description=data.description,
        created_by=current_user.id,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)

    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        is_active=project.is_active,
        created_by=project.created_by,
        created_at=project.created_at,
        members_count=0,
        project_managers=[],
    )


@router.get("/{project_id}", response_model=ProjectDetailResponse)
async def get_project(
    project_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get project details with members."""
    project = await db.execute(select(Project).where(Project.id == project_id))
    project = project.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Check access
    if current_user.role != Role.ADMIN:
        member_check = await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.employee_id == current_user.id,
            )
        )
        if not member_check.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="You are not a member of this project")

    # Get members with employee info
    members_result = await db.execute(
        select(ProjectMember).where(ProjectMember.project_id == project_id)
    )
    members = members_result.scalars().all()

    member_responses = []
    for m in members:
        emp_result = await db.execute(select(Employee).where(Employee.id == m.employee_id))
        emp = emp_result.scalar_one_or_none()
        if emp:
            member_responses.append(ProjectMemberResponse(
                id=m.id,
                employee_id=m.employee_id,
                employee=EmployeeBrief(
                    id=emp.id,
                    full_name=emp.full_name,
                    email=emp.email,
                    department=emp.department,
                    designation=emp.designation,
                    role=emp.role.value if hasattr(emp.role, 'value') else emp.role,
                ),
                is_project_manager=m.is_project_manager,
                added_at=m.added_at,
            ))

    return ProjectDetailResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        is_active=project.is_active,
        created_by=project.created_by,
        created_at=project.created_at,
        members=member_responses,
    )


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: str,
    data: ProjectUpdate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a project. Admins only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can update projects")

    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    if data.name is not None:
        project.name = data.name
    if data.description is not None:
        project.description = data.description
    if data.is_active is not None:
        project.is_active = data.is_active

    await db.commit()
    await db.refresh(project)

    return ProjectResponse(
        id=project.id, name=project.name, description=project.description,
        is_active=project.is_active, created_by=project.created_by,
        created_at=project.created_at, members_count=0, project_managers=[],
    )


@router.delete("/{project_id}", status_code=204)
async def delete_project(
    project_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a project. Admins only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can delete projects")

    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    await db.delete(project)
    await db.commit()
    return None


@router.post("/{project_id}/members", status_code=201)
async def add_member(
    project_id: str,
    data: MemberAdd,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add a member to a project. Admins and project managers can add."""
    # Check permission
    if current_user.role == Role.ADMIN:
        pass
    else:
        pm_check = await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.employee_id == current_user.id,
                ProjectMember.is_project_manager == True,
            )
        )
        if not pm_check.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="Only admins or project managers can add members")

    # Check project exists
    proj = await db.execute(select(Project).where(Project.id == project_id))
    if not proj.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Project not found")

    # Check employee exists
    emp = await db.execute(select(Employee).where(Employee.id == data.employee_id))
    if not emp.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Employee not found")

    # Check not already a member
    existing = await db.execute(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.employee_id == data.employee_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Employee is already a member")

    member = ProjectMember(
        project_id=project_id,
        employee_id=data.employee_id,
        is_project_manager=data.is_project_manager,
    )
    db.add(member)
    await db.commit()
    return {"status": "added"}


@router.delete("/{project_id}/members/{employee_id}", status_code=204)
async def remove_member(
    project_id: str,
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove a member from a project."""
    if current_user.role == Role.ADMIN:
        pass
    else:
        pm_check = await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.employee_id == current_user.id,
                ProjectMember.is_project_manager == True,
            )
        )
        if not pm_check.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="Only admins or project managers can remove members")

    result = await db.execute(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.employee_id == employee_id,
        )
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found")

    await db.delete(member)
    await db.commit()
    return None


@router.get("/{project_id}/stats")
async def get_project_stats(
    project_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get project summary stats. Accessible by all project members."""
    # Verify membership
    member_check = await db.execute(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.employee_id == current_user.id,
        )
    )
    if not member_check.scalar_one_or_none() and current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Not a project member")

    proj_result = await db.execute(select(Project).where(Project.id == project_id))
    project = proj_result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Get members
    members_result = await db.execute(
        select(ProjectMember.employee_id).where(ProjectMember.project_id == project_id)
    )
    member_ids = [r[0] for r in members_result.all()]

    # Get worklogs stats
    from datetime import timedelta, date as date_type
    from app.models.worklog import TaskUpdate

    today = date_type.today()
    week_ago = today - timedelta(days=7)

    worklogs_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id.in_(member_ids),
            WorklogEntry.project_name == project.name,
        )
    )
    all_worklogs = worklogs_result.scalars().all()

    total_hours = sum(w.hours_spent or 0 for w in all_worklogs)
    this_week = [w for w in all_worklogs if w.activity_date >= week_ago]
    week_hours = sum(w.hours_spent or 0 for w in this_week)

    # Get latest status from task updates
    wl_ids = [w.id for w in all_worklogs]
    status_counts = {"in_progress": 0, "completed": 0, "blocked": 0}
    if wl_ids:
        updates_result = await db.execute(
            select(TaskUpdate).where(TaskUpdate.worklog_id.in_(wl_ids))
        )
        updates = updates_result.scalars().all()
        # Get latest status per worklog
        latest_status = {}
        for u in updates:
            if u.status:
                if u.worklog_id not in latest_status or u.created_at > latest_status[u.worklog_id][1]:
                    latest_status[u.worklog_id] = (u.status, u.created_at)
        for status, _ in latest_status.values():
            if status in status_counts:
                status_counts[status] += 1

    return {
        "total_tasks": len(all_worklogs),
        "total_hours": round(total_hours, 1),
        "week_tasks": len(this_week),
        "week_hours": round(week_hours, 1),
        "members_count": len(member_ids),
        "status": status_counts,
    }


@router.get("/{project_id}/worklogs")
async def get_project_worklogs(
    project_id: str,
    date_from: Optional[str] = Query(None, description="Filter from date (YYYY-MM-DD)"),
    date_to: Optional[str] = Query(None, description="Filter to date (YYYY-MM-DD)"),
    employee_id: Optional[str] = Query(None, description="Filter by employee ID"),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get worklogs for a project. PMs/Admins see all, members see only their own."""
    is_pm = False
    is_member = False

    if current_user.role == Role.ADMIN:
        is_pm = True
    else:
        # Check if PM
        pm_check = await db.execute(
            select(ProjectMember).where(
                ProjectMember.project_id == project_id,
                ProjectMember.employee_id == current_user.id,
                ProjectMember.is_project_manager == True,
            )
        )
        if pm_check.scalar_one_or_none():
            is_pm = True
        else:
            # Check if regular member
            member_check = await db.execute(
                select(ProjectMember).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.employee_id == current_user.id,
                )
            )
            if member_check.scalar_one_or_none():
                is_member = True

    if not is_pm and not is_member:
        raise HTTPException(status_code=403, detail="You are not a member of this project")

    # Regular members can only see their own worklogs
    if is_member and not is_pm:
        employee_id = current_user.id

    # Get project name
    proj_result = await db.execute(select(Project).where(Project.id == project_id))
    project = proj_result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Get member IDs
    members_result = await db.execute(
        select(ProjectMember.employee_id).where(ProjectMember.project_id == project_id)
    )
    member_ids = [r[0] for r in members_result.all()]

    if not member_ids:
        return {"project_name": project.name, "worklogs": [], "total": 0}

    # Build query with filters
    from app.models.worklog import TaskUpdate
    from datetime import date as date_type

    target_ids = member_ids
    if employee_id and employee_id in member_ids:
        target_ids = [employee_id]

    query = select(WorklogEntry).where(
        WorklogEntry.employee_id.in_(target_ids),
        WorklogEntry.project_name == project.name,
    )

    if date_from:
        try:
            query = query.where(WorklogEntry.activity_date >= date_type.fromisoformat(date_from))
        except ValueError:
            pass
    if date_to:
        try:
            query = query.where(WorklogEntry.activity_date <= date_type.fromisoformat(date_to))
        except ValueError:
            pass

    query = query.order_by(WorklogEntry.activity_date.desc()).limit(200)
    worklogs_result = await db.execute(query)
    worklogs = worklogs_result.scalars().all()

    # Get employee names
    emp_result = await db.execute(select(Employee).where(Employee.id.in_(member_ids)))
    emp_map = {e.id: e.full_name for e in emp_result.scalars().all()}

    # Get task updates for these worklogs
    worklog_ids = [w.id for w in worklogs]
    updates_map: dict = {}
    if worklog_ids:
        updates_result = await db.execute(
            select(TaskUpdate).where(TaskUpdate.worklog_id.in_(worklog_ids)).order_by(TaskUpdate.created_at.asc())
        )
        for u in updates_result.scalars().all():
            if u.worklog_id not in updates_map:
                updates_map[u.worklog_id] = []
            updates_map[u.worklog_id].append({
                "id": u.id,
                "update_text": u.update_text,
                "status": u.status,
                "hours_spent": u.hours_spent,
                "created_at": str(u.created_at),
            })

    items = []
    for w in worklogs:
        items.append({
            "id": w.id,
            "employee_id": w.employee_id,
            "employee_name": emp_map.get(w.employee_id, "Unknown"),
            "title": w.title,
            "description": w.description,
            "category": w.category.value if hasattr(w.category, 'value') else w.category,
            "hours_spent": w.hours_spent,
            "activity_date": str(w.activity_date),
            "updates": updates_map.get(w.id, []),
            "updates_count": len(updates_map.get(w.id, [])),
        })

    return {"project_name": project.name, "worklogs": items, "total": len(items)}

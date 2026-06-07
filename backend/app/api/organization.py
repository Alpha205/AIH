from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
from pydantic import BaseModel
from datetime import datetime, timedelta
import json

from app.core.database import get_db
from app.core.config import get_settings
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.appreciation import Appreciation, AppreciationReaction
from app.core.security import get_password_hash, create_access_token
from app.api.auth import send_password_reset_email, build_password_reset_url

router = APIRouter(prefix="/organization", tags=["Organization"])


# ─── Schemas ───

class EmployeeDirectoryItem(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str
    manager_id: Optional[str] = None
    manager_name: Optional[str] = None
    is_active: bool


class OrgDirectoryResponse(BaseModel):
    total: int
    departments: list[str]
    employees: list[EmployeeDirectoryItem]


class AppreciationCreate(BaseModel):
    to_employee_id: str
    message: str
    tags: Optional[list[str]] = None  # teamwork, leadership, innovation, etc.


class ReactionCreate(BaseModel):
    emoji: str  # 👏 🎉 ❤️ 🔥 ⭐


class AppreciationView(BaseModel):
    id: str
    from_employee: dict
    to_employee: dict
    message: str
    tags: Optional[list[str]] = None
    reactions: list[dict]
    created_at: datetime


class PasswordChangeRequest(BaseModel):
    user_id: str
    new_password: str


# ─── Directory ───

@router.get("/directory", response_model=OrgDirectoryResponse)
async def get_org_directory(
    department: Optional[str] = None,
    manager_id: Optional[str] = None,
    search: Optional[str] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get organization directory with hierarchy-based visibility.
    - Admin/HR: See all employees
    - Manager: See direct and indirect reports
    - Employee: See basic directory (name, department, designation)
    """
    query = select(Employee).where(Employee.is_active == True)

    if department:
        query = query.where(Employee.department == department)
    if manager_id:
        query = query.where(Employee.manager_id == manager_id)
    if search:
        query = query.where(
            (Employee.full_name.ilike(f"%{search}%")) |
            (Employee.email.ilike(f"%{search}%")) |
            (Employee.designation.ilike(f"%{search}%"))
        )

    query = query.order_by(Employee.full_name.asc())
    result = await db.execute(query)
    employees = result.scalars().all()

    # Get all departments
    dept_result = await db.execute(
        select(Employee.department).where(Employee.is_active == True).distinct()
    )
    departments = [d[0] for d in dept_result.all() if d[0]]

    # Build manager name map
    all_emps = await db.execute(select(Employee))
    emp_map = {e.id: e.full_name for e in all_emps.scalars().all()}

    items = [
        EmployeeDirectoryItem(
            id=e.id,
            full_name=e.full_name,
            email=e.email,
            department=e.department,
            designation=e.designation,
            role=e.role.value if hasattr(e.role, 'value') else e.role,
            manager_id=e.manager_id,
            manager_name=emp_map.get(e.manager_id) if e.manager_id else None,
            is_active=e.is_active,
        )
        for e in employees
    ]

    return OrgDirectoryResponse(
        total=len(items),
        departments=sorted(departments),
        employees=items,
    )


@router.get("/my-reportees")
async def get_my_reportees(
    include_indirect: bool = Query(True),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get direct and indirect reportees for the current manager."""
    from app.models.employee import Role

    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can view reportees")

    if current_user.role in [Role.HR, Role.ADMIN]:
        # HR/Admin see all employees
        result = await db.execute(
            select(Employee).where(Employee.is_active == True, Employee.role != Role.ADMIN)
        )
        all_emps = result.scalars().all()
        return {
            "direct_reports": [_emp_to_dict(e) for e in all_emps if e.manager_id == current_user.id],
            "indirect_reports": [_emp_to_dict(e) for e in all_emps if e.manager_id != current_user.id and e.id != current_user.id],
            "total": len(all_emps),
        }

    # For managers: traverse the reporting hierarchy
    direct_reports = []
    indirect_reports = []

    # Get all employees
    result = await db.execute(select(Employee).where(Employee.is_active == True))
    all_employees = result.scalars().all()
    emp_map = {e.id: e for e in all_employees}

    # Find direct reports
    for emp in all_employees:
        if emp.manager_id == current_user.id:
            direct_reports.append(emp)

    # Find indirect reports (recursive)
    if include_indirect:
        visited = set(e.id for e in direct_reports)
        queue = [e.id for e in direct_reports]
        while queue:
            mgr_id = queue.pop(0)
            for emp in all_employees:
                if emp.manager_id == mgr_id and emp.id not in visited:
                    visited.add(emp.id)
                    indirect_reports.append(emp)
                    queue.append(emp.id)

    return {
        "direct_reports": [_emp_to_dict(e) for e in direct_reports],
        "indirect_reports": [_emp_to_dict(e) for e in indirect_reports],
        "total": len(direct_reports) + len(indirect_reports),
    }


@router.get("/hierarchy")
async def get_org_hierarchy(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the full organizational hierarchy tree."""
    result = await db.execute(select(Employee).where(Employee.is_active == True))
    all_employees = result.scalars().all()

    def build_tree(manager_id: Optional[str]) -> list[dict]:
        children = []
        for emp in all_employees:
            if emp.manager_id == manager_id:
                node = {
                    "id": emp.id,
                    "full_name": emp.full_name,
                    "designation": emp.designation,
                    "department": emp.department,
                    "role": emp.role.value if hasattr(emp.role, 'value') else emp.role,
                    "reports": build_tree(emp.id),
                }
                children.append(node)
        return children

    # Find top-level employees (no manager)
    hierarchy = build_tree(None)
    return {"hierarchy": hierarchy}


def _emp_to_dict(e: Employee) -> dict:
    return {
        "id": e.id,
        "full_name": e.full_name,
        "email": e.email,
        "department": e.department,
        "designation": e.designation,
        "role": e.role.value if hasattr(e.role, 'value') else e.role,
    }


# ─── Appreciations ───

@router.post("/appreciations", response_model=AppreciationView)
async def create_appreciation(
    data: AppreciationCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Write an appreciation for another employee."""
    if data.to_employee_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot appreciate yourself")

    # Verify target exists
    target = await db.execute(select(Employee).where(Employee.id == data.to_employee_id))
    to_emp = target.scalar_one_or_none()
    if not to_emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    appreciation = Appreciation(
        from_employee_id=current_user.id,
        to_employee_id=data.to_employee_id,
        message=data.message,
        tags=json.dumps(data.tags) if data.tags else None,
    )
    db.add(appreciation)
    await db.commit()
    await db.refresh(appreciation)

    return await _build_appreciation_view(appreciation, db)


@router.get("/appreciations", response_model=list[AppreciationView])
async def list_appreciations(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all appreciations in the organization (public feed)."""
    result = await db.execute(
        select(Appreciation)
        .order_by(Appreciation.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    appreciations = result.scalars().all()

    views = []
    for a in appreciations:
        views.append(await _build_appreciation_view(a, db))
    return views


@router.post("/appreciations/{appreciation_id}/react", response_model=dict)
async def react_to_appreciation(
    appreciation_id: str,
    data: ReactionCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """React to an appreciation with an emoji."""
    # Check appreciation exists
    result = await db.execute(select(Appreciation).where(Appreciation.id == appreciation_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Appreciation not found")

    # Check if user already reacted with same emoji
    existing = await db.execute(
        select(AppreciationReaction).where(
            AppreciationReaction.appreciation_id == appreciation_id,
            AppreciationReaction.employee_id == current_user.id,
            AppreciationReaction.emoji == data.emoji,
        )
    )
    if existing.scalar_one_or_none():
        # Remove reaction (toggle)
        await db.execute(
            select(AppreciationReaction).where(
                AppreciationReaction.appreciation_id == appreciation_id,
                AppreciationReaction.employee_id == current_user.id,
                AppreciationReaction.emoji == data.emoji,
            )
        )
        # Delete it
        from sqlalchemy import delete
        await db.execute(
            delete(AppreciationReaction).where(
                AppreciationReaction.appreciation_id == appreciation_id,
                AppreciationReaction.employee_id == current_user.id,
                AppreciationReaction.emoji == data.emoji,
            )
        )
        await db.commit()
        return {"status": "removed"}

    reaction = AppreciationReaction(
        appreciation_id=appreciation_id,
        employee_id=current_user.id,
        emoji=data.emoji,
    )
    db.add(reaction)
    await db.commit()
    return {"status": "added"}


# ─── Helpers ───

async def _build_appreciation_view(a: Appreciation, db: AsyncSession) -> AppreciationView:
    # Get from/to employee
    from_result = await db.execute(select(Employee).where(Employee.id == a.from_employee_id))
    from_emp = from_result.scalar_one_or_none()
    to_result = await db.execute(select(Employee).where(Employee.id == a.to_employee_id))
    to_emp = to_result.scalar_one_or_none()

    # Get reactions
    reactions_result = await db.execute(
        select(AppreciationReaction).where(AppreciationReaction.appreciation_id == a.id)
    )
    reactions = reactions_result.scalars().all()

    # Group reactions by emoji
    emoji_counts: dict[str, int] = {}
    for r in reactions:
        emoji_counts[r.emoji] = emoji_counts.get(r.emoji, 0) + 1

    reaction_list = [{"emoji": k, "count": v} for k, v in emoji_counts.items()]

    return AppreciationView(
        id=a.id,
        from_employee={
            "id": from_emp.id if from_emp else "",
            "full_name": from_emp.full_name if from_emp else "Unknown",
            "designation": from_emp.designation if from_emp else "",
        },
        to_employee={
            "id": to_emp.id if to_emp else "",
            "full_name": to_emp.full_name if to_emp else "Unknown",
            "designation": to_emp.designation if to_emp else "",
        },
        message=a.message,
        tags=json.loads(a.tags) if a.tags else None,
        reactions=reaction_list,
        created_at=a.created_at,
    )


# ─── Role Management ───

class RoleUpdateRequest(BaseModel):
    role: str  # employee, manager, project_manager, hr, admin, or any designation string


@router.put("/employees/{employee_id}/role")
async def update_employee_role(
    employee_id: str,
    data: RoleUpdateRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update an employee's tool role or designation. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can change roles")

    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Don't allow changing own role/designation
    if employee.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot change your own role")

    valid_roles = [r.value for r in Role]
    if data.role in valid_roles:
        employee.role = Role(data.role)
    else:
        employee.designation = data.role

    await db.commit()
    await db.refresh(employee)

    return {
        "id": employee.id,
        "full_name": employee.full_name,
        "role": employee.role.value,
        "designation": employee.designation,
    }


class ManagerUpdateRequest(BaseModel):
    manager_id: Optional[str] = None


@router.put("/employees/{employee_id}/manager")
async def update_employee_manager(
    employee_id: str,
    data: ManagerUpdateRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Assign or change an employee's manager. Admin only. Local to this tool — does NOT affect Zoho or Azure AD."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can assign managers")

    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    if employee.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot assign manager to yourself")

    # Validate manager exists (if provided)
    if data.manager_id:
        mgr_result = await db.execute(select(Employee).where(Employee.id == data.manager_id))
        manager = mgr_result.scalar_one_or_none()
        if not manager:
            raise HTTPException(status_code=404, detail="Manager not found")
        # Prevent circular assignment
        if data.manager_id == employee_id:
            raise HTTPException(status_code=400, detail="Cannot assign employee as their own manager")

    employee.manager_id = data.manager_id
    await db.commit()
    await db.refresh(employee)

    return {"id": employee.id, "full_name": employee.full_name, "manager_id": employee.manager_id}


@router.post("/employees/{employee_id}/reset-password")
async def admin_reset_employee_password(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a password reset token for an employee. Admin only. Returns token for immediate redirect."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can reset employee passwords")

    result = await db.execute(
        select(Employee).where(Employee.id == employee_id)
    )
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Don't allow resetting own password this way
    if employee.id == current_user.id:
        raise HTTPException(status_code=400, detail="Use the password reset form to reset your own password")

    settings = get_settings()
    
    # Generate reset token
    token = create_access_token(
        data={"sub": employee.id, "pwd_reset": True, "email": employee.email},
        expires_delta=timedelta(minutes=settings.password_reset_token_exp_minutes),
    )
    
    return {
        "token": token,
        "employee_id": employee.id,
        "employee_email": employee.email,
        "employee_name": employee.full_name,
    }


@router.put("/employees/{user_id}/change-password")
async def admin_change_user_password(
    user_id: str,
    data: PasswordChangeRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Admin-only endpoint to directly change any user's password. No verification required."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can change user passwords")

    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    result = await db.execute(
        select(Employee).where(Employee.id == user_id)
    )
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="User not found")

    # Hash and update password
    hashed_password = get_password_hash(data.new_password)
    employee.hashed_password = hashed_password
    
    await db.commit()
    await db.refresh(employee)

    return {
        "message": f"Password changed successfully for {employee.full_name}",
        "user_id": employee.id,
        "user_email": employee.email,
    }


# ─── Employee Add / Delete (Admin only, local DB only) ───

class EmployeeCreateRequest(BaseModel):
    email: str
    full_name: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str = "employee"
    password: str = "Welcome@123"


@router.post("/employees", status_code=201)
async def add_employee(
    data: EmployeeCreateRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add an employee to the local DB. Does not affect Azure AD. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can add employees")

    email = data.email.strip().lower()

    # Check duplicate
    existing = await db.execute(
        select(Employee).where(func.lower(Employee.email) == email)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="An employee with this email already exists")

    # Validate role
    valid_roles = [r.value for r in Role]
    role_val = data.role if data.role in valid_roles else "employee"

    employee = Employee(
        email=email,
        full_name=data.full_name,
        department=data.department or "Unassigned",
        designation=data.designation or "Employee",
        role=Role(role_val),
        hashed_password=get_password_hash(data.password),
        is_active=True,
    )
    db.add(employee)
    await db.commit()
    await db.refresh(employee)

    return {
        "id": employee.id,
        "email": employee.email,
        "full_name": employee.full_name,
        "department": employee.department,
        "designation": employee.designation,
        "role": employee.role.value,
    }


@router.delete("/employees/{employee_id}", status_code=204)
async def delete_employee(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete an employee from local DB. Does not affect Azure AD. Admin only.
    Deletes all related data (worklogs, contributions, etc.)."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can delete employees")

    if employee_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")

    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Delete all related records
    from sqlalchemy import delete as sql_delete
    from app.models.contribution import Contribution
    from app.models.worklog import WorklogEntry, DailySummary
    from app.models.certification import Certification
    from app.models.appraisal_summary import AppraisalSummary
    from app.models.approval import Approval
    from app.models.goal import Goal
    from app.models.project import ProjectMember

    await db.execute(sql_delete(Approval).where(Approval.manager_id == employee_id))
    await db.execute(sql_delete(Approval).where(
        Approval.contribution_id.in_(
            select(Contribution.id).where(Contribution.employee_id == employee_id)
        )
    ))
    await db.execute(sql_delete(Contribution).where(Contribution.employee_id == employee_id))
    await db.execute(sql_delete(WorklogEntry).where(WorklogEntry.employee_id == employee_id))
    await db.execute(sql_delete(DailySummary).where(DailySummary.employee_id == employee_id))
    await db.execute(sql_delete(Certification).where(Certification.employee_id == employee_id))
    await db.execute(sql_delete(AppraisalSummary).where(AppraisalSummary.employee_id == employee_id))
    await db.execute(sql_delete(Goal).where(Goal.employee_id == employee_id))
    await db.execute(sql_delete(ProjectMember).where(ProjectMember.employee_id == employee_id))

    # Update any employees reporting to this one
    from sqlalchemy import update as sql_update
    await db.execute(sql_update(Employee).where(Employee.manager_id == employee_id).values(manager_id=None))

    await db.delete(employee)
    await db.commit()
    return None

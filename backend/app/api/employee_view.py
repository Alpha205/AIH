"""Endpoints to view an employee's dashboard."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import date, timedelta
from typing import Optional
from pydantic import BaseModel
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.contribution import Contribution, ContributionStatus
from app.models.certification import Certification
from app.models.worklog import WorklogEntry, DailySummary, ActivityType
from app.models.appreciation import Appreciation

router = APIRouter(prefix="/employees", tags=["Employee View"])


class EmployeeProfileResponse(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str
    manager_name: Optional[str] = None
    total_contributions: int
    approved_contributions: int
    pending_contributions: int
    rejected_contributions: int
    certifications: list[dict]
    recent_contributions: list[dict]
    worklog_summary: dict
    productivity_score: float
    appreciations_received: list[dict]
    skills: list[str]


class PublicProfileResponse(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str
    manager_name: Optional[str] = None
    appreciations_received: list[dict]
    skills: list[str]
    can_view_dashboard: bool


# ─── Profile Management (must be before /{employee_id} routes) ───

class ProfileResponse(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str
    manager_name: Optional[str] = None
    phone: Optional[str] = None
    birthday: Optional[str] = None
    blood_group: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    profile_pic_url: Optional[str] = None
    emergency_contact: Optional[str] = None
    joining_date: Optional[str] = None
    skills: list[str]
    created_at: str


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    birthday: Optional[str] = None
    blood_group: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    profile_pic_url: Optional[str] = None
    emergency_contact: Optional[str] = None
    joining_date: Optional[str] = None


class SkillsUpdateRequest(BaseModel):
    skills: list[str]


class SkillsResponse(BaseModel):
    skills: list[str]


def _build_profile_response(employee: Employee, manager_name: Optional[str], hide_emergency: bool = False) -> ProfileResponse:
    skills = []
    if employee.skills:
        try:
            skills = json.loads(employee.skills)
        except (json.JSONDecodeError, TypeError):
            pass
    return ProfileResponse(
        id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        role=employee.role.value if hasattr(employee.role, 'value') else employee.role,
        manager_name=manager_name,
        phone=employee.phone,
        birthday=employee.birthday,
        blood_group=employee.blood_group,
        bio=employee.bio,
        location=employee.location,
        linkedin_url=employee.linkedin_url,
        github_url=employee.github_url,
        profile_pic_url=employee.profile_pic_url,
        emergency_contact=None if hide_emergency else employee.emergency_contact,
        joining_date=employee.joining_date,
        skills=skills,
        created_at=str(employee.created_at),
    )


async def _get_manager_name(employee: Employee, db: AsyncSession) -> Optional[str]:
    if employee.manager_id:
        mgr_result = await db.execute(select(Employee).where(Employee.id == employee.manager_id))
        mgr = mgr_result.scalar_one_or_none()
        if mgr:
            return mgr.full_name
    return None


@router.get("/me/profile", response_model=ProfileResponse)
async def get_my_profile(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user's full profile."""
    manager_name = await _get_manager_name(current_user, db)
    return _build_profile_response(current_user, manager_name)


@router.put("/me/profile", response_model=ProfileResponse)
async def update_my_profile(
    data: ProfileUpdateRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user's profile details."""
    update_fields = data.model_dump(exclude_unset=True)
    for key, value in update_fields.items():
        if hasattr(current_user, key):
            setattr(current_user, key, value)
    await db.commit()
    await db.refresh(current_user)
    manager_name = await _get_manager_name(current_user, db)
    return _build_profile_response(current_user, manager_name)


@router.get("/me/skills", response_model=SkillsResponse)
async def get_my_skills(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user's self-declared skills."""
    skills = []
    if current_user.skills:
        try:
            skills = json.loads(current_user.skills)
        except (json.JSONDecodeError, TypeError):
            pass
    return SkillsResponse(skills=skills)


@router.put("/me/skills", response_model=SkillsResponse)
async def update_my_skills(
    data: SkillsUpdateRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user's skills."""
    cleaned = list(dict.fromkeys(s.strip() for s in data.skills if s.strip()))[:30]
    current_user.skills = json.dumps(cleaned)
    await db.commit()
    return SkillsResponse(skills=cleaned)


@router.post("/me/skills/add", response_model=SkillsResponse)
async def add_skill(
    skill: str = Query(..., min_length=1, max_length=50),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add a single skill."""
    existing = []
    if current_user.skills:
        try:
            existing = json.loads(current_user.skills)
        except (json.JSONDecodeError, TypeError):
            pass
    skill_clean = skill.strip()
    if skill_clean and skill_clean not in existing and len(existing) < 30:
        existing.append(skill_clean)
        current_user.skills = json.dumps(existing)
        await db.commit()
    return SkillsResponse(skills=existing)


@router.delete("/me/skills/remove", response_model=SkillsResponse)
async def remove_skill(
    skill: str = Query(...),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Remove a skill."""
    existing = []
    if current_user.skills:
        try:
            existing = json.loads(current_user.skills)
        except (json.JSONDecodeError, TypeError):
            pass
    existing = [s for s in existing if s != skill.strip()]
    current_user.skills = json.dumps(existing)
    await db.commit()
    return SkillsResponse(skills=existing)


# ─── Public Employee Routes (must be after /me routes) ───

@router.get("/{employee_id}/full-profile", response_model=ProfileResponse)
async def get_employee_full_profile(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get any employee's profile (visible to all authenticated users)."""
    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    manager_name = await _get_manager_name(employee, db)
    hide_emergency = employee.id != current_user.id
    return _build_profile_response(employee, manager_name, hide_emergency)


@router.get("/{employee_id}/profile", response_model=PublicProfileResponse)
async def get_employee_public_profile(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get public profile of any employee. Shows basic info + appreciations. Accessible by all."""
    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Manager name
    manager_name = None
    if employee.manager_id:
        mgr_result = await db.execute(select(Employee).where(Employee.id == employee.manager_id))
        mgr = mgr_result.scalar_one_or_none()
        if mgr:
            manager_name = mgr.full_name

    # Appreciations received
    app_result = await db.execute(
        select(Appreciation)
        .where(Appreciation.to_employee_id == employee_id)
        .order_by(Appreciation.created_at.desc())
        .limit(10)
    )
    appreciations = app_result.scalars().all()
    appreciations_data = []
    for a in appreciations:
        from_result = await db.execute(select(Employee).where(Employee.id == a.from_employee_id))
        from_emp = from_result.scalar_one_or_none()
        appreciations_data.append({
            "from_name": from_emp.full_name if from_emp else "Unknown",
            "message": a.message,
            "tags": json.loads(a.tags) if a.tags else [],
            "created_at": str(a.created_at),
        })

    # Skills from worklogs
    from app.models.worklog import WorklogEntry
    thirty_days_ago = date.today() - timedelta(days=90)
    wl_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == employee_id,
            WorklogEntry.activity_date >= thirty_days_ago,
        )
    )
    worklogs = wl_result.scalars().all()
    skills_set: set[str] = set()
    for w in worklogs:
        if w.tags:
            try:
                tags = json.loads(w.tags)
                skills_set.update(tags)
            except (json.JSONDecodeError, TypeError):
                pass

    # Certifications for skills
    cert_result = await db.execute(select(Certification).where(Certification.employee_id == employee_id))
    for c in cert_result.scalars().all():
        skills_set.add(c.issuing_organization)
    skills = sorted(list(skills_set))[:15]

    # Can the current user view this person's full dashboard?
    can_view = False
    if current_user.role in [Role.ADMIN, Role.HR]:
        can_view = True
    elif current_user.role == Role.MANAGER and (employee.manager_id == current_user.id or employee.id == current_user.id):
        can_view = True
    elif employee.id == current_user.id:
        can_view = True

    return PublicProfileResponse(
        id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        role=employee.role.value if hasattr(employee.role, 'value') else employee.role,
        manager_name=manager_name,
        appreciations_received=appreciations_data,
        skills=skills,
        can_view_dashboard=can_view,
    )


@router.get("/{employee_id}/dashboard", response_model=EmployeeProfileResponse)
async def get_employee_dashboard(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """View an employee's full dashboard. Accessible by their manager, HR, and admin."""
    # Get target employee
    result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    # Access check: admin/HR can see all, manager can see direct reportees
    # Employees can only see their own dashboard
    can_view_dashboard = False
    if current_user.role == Role.ADMIN or current_user.role == Role.HR:
        can_view_dashboard = True
    elif current_user.role == Role.MANAGER:
        # Manager can see their own + direct reportees
        if employee.id == current_user.id or employee.manager_id == current_user.id:
            can_view_dashboard = True
    else:
        # Employee can only see their own
        if employee.id == current_user.id:
            can_view_dashboard = True

    if not can_view_dashboard:
        raise HTTPException(
            status_code=403,
            detail="Access restricted. You can only view your own dashboard, your reportees, or you need manager/admin access."
        )

    # Get manager name
    manager_name = None
    if employee.manager_id:
        mgr_result = await db.execute(select(Employee).where(Employee.id == employee.manager_id))
        mgr = mgr_result.scalar_one_or_none()
        if mgr:
            manager_name = mgr.full_name

    # Contribution counts
    total = (await db.execute(
        select(func.count()).select_from(Contribution).where(Contribution.employee_id == employee_id)
    )).scalar() or 0
    approved = (await db.execute(
        select(func.count()).select_from(Contribution).where(
            Contribution.employee_id == employee_id, Contribution.status == ContributionStatus.APPROVED
        )
    )).scalar() or 0
    pending = (await db.execute(
        select(func.count()).select_from(Contribution).where(
            Contribution.employee_id == employee_id, Contribution.status == ContributionStatus.PENDING
        )
    )).scalar() or 0
    rejected = (await db.execute(
        select(func.count()).select_from(Contribution).where(
            Contribution.employee_id == employee_id, Contribution.status == ContributionStatus.REJECTED
        )
    )).scalar() or 0

    # Recent contributions (last 10)
    contrib_result = await db.execute(
        select(Contribution)
        .where(Contribution.employee_id == employee_id)
        .order_by(Contribution.contribution_date.desc())
        .limit(10)
    )
    recent_contribs = [
        {
            "id": c.id,
            "title": c.title,
            "category": c.category.value if hasattr(c.category, 'value') else c.category,
            "status": c.status.value if hasattr(c.status, 'value') else c.status,
            "contribution_date": str(c.contribution_date),
            "impact_score": c.impact_score,
        }
        for c in contrib_result.scalars().all()
    ]

    # Certifications
    cert_result = await db.execute(
        select(Certification).where(Certification.employee_id == employee_id)
    )
    certs = [
        {
            "name": c.name,
            "issuing_organization": c.issuing_organization,
            "issue_date": str(c.issue_date),
            "is_verified": c.is_verified,
        }
        for c in cert_result.scalars().all()
    ]

    # Worklog summary (last 30 days)
    today = date.today()
    thirty_days_ago = today - timedelta(days=30)
    wl_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == employee_id,
            WorklogEntry.activity_date >= thirty_days_ago,
        )
    )
    worklogs = wl_result.scalars().all()

    total_hours = sum(w.hours_spent or 0 for w in worklogs)
    total_tasks = sum(1 for w in worklogs if w.activity_type == ActivityType.TASK_COMPLETED)
    total_meetings = sum(1 for w in worklogs if w.activity_type == ActivityType.MEETING)
    days_active = len(set(str(w.activity_date) for w in worklogs))

    # Productivity score from daily summaries
    summary_result = await db.execute(
        select(DailySummary)
        .where(DailySummary.employee_id == employee_id)
        .order_by(DailySummary.summary_date.desc())
        .limit(7)
    )
    summaries = summary_result.scalars().all()
    avg_score = 0.0
    if summaries:
        scores = [s.productivity_score for s in summaries if s.productivity_score]
        avg_score = sum(scores) / len(scores) if scores else 0.0

    worklog_summary = {
        "total_hours_30d": round(total_hours, 1),
        "tasks_completed_30d": total_tasks,
        "meetings_30d": total_meetings,
        "days_active_30d": days_active,
        "total_entries_30d": len(worklogs),
    }

    # Appreciations received
    app_result = await db.execute(
        select(Appreciation)
        .where(Appreciation.to_employee_id == employee_id)
        .order_by(Appreciation.created_at.desc())
        .limit(10)
    )
    appreciations = app_result.scalars().all()
    appreciations_data = []
    for a in appreciations:
        from_result = await db.execute(select(Employee).where(Employee.id == a.from_employee_id))
        from_emp = from_result.scalar_one_or_none()
        appreciations_data.append({
            "from_name": from_emp.full_name if from_emp else "Unknown",
            "message": a.message,
            "tags": json.loads(a.tags) if a.tags else [],
            "created_at": str(a.created_at),
        })

    # Extract skills from worklog tags and certifications + employee's self-declared skills
    skills_set: set[str] = set()

    # Self-declared skills (from employee profile)
    if employee.skills:
        try:
            declared_skills = json.loads(employee.skills)
            if isinstance(declared_skills, list):
                skills_set.update(declared_skills)
        except (json.JSONDecodeError, TypeError):
            pass

    # Auto-extracted from worklogs
    for w in worklogs:
        if w.tags:
            try:
                tags = json.loads(w.tags)
                skills_set.update(tags)
            except (json.JSONDecodeError, TypeError):
                pass
    for c in certs:
        skills_set.add(c["issuing_organization"])
    skills = sorted(list(skills_set))[:20]

    return EmployeeProfileResponse(
        id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        role=employee.role.value if hasattr(employee.role, 'value') else employee.role,
        manager_name=manager_name,
        total_contributions=total,
        approved_contributions=approved,
        pending_contributions=pending,
        rejected_contributions=rejected,
        certifications=certs,
        recent_contributions=recent_contribs,
        worklog_summary=worklog_summary,
        productivity_score=round(avg_score, 1),
        appreciations_received=appreciations_data,
        skills=skills,
    )

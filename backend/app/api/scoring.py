"""Appraisal scoring engine - admin configures criteria, AI scores employees."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
from pydantic import BaseModel
from datetime import datetime, date as date_obj
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.appraisal_criteria import AppraisalCriteria, DesignationKRA
from app.models.contribution import Contribution, ContributionStatus, ContributionCategory
from app.models.certification import Certification
from app.models.appreciation import Appreciation

router = APIRouter(prefix="/scoring", tags=["Scoring"])


# ─── Schemas ───

class CriteriaCreate(BaseModel):
    name: str
    description: Optional[str] = None
    weightage: float  # percentage out of 100
    category_key: str
    category_keys: Optional[list[str]] = None  # Multiple categories
    designation: Optional[str] = None  # Designation-specific criteria
    sort_order: int = 0


class CriteriaResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    weightage: float
    category_key: str
    category_keys: Optional[list[str]] = None
    designation: Optional[str] = None
    sort_order: int
    is_active: bool

    class Config:
        from_attributes = True


class KRACreate(BaseModel):
    designation: str
    kra_name: str
    weightage: float
    category_keys: Optional[list[str]] = None
    description: Optional[str] = None
    sort_order: int = 0


class KRAResponse(BaseModel):
    id: str
    designation: str
    kra_name: str
    weightage: float
    category_keys: Optional[list[str]] = None
    description: Optional[str] = None
    sort_order: int
    is_active: bool

    class Config:
        from_attributes = True


class EmployeeScoreResponse(BaseModel):
    employee_id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    total_score: float  # 0-100
    performance_band: str  # high, mid, low
    breakdown: list[dict]  # per-criteria scores
    peer_rank: Optional[int] = None  # rank among same designation
    peer_total: Optional[int] = None  # total peers in designation
    contribution_percentage: Optional[float] = None  # percentage of designation contributions


class OrgScoresResponse(BaseModel):
    criteria: list[CriteriaResponse]
    scores: list[EmployeeScoreResponse]
    high_performers: int
    mid_performers: int
    low_performers: int


class DesignationScoresResponse(BaseModel):
    designation: str
    kras: list[KRAResponse]
    employees: list[EmployeeScoreResponse]
    total_contributions: int


# ─── Admin: Manage Criteria ───

@router.get("/criteria", response_model=list[CriteriaResponse])
async def list_criteria(
    designation: Optional[str] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all appraisal criteria, optionally filtered by designation."""
    query = select(AppraisalCriteria).where(AppraisalCriteria.is_active == True)
    if designation:
        query = query.where(
            (AppraisalCriteria.designation == designation) |
            (AppraisalCriteria.designation == None)
        )
    query = query.order_by(AppraisalCriteria.sort_order)
    result = await db.execute(query)
    criteria = result.scalars().all()
    return [_criteria_to_response(c) for c in criteria]


@router.post("/criteria", response_model=CriteriaResponse)
async def create_criteria(
    data: CriteriaCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or update appraisal criteria. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can manage criteria")

    # Check if category_key exists (for non-designation-specific)
    existing_query = select(AppraisalCriteria).where(
        AppraisalCriteria.category_key == data.category_key
    )
    if data.designation:
        existing_query = existing_query.where(AppraisalCriteria.designation == data.designation)
    existing = await db.execute(existing_query)
    criteria = existing.scalar_one_or_none()

    if criteria:
        criteria.name = data.name
        criteria.description = data.description
        criteria.weightage = data.weightage
        criteria.sort_order = data.sort_order
        criteria.designation = data.designation
        criteria.category_keys = json.dumps(data.category_keys) if data.category_keys else None
    else:
        criteria = AppraisalCriteria(
            name=data.name,
            description=data.description,
            weightage=data.weightage,
            category_key=data.category_key,
            category_keys=json.dumps(data.category_keys) if data.category_keys else None,
            designation=data.designation,
            sort_order=data.sort_order,
        )
        db.add(criteria)

    await db.commit()
    await db.refresh(criteria)
    return _criteria_to_response(criteria)


@router.delete("/criteria/{criteria_id}")
async def delete_criteria(
    criteria_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a criteria. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can manage criteria")

    result = await db.execute(select(AppraisalCriteria).where(AppraisalCriteria.id == criteria_id))
    criteria = result.scalar_one_or_none()
    if not criteria:
        raise HTTPException(status_code=404, detail="Criteria not found")

    criteria.is_active = False
    await db.commit()
    return {"status": "deleted"}


# ─── Designation KRAs ───

@router.get("/kras", response_model=list[KRAResponse])
async def list_kras(
    designation: Optional[str] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List KRAs, optionally filtered by designation."""
    query = select(DesignationKRA).where(DesignationKRA.is_active == True)
    if designation:
        query = query.where(DesignationKRA.designation == designation)
    query = query.order_by(DesignationKRA.designation, DesignationKRA.sort_order)
    result = await db.execute(query)
    kras = result.scalars().all()
    return [_kra_to_response(k) for k in kras]


@router.get("/kras/designations")
async def list_designations(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get all unique designations that have KRA configurations."""
    result = await db.execute(
        select(DesignationKRA.designation).where(DesignationKRA.is_active == True).distinct()
    )
    configured_designations = [row[0] for row in result.all()]

    # Also get all designations from employees
    emp_result = await db.execute(
        select(Employee.designation).where(Employee.is_active == True).distinct()
    )
    all_designations = [row[0] for row in emp_result.all() if row[0]]

    return {
        "configured": configured_designations,
        "all_employee_designations": all_designations,
    }


@router.post("/kras", response_model=KRAResponse)
async def create_kra(
    data: KRACreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create or update a KRA for a designation. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can manage KRAs")

    # Check for existing
    existing = await db.execute(
        select(DesignationKRA).where(
            DesignationKRA.designation == data.designation,
            DesignationKRA.kra_name == data.kra_name,
            DesignationKRA.is_active == True,
        )
    )
    kra = existing.scalar_one_or_none()

    if kra:
        kra.weightage = data.weightage
        kra.category_keys = json.dumps(data.category_keys) if data.category_keys else None
        kra.description = data.description
        kra.sort_order = data.sort_order
    else:
        kra = DesignationKRA(
            designation=data.designation,
            kra_name=data.kra_name,
            weightage=data.weightage,
            category_keys=json.dumps(data.category_keys) if data.category_keys else None,
            description=data.description,
            sort_order=data.sort_order,
        )
        db.add(kra)

    await db.commit()
    await db.refresh(kra)
    return _kra_to_response(kra)


@router.delete("/kras/{kra_id}")
async def delete_kra(
    kra_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a KRA. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can manage KRAs")

    result = await db.execute(select(DesignationKRA).where(DesignationKRA.id == kra_id))
    kra = result.scalar_one_or_none()
    if not kra:
        raise HTTPException(status_code=404, detail="KRA not found")

    kra.is_active = False
    await db.commit()
    return {"status": "deleted"}


@router.post("/kras/seed-defaults")
async def seed_default_kras(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Seed default KRA weightages per designation. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can seed KRAs")

    defaults = [
        # Associate Software Engineer
        ("Associate Software Engineer", "Project Contribution / Primary Responsibilities", 60,
         ["project_delivery", "bug_fix", "code_review", "documentation"]),
        ("Associate Software Engineer", "Organization or COE Contribution", 10,
         ["coe", "hackathon", "volunteer_activity", "event"]),
        ("Associate Software Engineer", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Associate Software Engineer", "Behaviour and Process Adherence", 10,
         ["process_improvement", "peer_appreciation"]),

        # Software Engineer
        ("Software Engineer", "Primary Responsibilities", 60,
         ["project_delivery", "bug_fix", "code_review", "documentation"]),
        ("Software Engineer", "Organization or COE Contribution", 20,
         ["coe", "hackathon", "volunteer_activity", "event"]),
        ("Software Engineer", "Training / Scale up / Leadership Qualities", 10,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Software Engineer", "Behaviour and Process Adherence", 10,
         ["process_improvement", "peer_appreciation"]),

        # Senior Software Engineer
        ("Senior Software Engineer", "Project Contribution / Primary Responsibilities", 55,
         ["project_delivery", "bug_fix", "code_review", "documentation", "innovation"]),
        ("Senior Software Engineer", "Organization or COE Contribution", 25,
         ["coe", "hackathon", "volunteer_activity", "event", "leadership"]),
        ("Senior Software Engineer", "Training / Scale up / Leadership Qualities", 10,
         ["certification", "training_conducted", "mentoring"]),
        ("Senior Software Engineer", "Behaviour and Process Adherence", 10,
         ["process_improvement", "peer_appreciation"]),

        # Lead Software Engineer
        ("Lead Software Engineer", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "bug_fix", "code_review", "documentation", "innovation"]),
        ("Lead Software Engineer", "Organization or COE Contribution", 30,
         ["coe", "hackathon", "volunteer_activity", "event", "leadership", "mentoring"]),
        ("Lead Software Engineer", "Training / Scale up / Leadership Qualities", 10,
         ["certification", "training_conducted"]),
        ("Lead Software Engineer", "Behaviour and Process Adherence", 10,
         ["process_improvement", "peer_appreciation"]),

        # Manager / Project Manager / Associate TPM
        ("Manager", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "client_engagement", "leadership"]),
        ("Manager", "Organization or COE Contribution", 20,
         ["coe", "hackathon", "volunteer_activity", "event", "process_improvement"]),
        ("Manager", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Manager", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        ("Project Manager", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "client_engagement", "leadership"]),
        ("Project Manager", "Organization or COE Contribution", 20,
         ["coe", "hackathon", "volunteer_activity", "event", "process_improvement"]),
        ("Project Manager", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Project Manager", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        ("Associate TPM", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "client_engagement", "leadership"]),
        ("Associate TPM", "Organization or COE Contribution", 20,
         ["coe", "hackathon", "volunteer_activity", "event", "process_improvement"]),
        ("Associate TPM", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Associate TPM", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        # Engineering Manager (same as Manager tier)
        ("Engineering Manager", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "client_engagement", "leadership"]),
        ("Engineering Manager", "Organization or COE Contribution", 20,
         ["coe", "hackathon", "volunteer_activity", "event", "process_improvement"]),
        ("Engineering Manager", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Engineering Manager", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        # Architect / Technical Managers and above
        ("Architect", "Project Contribution / Primary Responsibilities", 40,
         ["project_delivery", "innovation", "code_review", "documentation"]),
        ("Architect", "Organization or Practice Contribution", 30,
         ["coe", "hackathon", "volunteer_activity", "event", "leadership", "mentoring", "process_improvement"]),
        ("Architect", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Architect", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        ("Technical Manager", "Project Contribution / Primary Responsibilities", 40,
         ["project_delivery", "innovation", "code_review", "leadership"]),
        ("Technical Manager", "Organization or Practice Contribution", 30,
         ["coe", "hackathon", "volunteer_activity", "event", "leadership", "mentoring", "process_improvement"]),
        ("Technical Manager", "Training / Scale up / Leadership Qualities", 20,
         ["certification", "training_conducted", "mentoring", "innovation"]),
        ("Technical Manager", "Behaviour and Process Adherence", 10,
         ["peer_appreciation", "client_appreciation"]),

        # Tech Lead (same as Lead Software Engineer tier)
        ("Tech Lead", "Project Contribution / Primary Responsibilities", 50,
         ["project_delivery", "bug_fix", "code_review", "innovation"]),
        ("Tech Lead", "Organization or COE Contribution", 30,
         ["coe", "hackathon", "volunteer_activity", "event", "leadership", "mentoring"]),
        ("Tech Lead", "Training / Scale up / Leadership Qualities", 10,
         ["certification", "training_conducted"]),
        ("Tech Lead", "Behaviour and Process Adherence", 10,
         ["process_improvement", "peer_appreciation"]),
    ]

    created = 0
    for designation, kra_name, weightage, categories in defaults:
        existing = await db.execute(
            select(DesignationKRA).where(
                DesignationKRA.designation == designation,
                DesignationKRA.kra_name == kra_name,
            )
        )
        if not existing.scalar_one_or_none():
            db.add(DesignationKRA(
                designation=designation,
                kra_name=kra_name,
                weightage=weightage,
                category_keys=json.dumps(categories),
                sort_order=created,
            ))
            created += 1

    await db.commit()
    return {"status": "success", "created": created}


# ─── Scoring ───

@router.get("/employee/{employee_id}", response_model=EmployeeScoreResponse)
async def get_employee_score(
    employee_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get appraisal score for an employee."""
    emp_result = await db.execute(select(Employee).where(Employee.id == employee_id))
    employee = emp_result.scalar_one_or_none()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    can_view = False
    if current_user.role in [Role.ADMIN, Role.HR]:
        can_view = True
    elif current_user.role == Role.MANAGER and (employee.manager_id == current_user.id or employee.id == current_user.id):
        can_view = True
    elif employee.id == current_user.id:
        can_view = True

    if not can_view:
        raise HTTPException(status_code=403, detail="Access restricted")

    score_data = await _calculate_employee_score(employee, db)
    return score_data


@router.get("/org", response_model=OrgScoresResponse)
async def get_org_scores(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get all employee scores. Admin only. Optimized batch query."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can view org scores")

    criteria_result = await db.execute(
        select(AppraisalCriteria).where(AppraisalCriteria.is_active == True).order_by(AppraisalCriteria.sort_order)
    )
    criteria = criteria_result.scalars().all()

    emp_result = await db.execute(
        select(Employee).where(Employee.role != Role.ADMIN, Employee.is_active == True)
    )
    employees = emp_result.scalars().all()

    # Pre-fetch all KRAs
    kra_result = await db.execute(select(DesignationKRA).where(DesignationKRA.is_active == True))
    all_kras = kra_result.scalars().all()
    kras_by_designation: dict[str, list] = {}
    for k in all_kras:
        if k.designation not in kras_by_designation:
            kras_by_designation[k.designation] = []
        kras_by_designation[k.designation].append(k)

    # Pre-fetch all approved contributions (last 12 months) in one query
    from datetime import timedelta, timezone as tz
    twelve_months_ago = datetime.now(tz.utc) - timedelta(days=365)
    all_contribs_result = await db.execute(
        select(Contribution).where(
            Contribution.status == ContributionStatus.APPROVED,
            Contribution.contribution_date >= twelve_months_ago,
        )
    )
    all_contributions = all_contribs_result.scalars().all()
    contribs_by_employee: dict[str, list] = {}
    for c in all_contributions:
        if c.employee_id not in contribs_by_employee:
            contribs_by_employee[c.employee_id] = []
        contribs_by_employee[c.employee_id].append(c)

    # Pre-fetch cert counts
    from app.models.certification import Certification
    cert_result = await db.execute(
        select(Certification.employee_id, func.count().label('cnt')).group_by(Certification.employee_id)
    )
    cert_counts = {row[0]: row[1] for row in cert_result.all()}

    # Pre-fetch appreciation counts
    from app.models.appreciation import Appreciation
    app_result = await db.execute(
        select(Appreciation.to_employee_id, func.count().label('cnt')).group_by(Appreciation.to_employee_id)
    )
    appreciation_counts = {row[0]: row[1] for row in app_result.all()}

    # Pre-fetch project worklog hours
    from app.models.worklog import WorklogEntry
    wl_start = (datetime.now(tz.utc) - timedelta(days=365)).date()
    wl_result = await db.execute(
        select(
            WorklogEntry.employee_id,
            func.sum(WorklogEntry.hours_spent).label('total_hours')
        ).where(
            WorklogEntry.activity_date >= wl_start,
            WorklogEntry.project_name.isnot(None),
        ).group_by(WorklogEntry.employee_id)
    )
    project_hours_map = {row[0]: row[1] or 0 for row in wl_result.all()}

    # Calculate scores using pre-fetched data
    scores = []
    for emp in employees:
        emp_contribs = contribs_by_employee.get(emp.id, [])
        cert_count = cert_counts.get(emp.id, 0)
        app_count = appreciation_counts.get(emp.id, 0)
        proj_hours = project_hours_map.get(emp.id, 0)

        # Use KRAs if available for designation
        kras = kras_by_designation.get(emp.designation, []) if emp.designation else []

        if kras:
            score_data = _calculate_score_fast(emp, kras, emp_contribs, cert_count, app_count, proj_hours)
        else:
            # Fallback to generic criteria
            score_data = _calculate_score_generic(emp, criteria, emp_contribs, cert_count, app_count)

        scores.append(score_data)

    scores.sort(key=lambda x: x.total_score, reverse=True)

    high = sum(1 for s in scores if s.performance_band == 'high')
    mid = sum(1 for s in scores if s.performance_band == 'mid')
    low = sum(1 for s in scores if s.performance_band == 'low')

    return OrgScoresResponse(
        criteria=[_criteria_to_response(c) for c in criteria],
        scores=scores,
        high_performers=high,
        mid_performers=mid,
        low_performers=low,
    )


@router.get("/team", response_model=list[EmployeeScoreResponse])
async def get_team_scores(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get reportees' scores. Manager and above."""
    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can view team scores")

    if current_user.role == Role.ADMIN:
        emp_result = await db.execute(
            select(Employee).where(Employee.role == Role.EMPLOYEE, Employee.is_active == True)
        )
    else:
        emp_result = await db.execute(
            select(Employee).where(Employee.manager_id == current_user.id, Employee.is_active == True)
        )
    employees = emp_result.scalars().all()

    scores = []
    for emp in employees:
        score_data = await _calculate_employee_score(emp, db)
        scores.append(score_data)

    scores.sort(key=lambda x: x.total_score, reverse=True)
    return scores


@router.get("/designation/{designation}", response_model=DesignationScoresResponse)
async def get_designation_scores(
    designation: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get scores for all employees in a specific designation. Admin/HR only."""
    if current_user.role not in [Role.ADMIN, Role.HR]:
        raise HTTPException(status_code=403, detail="Only admins and HR can view designation scores")

    # Get KRAs for this designation
    kra_result = await db.execute(
        select(DesignationKRA).where(
            DesignationKRA.designation == designation,
            DesignationKRA.is_active == True,
        ).order_by(DesignationKRA.sort_order)
    )
    kras = kra_result.scalars().all()

    # Get employees with this designation
    emp_result = await db.execute(
        select(Employee).where(
            Employee.designation == designation,
            Employee.is_active == True,
        )
    )
    employees = emp_result.scalars().all()

    # Calculate scores using designation-specific KRAs
    scores = []
    total_contributions = 0
    for emp in employees:
        score_data = await _calculate_employee_score_by_kra(emp, kras, db)
        scores.append(score_data)
        total_contributions += sum(b.get("raw_count", 0) for b in score_data.breakdown)

    # Calculate peer ranking and contribution percentage
    scores.sort(key=lambda x: x.total_score, reverse=True)
    for i, score in enumerate(scores):
        score.peer_rank = i + 1
        score.peer_total = len(scores)
        if total_contributions > 0:
            emp_contributions = sum(b.get("raw_count", 0) for b in score.breakdown)
            score.contribution_percentage = round((emp_contributions / total_contributions) * 100, 1)

    return DesignationScoresResponse(
        designation=designation,
        kras=[_kra_to_response(k) for k in kras],
        employees=scores,
        total_contributions=total_contributions,
    )


# ─── Score Calculation Engine ───


def _calculate_score_fast(
    employee: Employee,
    kras: list,
    contributions: list,
    cert_count: int,
    appreciation_count: int,
    project_hours: float,
) -> EmployeeScoreResponse:
    """Fast score calculation using pre-fetched data (no DB queries)."""
    from datetime import timedelta, timezone as tz

    # Read config
    config = _scoring_config
    time_decay = config.get("time_decay", {})
    bands = config.get("performance_bands", {"high": 70, "mid": 40})
    factors = config.get("factors", {})

    now = datetime.now(tz.utc)
    total_score = 0.0
    breakdown = []
    total_weightage = sum(k.weightage for k in kras)

    for kra in kras:
        categories = []
        if kra.category_keys:
            try:
                categories = json.loads(kra.category_keys)
            except (json.JSONDecodeError, TypeError):
                pass

        # Filter contributions for this KRA
        kra_contributions = [
            c for c in contributions
            if (c.category.value if hasattr(c.category, 'value') else c.category) in categories
        ]

        # Factor 1: Impact-weighted sum with time decay
        impact_weighted_sum = 0.0
        for c in kra_contributions:
            impact = c.impact_score if c.impact_score else 5.0
            if not factors.get("impact_weighted_contributions", True):
                impact = 1.0  # Just count, don't weight by impact

            decay = 1.0
            if factors.get("time_decay", True):
                contrib_date = c.contribution_date
                if isinstance(contrib_date, date_obj) and not isinstance(contrib_date, datetime):
                    contrib_date = datetime.combine(contrib_date, datetime.min.time(), tzinfo=tz.utc)
                elif hasattr(contrib_date, 'tzinfo') and contrib_date.tzinfo is None:
                    contrib_date = contrib_date.replace(tzinfo=tz.utc)
                days_ago = (now - contrib_date).days
                if days_ago <= 90:
                    decay = time_decay.get("recent_90d", 1.0)
                elif days_ago <= 180:
                    decay = time_decay.get("mid_180d", 0.7)
                else:
                    decay = time_decay.get("old_365d", 0.4)

            impact_weighted_sum += impact * decay

        # Factor 2: Diversity
        diversity_bonus = 0.0
        if factors.get("category_diversity_bonus", True):
            unique_cats = set((c.category.value if hasattr(c.category, 'value') else c.category) for c in kra_contributions)
            diversity_bonus = min(len(unique_cats) / max(len(categories), 1), 1.0) * 0.15

        # Factor 3: Consistency
        consistency_factor = 0.0
        if factors.get("consistency_factor", True):
            months_active = set()
            for c in kra_contributions:
                d = c.contribution_date
                if hasattr(d, 'month'):
                    months_active.add(f"{d.year}-{d.month}")
            consistency_factor = min(len(months_active) / 6, 1.0) * 0.1

        # Project hours bonus
        project_bonus = 0.0
        if "project_delivery" in categories or "bug_fix" in categories or "code_review" in categories:
            project_bonus = project_hours / 10.0

        effective_impact = impact_weighted_sum + project_bonus
        raw_count = len(kra_contributions) + (cert_count if "certification" in categories else 0)

        midpoint = 25.0
        normalized = effective_impact / (effective_impact + midpoint) if effective_impact > 0 else 0
        final_normalized = min(normalized + diversity_bonus + consistency_factor, 1.0)

        kra_score = final_normalized * kra.weightage
        if total_weightage > 0 and total_weightage != 100:
            kra_score = kra_score * (100 / total_weightage)

        total_score += kra_score
        breakdown.append({
            "criteria": kra.kra_name,
            "category_key": kra.designation,
            "weightage": kra.weightage,
            "raw_count": int(raw_count),
            "score": round(kra_score, 1),
        })

    total_score = round(min(total_score, 100), 1)
    band = 'high' if total_score >= bands.get("high", 70) else ('mid' if total_score >= bands.get("mid", 40) else 'low')

    return EmployeeScoreResponse(
        employee_id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        total_score=total_score,
        performance_band=band,
        breakdown=breakdown,
    )


def _calculate_score_generic(
    employee: Employee,
    criteria_list: list,
    contributions: list,
    cert_count: int,
    appreciation_count: int,
) -> EmployeeScoreResponse:
    """Generic score calculation using pre-fetched data."""
    if not criteria_list:
        return EmployeeScoreResponse(
            employee_id=employee.id, full_name=employee.full_name, email=employee.email,
            department=employee.department, designation=employee.designation,
            total_score=0, performance_band='low', breakdown=[],
        )

    # Count by category
    cat_counts: dict[str, int] = {}
    for c in contributions:
        cat = c.category.value if hasattr(c.category, 'value') else c.category
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

    total_score = 0.0
    breakdown = []
    total_weightage = sum(c.weightage for c in criteria_list)

    for criteria in criteria_list:
        if criteria.category_keys:
            try:
                keys = json.loads(criteria.category_keys)
                raw = sum(cat_counts.get(k, 0) for k in keys)
            except (json.JSONDecodeError, TypeError):
                raw = _get_raw_score_legacy(criteria.category_key, cat_counts, cert_count, appreciation_count)
        else:
            raw = _get_raw_score_legacy(criteria.category_key, cat_counts, cert_count, appreciation_count)

        normalized = min(raw, 10)
        criteria_score = (normalized / 10) * criteria.weightage
        if total_weightage > 0 and total_weightage != 100:
            criteria_score = criteria_score * (100 / total_weightage)

        total_score += criteria_score
        breakdown.append({
            "criteria": criteria.name,
            "category_key": criteria.category_key,
            "weightage": criteria.weightage,
            "raw_count": int(raw),
            "score": round(criteria_score, 1),
        })

    total_score = round(min(total_score, 100), 1)
    bands = _scoring_config.get("performance_bands", {"high": 70, "mid": 40})
    band = 'high' if total_score >= bands.get("high", 70) else ('mid' if total_score >= bands.get("mid", 40) else 'low')

    return EmployeeScoreResponse(
        employee_id=employee.id, full_name=employee.full_name, email=employee.email,
        department=employee.department, designation=employee.designation,
        total_score=total_score, performance_band=band, breakdown=breakdown,
    )


async def _calculate_employee_score(employee: Employee, db: AsyncSession) -> EmployeeScoreResponse:
    """Calculate appraisal score based on configured criteria or designation KRAs."""
    # First, try to use designation-specific KRAs
    if employee.designation:
        kra_result = await db.execute(
            select(DesignationKRA).where(
                DesignationKRA.designation == employee.designation,
                DesignationKRA.is_active == True,
            )
        )
        kras = kra_result.scalars().all()
        if kras:
            return await _calculate_employee_score_by_kra(employee, kras, db)

    # Fallback to generic criteria
    criteria_result = await db.execute(
        select(AppraisalCriteria).where(AppraisalCriteria.is_active == True)
    )
    criteria_list = criteria_result.scalars().all()

    if not criteria_list:
        return EmployeeScoreResponse(
            employee_id=employee.id,
            full_name=employee.full_name,
            email=employee.email,
            department=employee.department,
            designation=employee.designation,
            total_score=0,
            performance_band='low',
            breakdown=[],
        )

    # Get employee contribution data
    cat_counts = await _get_employee_contribution_counts(employee.id, db)
    cert_count = await _get_cert_count(employee.id, db)
    appreciation_count = await _get_appreciation_count(employee.id, db)

    # Calculate weighted score
    total_score = 0.0
    breakdown = []
    total_weightage = sum(c.weightage for c in criteria_list)

    for criteria in criteria_list:
        # Use category_keys if available, else fallback to category_key mapping
        if criteria.category_keys:
            try:
                keys = json.loads(criteria.category_keys)
                raw = sum(cat_counts.get(k, 0) for k in keys)
            except (json.JSONDecodeError, TypeError):
                raw = _get_raw_score_legacy(criteria.category_key, cat_counts, cert_count, appreciation_count)
        else:
            raw = _get_raw_score_legacy(criteria.category_key, cat_counts, cert_count, appreciation_count)

        # Normalize to 0-10 scale (cap at 10 items = full marks)
        normalized = min(raw, 10)
        criteria_score = (normalized / 10) * criteria.weightage
        if total_weightage > 0 and total_weightage != 100:
            criteria_score = criteria_score * (100 / total_weightage)

        total_score += criteria_score
        breakdown.append({
            "criteria": criteria.name,
            "category_key": criteria.category_key,
            "weightage": criteria.weightage,
            "raw_count": int(raw),
            "score": round(criteria_score, 1),
        })

    total_score = round(min(total_score, 100), 1)
    _bands = _scoring_config.get("performance_bands", {"high": 70, "mid": 40})
    band = 'high' if total_score >= _bands.get("high", 70) else ('mid' if total_score >= _bands.get("mid", 40) else 'low')

    return EmployeeScoreResponse(
        employee_id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        total_score=total_score,
        performance_band=band,
        breakdown=breakdown,
    )


async def _calculate_employee_score_by_kra(
    employee: Employee,
    kras: list[DesignationKRA],
    db: AsyncSession,
) -> EmployeeScoreResponse:
    """Calculate score using designation-specific KRAs with multi-factor scoring.

    Scoring methodology:
    1. Impact-weighted contributions — uses impact_score (1-10) not just count
    2. Time decay — recent (0-3mo) = 1.0x, (3-6mo) = 0.7x, (6-12mo) = 0.4x
    3. Category diversity bonus — breadth across categories within a KRA
    4. Consistency factor — steady monthly contributions score higher
    5. Normalized to 0-100 using a sigmoid curve (avoids hard cap)
    """
    from datetime import timedelta, timezone as tz

    # Fetch all approved contributions for this employee (last 12 months)
    twelve_months_ago = datetime.now(tz.utc) - timedelta(days=365)
    result = await db.execute(
        select(Contribution).where(
            Contribution.employee_id == employee.id,
            Contribution.status == ContributionStatus.APPROVED,
            Contribution.contribution_date >= twelve_months_ago,
        )
    )
    contributions = result.scalars().all()

    cert_count = await _get_cert_count(employee.id, db)
    appreciation_count = await _get_appreciation_count(employee.id, db)

    # Also fetch worklog hours from projects (last 12 months) to factor into scoring
    from app.models.worklog import WorklogEntry
    from datetime import date as stdlib_date
    wl_start = stdlib_date.today() - timedelta(days=365)
    wl_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == employee.id,
            WorklogEntry.activity_date >= wl_start,
            WorklogEntry.project_name.isnot(None),
        )
    )
    project_worklogs = wl_result.scalars().all()
    total_project_hours = sum(w.hours_spent or 0 for w in project_worklogs)

    now = datetime.now(tz.utc)
    total_score = 0.0
    breakdown = []
    total_weightage = sum(k.weightage for k in kras)

    for kra in kras:
        categories = []
        if kra.category_keys:
            try:
                categories = json.loads(kra.category_keys)
            except (json.JSONDecodeError, TypeError):
                categories = []

        # Filter contributions relevant to this KRA
        kra_contributions = []
        for c in contributions:
            cat = c.category.value if hasattr(c.category, 'value') else c.category
            if cat in categories:
                kra_contributions.append(c)

        # Add certification/appreciation counts as synthetic contributions
        synthetic_score = 0.0
        if "certification" in categories:
            synthetic_score += cert_count * 2.0  # Each cert worth 2 impact points
        if "peer_appreciation" in categories:
            synthetic_score += appreciation_count * 1.5

        # Factor 1: Impact-weighted sum with time decay
        impact_weighted_sum = synthetic_score
        for c in kra_contributions:
            impact = c.impact_score if c.impact_score else 5.0  # Default impact 5/10

            # Time decay — handle both date and datetime objects
            contrib_date = c.contribution_date
            if isinstance(contrib_date, date_obj) and not isinstance(contrib_date, datetime):
                # Convert date to datetime for subtraction
                contrib_date = datetime.combine(contrib_date, datetime.min.time(), tzinfo=tz.utc)
            elif hasattr(contrib_date, 'tzinfo') and contrib_date.tzinfo is None:
                contrib_date = contrib_date.replace(tzinfo=tz.utc)
            days_ago = (now - contrib_date).days

            _td = _scoring_config.get("time_decay", {})
            if days_ago <= 90:
                decay = _td.get("recent_90d", 1.0)
            elif days_ago <= 180:
                decay = _td.get("mid_180d", 0.7)
            else:
                decay = _td.get("old_365d", 0.4)

            impact_weighted_sum += impact * decay

        # Factor 2: Category diversity (how many different categories within this KRA)
        unique_cats_used = set()
        for c in kra_contributions:
            cat = c.category.value if hasattr(c.category, 'value') else c.category
            unique_cats_used.add(cat)
        diversity_bonus = min(len(unique_cats_used) / max(len(categories), 1), 1.0) * 0.15  # up to 15% bonus

        # Factor 3: Consistency (how many distinct months had contributions)
        months_active = set()
        for c in kra_contributions:
            months_active.add(f"{c.contribution_date.year}-{c.contribution_date.month}")
        consistency_factor = min(len(months_active) / 6, 1.0) * 0.1  # up to 10% bonus for 6+ months active

        # Normalize using sigmoid-like curve (no hard cap, diminishing returns)
        # At 20 impact-weighted points → ~50% score; at 50 → ~80%; at 80+ → ~95%
        raw_count = len(kra_contributions) + (cert_count if "certification" in categories else 0)

        # Add project worklog bonus to impact sum (project hours / 10 = additional impact points)
        project_bonus = 0.0
        if "project_delivery" in categories or "bug_fix" in categories or "code_review" in categories:
            project_bonus = total_project_hours / 10.0  # Every 10 hours of project work = 1 impact point
        effective_impact = impact_weighted_sum + project_bonus

        midpoint = 25.0  # Expected "good" performance level
        normalized = effective_impact / (effective_impact + midpoint) if effective_impact > 0 else 0

        # Apply bonuses
        final_normalized = min(normalized + diversity_bonus + consistency_factor, 1.0)

        # Calculate KRA score
        kra_score = final_normalized * kra.weightage
        if total_weightage > 0 and total_weightage != 100:
            kra_score = kra_score * (100 / total_weightage)

        total_score += kra_score
        breakdown.append({
            "criteria": kra.kra_name,
            "category_key": kra.designation,
            "weightage": kra.weightage,
            "raw_count": int(raw_count),
            "score": round(kra_score, 1),
            "categories": categories,
            "impact_weighted": round(impact_weighted_sum, 1),
            "diversity_bonus": round(diversity_bonus * 100, 1),
            "consistency_bonus": round(consistency_factor * 100, 1),
        })

    total_score = round(min(total_score, 100), 1)
    _bands2 = _scoring_config.get("performance_bands", {"high": 70, "mid": 40})
    band = 'high' if total_score >= _bands2.get("high", 70) else ('mid' if total_score >= _bands2.get("mid", 40) else 'low')

    return EmployeeScoreResponse(
        employee_id=employee.id,
        full_name=employee.full_name,
        email=employee.email,
        department=employee.department,
        designation=employee.designation,
        total_score=total_score,
        performance_band=band,
        breakdown=breakdown,
    )


# ─── Helpers ───

async def _get_employee_contribution_counts(employee_id: str, db: AsyncSession) -> dict[str, int]:
    """Get approved contribution counts by category for an employee."""
    result = await db.execute(
        select(Contribution).where(
            Contribution.employee_id == employee_id,
            Contribution.status == ContributionStatus.APPROVED,
        )
    )
    contributions = result.scalars().all()
    cat_counts: dict[str, int] = {}
    for c in contributions:
        cat = c.category.value if hasattr(c.category, 'value') else c.category
        cat_counts[cat] = cat_counts.get(cat, 0) + 1
    return cat_counts


async def _get_cert_count(employee_id: str, db: AsyncSession) -> int:
    result = await db.execute(
        select(func.count()).select_from(Certification).where(Certification.employee_id == employee_id)
    )
    return result.scalar() or 0


async def _get_appreciation_count(employee_id: str, db: AsyncSession) -> int:
    result = await db.execute(
        select(func.count()).select_from(Appreciation).where(Appreciation.to_employee_id == employee_id)
    )
    return result.scalar() or 0


def _get_raw_score_legacy(category_key: str, cat_counts: dict, cert_count: int, appreciation_count: int) -> float:
    """Legacy mapping from category_key to contribution counts."""
    mapping = {
        'project_contribution': sum(cat_counts.get(c, 0) for c in ['project_delivery', 'bug_fix', 'code_review']),
        'org_contribution': sum(cat_counts.get(c, 0) for c in ['coe', 'hackathon', 'volunteer_activity', 'event', 'training_conducted']),
        'certification': cert_count,
        'peer_appreciation': appreciation_count,
        'client_appreciation': cat_counts.get('client_appreciation', 0) + cat_counts.get('client_engagement', 0),
        'innovation': cat_counts.get('innovation', 0),
        'leadership': cat_counts.get('leadership', 0) + cat_counts.get('mentoring', 0),
        'hackathon': cat_counts.get('hackathon', 0),
        'training': cat_counts.get('training_conducted', 0),
        'volunteer': cat_counts.get('volunteer_activity', 0),
        'coe': cat_counts.get('coe', 0),
        'documentation': cat_counts.get('documentation', 0),
        'process_improvement': cat_counts.get('process_improvement', 0),
        'award': cat_counts.get('award', 0),
    }
    return mapping.get(category_key, 0)


def _criteria_to_response(c: AppraisalCriteria) -> CriteriaResponse:
    category_keys = None
    if c.category_keys:
        try:
            category_keys = json.loads(c.category_keys)
        except (json.JSONDecodeError, TypeError):
            pass
    return CriteriaResponse(
        id=c.id,
        name=c.name,
        description=c.description,
        weightage=c.weightage,
        category_key=c.category_key,
        category_keys=category_keys,
        designation=c.designation,
        sort_order=c.sort_order,
        is_active=c.is_active,
    )


def _kra_to_response(k: DesignationKRA) -> KRAResponse:
    category_keys = None
    if k.category_keys:
        try:
            category_keys = json.loads(k.category_keys)
        except (json.JSONDecodeError, TypeError):
            pass
    return KRAResponse(
        id=k.id,
        designation=k.designation,
        kra_name=k.kra_name,
        weightage=k.weightage,
        category_keys=category_keys,
        description=k.description,
        sort_order=k.sort_order,
        is_active=k.is_active,
    )


# ─── Scoring Configuration ───

SCORING_CONFIG_DEFAULT = {
    "scoring_method": "kra_multi_factor",
    "time_decay": {"recent_90d": 1.0, "mid_180d": 0.7, "old_365d": 0.4},
    "performance_bands": {"high": 70, "mid": 40},
    "normalization": "sigmoid",
    "max_score": 100,
    "factors": {
        "impact_weighted_contributions": True,
        "time_decay": True,
        "category_diversity_bonus": True,
        "consistency_factor": True,
    },
}

# In-memory config (in production, persist to DB or file)
_scoring_config = dict(SCORING_CONFIG_DEFAULT)


@router.get("/config")
async def get_scoring_config(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the current scoring configuration. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Admin only")
    return _scoring_config


@router.put("/config")
async def update_scoring_config(
    config: dict,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update scoring configuration parameters. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Admin only")

    global _scoring_config
    # Validate structure
    if "performance_bands" in config:
        bands = config["performance_bands"]
        if not isinstance(bands.get("high"), (int, float)) or not isinstance(bands.get("mid"), (int, float)):
            raise HTTPException(status_code=400, detail="performance_bands must have numeric high and mid values")
    if "time_decay" in config:
        td = config["time_decay"]
        for key in ["recent_90d", "mid_180d", "old_365d"]:
            if key in td and not isinstance(td[key], (int, float)):
                raise HTTPException(status_code=400, detail=f"time_decay.{key} must be numeric")
    if "factors" in config:
        for key, val in config["factors"].items():
            if not isinstance(val, bool):
                raise HTTPException(status_code=400, detail=f"factors.{key} must be boolean")

    _scoring_config.update(config)
    return {"status": "saved", "config": _scoring_config}

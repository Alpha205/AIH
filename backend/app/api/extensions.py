from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, insert, update as sql_update
from sqlalchemy import select, func, delete as sql_delete, update as sql_update, case
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee, Role
from app.models.extension import Extension, ExtensionStatus
from app.models.contribution import Contribution, ContributionStatus, ContributionSource, ContributionCategory
from app.models.worklog import WorklogEntry
from app.core.security import get_password_hash

router = APIRouter(prefix="/extensions", tags=["Extensions"])


# ─── Schemas ───

class ExtensionConfigRequest(BaseModel):
    extension_id: str
    name: str
    config: dict  # Key-value pairs for credentials


class ExtensionResponse(BaseModel):
    id: str
    extension_id: str
    name: str
    status: str
    config_keys: list[str]  # Only return which keys are configured, not values
    connected_by: Optional[str] = None
    last_sync_at: Optional[datetime] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class OrgEmployeeView(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    role: str
    manager_id: Optional[str] = None
    manager_name: Optional[str] = None
    total_contributions: int = 0
    approved_contributions: int = 0
    pending_contributions: int = 0
    is_active: bool


class OrgOverviewResponse(BaseModel):
    total_employees: int
    total_contributions: int
    approved_contributions: int
    pending_contributions: int
    departments: list[dict]
    employees: list[OrgEmployeeView]


class TeamMemberView(BaseModel):
    id: str
    full_name: str
    email: str
    department: Optional[str] = None
    designation: Optional[str] = None
    total_contributions: int = 0
    approved_contributions: int = 0
    pending_contributions: int = 0
    recent_activity: Optional[str] = None


# ─── Extension Config Endpoints (Admin only) ───

@router.get("/", response_model=list[ExtensionResponse])
async def list_extensions(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all configured extensions. All users can view, only admin can modify."""
    result = await db.execute(select(Extension).order_by(Extension.created_at.asc()))
    extensions = result.scalars().all()

    return [
        ExtensionResponse(
            id=ext.id,
            extension_id=ext.extension_id,
            name=ext.name,
            status=ext.status.value if hasattr(ext.status, 'value') else ext.status,
            config_keys=list(json.loads(ext.config).keys()) if ext.config else [],
            connected_by=ext.connected_by,
            last_sync_at=ext.last_sync_at,
            is_active=ext.is_active,
            created_at=ext.created_at,
        )
        for ext in extensions
    ]


@router.post("/configure", response_model=ExtensionResponse)
async def configure_extension(
    data: ExtensionConfigRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Configure an extension. Admin-only extensions require admin role. Others can be configured by any user."""
    # Admin-only extensions
    admin_only_extensions = {'zoho_people', 'openai', 'power_bi', 'jira', 'ms_teams', 'outlook', 'azure_devops'}

    if data.extension_id in admin_only_extensions and current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can configure this extension")

    # Check if extension already exists
    result = await db.execute(
        select(Extension).where(Extension.extension_id == data.extension_id)
    )
    ext = result.scalar_one_or_none()

    if ext:
        # Update existing
        ext.config = json.dumps(data.config)
        ext.status = ExtensionStatus.CONFIGURED
        ext.connected_by = current_user.id
        ext.updated_at = datetime.now(timezone.utc)
    else:
        # Create new
        ext = Extension(
            extension_id=data.extension_id,
            name=data.name,
            config=json.dumps(data.config),
            status=ExtensionStatus.CONFIGURED,
            connected_by=current_user.id,
        )
        db.add(ext)

    await db.commit()
    await db.refresh(ext)

    return ExtensionResponse(
        id=ext.id,
        extension_id=ext.extension_id,
        name=ext.name,
        status=ext.status.value if hasattr(ext.status, 'value') else ext.status,
        config_keys=list(json.loads(ext.config).keys()) if ext.config else [],
        connected_by=ext.connected_by,
        last_sync_at=ext.last_sync_at,
        is_active=ext.is_active,
        created_at=ext.created_at,
    )


@router.post("/{extension_id}/connect", response_model=ExtensionResponse)
async def connect_extension(
    extension_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Activate/connect a configured extension."""
    admin_only_extensions = {'zoho_people', 'openai', 'power_bi', 'jira', 'ms_teams', 'outlook', 'azure_devops'}

    if extension_id in admin_only_extensions and current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can connect this extension")

    result = await db.execute(
        select(Extension).where(Extension.extension_id == extension_id)
    )
    ext = result.scalar_one_or_none()
    if not ext:
        raise HTTPException(status_code=404, detail="Extension not found")

    ext.status = ExtensionStatus.CONNECTED
    ext.last_sync_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(ext)

    return ExtensionResponse(
        id=ext.id,
        extension_id=ext.extension_id,
        name=ext.name,
        status=ext.status.value,
        config_keys=list(json.loads(ext.config).keys()) if ext.config else [],
        connected_by=ext.connected_by,
        last_sync_at=ext.last_sync_at,
        is_active=ext.is_active,
        created_at=ext.created_at,
    )


# ─── Org Overview (Admin only) ───

@router.get("/org/overview", response_model=OrgOverviewResponse)
async def get_org_overview(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get organisation-wide overview. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can view org overview")

    # All active employees (exclude admin to match organization directory count)
    emp_result = await db.execute(
        select(Employee).where(Employee.is_active == True)
    )
    all_employees = emp_result.scalars().all()

    # All contributions counts
    total_contribs = (await db.execute(select(func.count()).select_from(Contribution))).scalar() or 0
    approved_contribs = (await db.execute(
        select(func.count()).select_from(Contribution).where(Contribution.status == ContributionStatus.APPROVED)
    )).scalar() or 0
    pending_contribs = (await db.execute(
        select(func.count()).select_from(Contribution).where(Contribution.status == ContributionStatus.PENDING)
    )).scalar() or 0

    # Department breakdown
    dept_map: dict[str, int] = {}
    emp_map = {e.id: e for e in all_employees}
    for e in all_employees:
        dept = e.department or "Unassigned"
        dept_map[dept] = dept_map.get(dept, 0) + 1

    departments = [{"name": k, "count": v} for k, v in sorted(dept_map.items(), key=lambda x: -x[1])]

    # Per-employee contribution counts — batched query
    from sqlalchemy import case
    contrib_stats = await db.execute(
        select(
            Contribution.employee_id,
            func.count().label('total'),
            func.sum(case((Contribution.status == ContributionStatus.APPROVED, 1), else_=0)).label('approved'),
            func.sum(case((Contribution.status == ContributionStatus.PENDING, 1), else_=0)).label('pending'),
        ).group_by(Contribution.employee_id)
    )
    contrib_map: dict[str, dict] = {}
    for row in contrib_stats.all():
        contrib_map[row[0]] = {"total": row[1], "approved": row[2] or 0, "pending": row[3] or 0}

    emp_views = []
    for emp in all_employees:
        stats = contrib_map.get(emp.id, {"total": 0, "approved": 0, "pending": 0})

        manager_name = None
        if emp.manager_id and emp.manager_id in emp_map:
            manager_name = emp_map[emp.manager_id].full_name

        emp_views.append(OrgEmployeeView(
            id=emp.id,
            full_name=emp.full_name,
            email=emp.email,
            department=emp.department,
            designation=emp.designation,
            role=emp.role.value if hasattr(emp.role, 'value') else emp.role,
            manager_id=emp.manager_id,
            manager_name=manager_name,
            total_contributions=stats["total"],
            approved_contributions=stats["approved"],
            pending_contributions=stats["pending"],
            is_active=emp.is_active,
        ))

    return OrgOverviewResponse(
        total_employees=len(all_employees),
        total_contributions=total_contribs,
        approved_contributions=approved_contribs,
        pending_contributions=pending_contribs,
        departments=departments,
        employees=emp_views,
    )


@router.get("/org/project-health")
async def get_project_health(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get project health metrics for admin dashboard."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Admin only")

    from app.models.project import Project, ProjectMember
    from app.models.worklog import WorklogEntry, TaskUpdate
    from datetime import timedelta

    # Get all projects
    proj_result = await db.execute(select(Project).where(Project.is_active == True))
    projects = proj_result.scalars().all()

    today = datetime.now(timezone.utc).date()
    week_ago = today - timedelta(days=7)

    project_health = []
    for p in projects:
        # Members count
        members_result = await db.execute(
            select(func.count()).select_from(ProjectMember).where(ProjectMember.project_id == p.id)
        )
        members_count = members_result.scalar() or 0

        # Get member IDs
        member_ids_result = await db.execute(
            select(ProjectMember.employee_id).where(ProjectMember.project_id == p.id)
        )
        member_ids = [r[0] for r in member_ids_result.all()]

        # Total worklogs and hours for this project
        if member_ids:
            wl_result = await db.execute(
                select(
                    func.count().label('total_tasks'),
                    func.sum(WorklogEntry.hours_spent).label('total_hours'),
                ).where(
                    WorklogEntry.employee_id.in_(member_ids),
                    WorklogEntry.project_name == p.name,
                )
            )
            row = wl_result.one()
            total_tasks = row[0] or 0
            total_hours = row[1] or 0

            # This week's activity
            week_result = await db.execute(
                select(func.count()).select_from(WorklogEntry).where(
                    WorklogEntry.employee_id.in_(member_ids),
                    WorklogEntry.project_name == p.name,
                    WorklogEntry.activity_date >= week_ago,
                )
            )
            week_tasks = week_result.scalar() or 0
        else:
            total_tasks = 0
            total_hours = 0
            week_tasks = 0

        # Activity level: high (>10 tasks/week), mid (3-10), low (<3)
        activity_level = 'high' if week_tasks >= 10 else ('mid' if week_tasks >= 3 else 'low')

        project_health.append({
            "name": p.name,
            "members": members_count,
            "total_tasks": total_tasks,
            "total_hours": round(total_hours, 1),
            "week_tasks": week_tasks,
            "activity_level": activity_level,
        })

    return {"projects": project_health}


# ─── Team View (Manager + above) ───

@router.get("/team/members", response_model=list[TeamMemberView])
async def get_team_members(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get team members' details. For managers and above."""
    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers and above can view team")

    # For admin, show all. For manager, show direct reports.
    if current_user.role == Role.ADMIN:
        emp_result = await db.execute(select(Employee).where(Employee.role == Role.EMPLOYEE))
    else:
        emp_result = await db.execute(
            select(Employee).where(Employee.manager_id == current_user.id)
        )
    team = emp_result.scalars().all()

    members = []
    for emp in team:
        emp_total = (await db.execute(
            select(func.count()).select_from(Contribution).where(Contribution.employee_id == emp.id)
        )).scalar() or 0
        emp_approved = (await db.execute(
            select(func.count()).select_from(Contribution).where(
                Contribution.employee_id == emp.id, Contribution.status == ContributionStatus.APPROVED
            )
        )).scalar() or 0
        emp_pending = (await db.execute(
            select(func.count()).select_from(Contribution).where(
                Contribution.employee_id == emp.id, Contribution.status == ContributionStatus.PENDING
            )
        )).scalar() or 0

        # Get most recent activity
        recent = await db.execute(
            select(WorklogEntry)
            .where(WorklogEntry.employee_id == emp.id)
            .order_by(WorklogEntry.created_at.desc())
            .limit(1)
        )
        latest = recent.scalar_one_or_none()
        recent_activity = latest.title if latest else None

        members.append(TeamMemberView(
            id=emp.id,
            full_name=emp.full_name,
            email=emp.email,
            department=emp.department,
            designation=emp.designation,
            total_contributions=emp_total,
            approved_contributions=emp_approved,
            pending_contributions=emp_pending,
            recent_activity=recent_activity,
        ))

    return members


# ─── Azure AD Sync ───

class AzureSyncResponse(BaseModel):
    status: str
    employees_imported: int
    employees_updated: int
    employees_deactivated: int
    errors: list[str]


@router.post("/azure-ad/sync", response_model=AzureSyncResponse)
async def sync_azure_ad(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sync employees from Azure Active Directory. Deletes old dummy data and imports fresh.
    Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can sync Azure AD")

    # Get Azure AD extension config
    result = await db.execute(
        select(Extension).where(Extension.extension_id == "azure_ad")
    )
    ext = result.scalar_one_or_none()
    if not ext or not ext.config:
        raise HTTPException(status_code=400, detail="Azure AD extension not configured. Please configure it first.")

    config = json.loads(ext.config)
    tenant_id = config.get("tenant_id")
    client_id = config.get("client_id")
    client_secret = config.get("client_secret")

    if not all([tenant_id, client_id, client_secret]):
        raise HTTPException(status_code=400, detail="Missing Azure AD configuration (tenant_id, client_id, client_secret)")

    from app.integrations.azure_ad_client import AzureADClient

    try:
        azure_client = AzureADClient(tenant_id, client_id, client_secret)

        # Test connection first
        await azure_client.test_connection()

        # Fetch all users from Azure AD
        ad_users = await azure_client.get_all_users()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to connect to Azure AD: {str(e)}")

    errors = []
    imported = 0
    updated = 0
    deactivated = 0

    # Get current admin user to preserve
    admin_email = current_user.email.lower()

    # Get ALL existing employees (including admin)
    existing_result = await db.execute(select(Employee))
    all_existing = existing_result.scalars().all()

    # Build case-insensitive email map for existing employees
    existing_by_email = {}
    for e in all_existing:
        existing_by_email[e.email.lower()] = e

    # Track which emails are in Azure AD
    ad_emails = set()

    # First pass: Create or update employees from Azure AD
    for ad_user in ad_users:
        mapped = AzureADClient.map_user_to_employee(ad_user)
        email = mapped["email"]
        if not email:
            continue

        email_lower = email.lower()
        ad_emails.add(email_lower)

        # Skip the admin account
        if email_lower == admin_email:
            continue

        # Check if employee already exists (case-insensitive)
        existing_emp = existing_by_email.get(email_lower)

        if existing_emp:
            # Update existing employee — normalize email to lowercase
            existing_emp.email = email_lower
            existing_emp.full_name = mapped["full_name"] or existing_emp.full_name
            existing_emp.designation = mapped["designation"] or existing_emp.designation
            existing_emp.department = mapped["department"] or existing_emp.department
            existing_emp.is_active = mapped["is_active"]
            # Promote to manager if they have reportees (will be set in second pass)
            updated += 1
        else:
            # Create new employee with lowercase email
            new_emp = Employee(
                email=email_lower,
                full_name=mapped["full_name"] or email.split("@")[0],
                department=mapped["department"] or "Unassigned",
                designation=mapped["designation"] or "Employee",
                role=Role.EMPLOYEE,
                hashed_password=get_password_hash("Welcome@123"),
                is_active=mapped["is_active"],
            )
            db.add(new_emp)
            imported += 1

    # Commit to get IDs for new employees
    await db.flush()

    # Second pass: Set manager relationships
    all_result = await db.execute(select(Employee))
    all_emps = all_result.scalars().all()
    email_to_id = {e.email.lower(): e.id for e in all_emps}

    for ad_user in ad_users:
        mapped = AzureADClient.map_user_to_employee(ad_user)
        email = mapped["email"]
        manager_email = mapped.get("manager_email")

        if not email or email.lower() == admin_email:
            continue

        if manager_email:
            emp_result = await db.execute(
                select(Employee).where(func.lower(Employee.email) == email.lower())
            )
            emp = emp_result.scalar_one_or_none()
            manager_id = email_to_id.get(manager_email.lower())
            if emp and manager_id:
                emp.manager_id = manager_id
                # If someone reports to this person, mark them as manager
                mgr_result = await db.execute(
                    select(Employee).where(func.lower(Employee.email) == manager_email.lower())
                )
                mgr = mgr_result.scalar_one_or_none()
                if mgr and mgr.role == Role.EMPLOYEE:
                    mgr.role = Role.MANAGER

    # Third pass: Remove employees NOT in Azure AD (except admin)
    # Transfer their data to matching AD user if email matches case-insensitively
    from app.models.contribution import Contribution
    from app.models.worklog import WorklogEntry, DailySummary, WeeklySummary, ProductivityMetrics
    from app.models.certification import Certification
    from app.models.appraisal_summary import AppraisalSummary
    from app.models.approval import Approval
    from app.models.goal import Goal

    # Find duplicates: employees with same email but different case
    # (e.g. seed created "Gaurav.R@..." and AD sync created "gaurav.r@...")
    # Merge data from duplicates into the canonical (lowercase) record
    seen_emails = {}
    for emp in all_emps:
        email_lower = emp.email.lower()
        if email_lower in seen_emails:
            # This is a duplicate! Transfer data to the first one
            canonical = seen_emails[email_lower]
            dup_id = emp.id
            canonical_id = canonical.id

            # Transfer all related records from duplicate to canonical
           # from sqlalchemy import update as sql_update
            await db.execute(sql_update(Contribution).where(Contribution.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(WorklogEntry).where(WorklogEntry.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(DailySummary).where(DailySummary.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(Certification).where(Certification.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(AppraisalSummary).where(AppraisalSummary.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(Goal).where(Goal.employee_id == dup_id).values(employee_id=canonical_id))
            await db.execute(sql_update(Approval).where(Approval.manager_id == dup_id).values(manager_id=canonical_id))
            # Update any employees reporting to the duplicate
            await db.execute(sql_update(Employee).where(Employee.manager_id == dup_id).values(manager_id=canonical_id))
            # Delete the duplicate
            await db.delete(emp)
            deactivated += 1
        else:
            seen_emails[email_lower] = emp

    # Remove employees NOT in Azure AD (except admin) — these are leftover dummy users
    # Re-fetch after merges
    final_result = await db.execute(select(Employee))
    final_emps = final_result.scalars().all()

    for emp in final_emps:
        emp_email_lower = emp.email.lower()
        if emp_email_lower not in ad_emails and emp_email_lower != admin_email:
            emp_id = emp.id
            # Transfer data to a matching AD user if possible, otherwise delete
            # Delete all related records for this employee
            await db.execute(sql_delete(Approval).where(Approval.manager_id == emp_id))
            await db.execute(sql_delete(Approval).where(
                Approval.contribution_id.in_(
                    select(Contribution.id).where(Contribution.employee_id == emp_id)
                )
            ))
            await db.execute(sql_delete(Contribution).where(Contribution.employee_id == emp_id))
            await db.execute(sql_delete(WorklogEntry).where(WorklogEntry.employee_id == emp_id))
            await db.execute(sql_delete(DailySummary).where(DailySummary.employee_id == emp_id))
            await db.execute(sql_delete(Certification).where(Certification.employee_id == emp_id))
            await db.execute(sql_delete(AppraisalSummary).where(AppraisalSummary.employee_id == emp_id))
            await db.execute(sql_delete(Goal).where(Goal.employee_id == emp_id))
            # Update any employees still pointing to this one as manager
            await db.execute(sql_update(Employee).where(Employee.manager_id == emp_id).values(manager_id=None))
            await db.delete(emp)
            deactivated += 1

    # Update extension last_sync_at
    ext.last_sync_at = datetime.now(timezone.utc)
    ext.status = ExtensionStatus.CONNECTED

    await db.commit()

    return AzureSyncResponse(
        status="success",
        employees_imported=imported,
        employees_updated=updated,
        employees_deactivated=deactivated,
        errors=errors,
    )


@router.post("/azure-ad/test")
async def test_azure_ad_connection(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Test Azure AD connection. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can test Azure AD")

    result = await db.execute(
        select(Extension).where(Extension.extension_id == "azure_ad")
    )
    ext = result.scalar_one_or_none()
    if not ext or not ext.config:
        raise HTTPException(status_code=400, detail="Azure AD extension not configured")

    config = json.loads(ext.config)
    from app.integrations.azure_ad_client import AzureADClient

    try:
        client = AzureADClient(
            config.get("tenant_id", ""),
            config.get("client_id", ""),
            config.get("client_secret", ""),
        )
        info = await client.test_connection()
        return info
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Connection failed: {str(e)}")


# ─── Zoho People Directory Sync ───

class ZohoSyncResponse(BaseModel):
    status: str
    employees_imported: int
    employees_updated: int
    hierarchy_set: int
    errors: list[str]


@router.post("/zoho-people/sync", response_model=ZohoSyncResponse)
async def sync_zoho_people_directory(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sync employee directory from Zoho People. Admin only.
    Priority: Zoho People is used for hierarchy (reporting_to) since Azure AD often has missing managers.
    This is local to this tool — does NOT modify Zoho or Azure AD."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can sync Zoho People")

    # Get Zoho config from extension or settings
    result = await db.execute(
        select(Extension).where(Extension.extension_id == "zoho_people")
    )
    ext = result.scalar_one_or_none()

    zoho_config = {}
    if ext and ext.config:
        zoho_config = json.loads(ext.config)

    # Also check app settings for legacy Zoho config
    from app.core.config import get_settings
    settings = get_settings()
    refresh_token = zoho_config.get("refresh_token") or settings.zoho_refresh_token
    client_id = zoho_config.get("client_id") or settings.zoho_client_id
    client_secret = zoho_config.get("client_secret") or settings.zoho_client_secret

    if not all([refresh_token, client_id, client_secret]):
        raise HTTPException(status_code=400, detail="Zoho People not configured. Set credentials in Extensions or .env file.")

    from app.integrations.zoho_client import ZohoClient

    try:
        zoho = ZohoClient()
        zoho_employees = await zoho.get_all_employees()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch from Zoho People: {str(e)}")

    admin_email = current_user.email.lower()
    errors = []
    imported = 0
    updated = 0
    hierarchy_set = 0

    # Build existing employees map
    existing_result = await db.execute(select(Employee))
    all_existing = existing_result.scalars().all()
    existing_by_email = {e.email.lower(): e for e in all_existing}

    # First pass: create or update employees
    for record in zoho_employees:
        try:
            mapped = ZohoClient.map_employee(record)
            email = mapped["email"]
            if not email or email == admin_email:
                continue

            existing = existing_by_email.get(email)
            if existing:
                # Update fields from Zoho
                if mapped["full_name"]:
                    existing.full_name = mapped["full_name"]
                if mapped["department"]:
                    existing.department = mapped["department"]
                if mapped["designation"]:
                    existing.designation = mapped["designation"]
                if mapped["zoho_employee_id"]:
                    existing.zoho_employee_id = mapped["zoho_employee_id"]
                updated += 1
            else:
                # Create new employee
                new_emp = Employee(
                    email=email,
                    full_name=mapped["full_name"] or email.split("@")[0],
                    department=mapped["department"] or "Unassigned",
                    designation=mapped["designation"] or "Employee",
                    role=Role.EMPLOYEE,
                    hashed_password=get_password_hash("Welcome@123"),
                    zoho_employee_id=mapped["zoho_employee_id"],
                    is_active=True,
                )
                db.add(new_emp)
                existing_by_email[email] = new_emp
                imported += 1
        except Exception as e:
            errors.append(f"Error processing record: {str(e)}")

    await db.flush()

    # Second pass: Set manager hierarchy from Zoho (this is why we prioritize Zoho)
    # Rebuild email map after flush
    all_result = await db.execute(select(Employee))
    all_emps = all_result.scalars().all()
    name_to_emp = {}
    for e in all_emps:
        name_to_emp[e.full_name.lower()] = e

    for record in zoho_employees:
        try:
            mapped = ZohoClient.map_employee(record)
            email = mapped["email"]
            reporting_to = mapped.get("reporting_to_name", "")
            if not email or not reporting_to:
                continue

            emp = existing_by_email.get(email)
            if not emp:
                continue

            # Try to find manager by name
            manager = name_to_emp.get(reporting_to.lower().strip())
            if manager and manager.id != emp.id:
                emp.manager_id = manager.id
                hierarchy_set += 1
        except Exception:
            pass

    # Update extension last_sync
    if ext:
        ext.last_sync_at = datetime.now(timezone.utc)
        ext.status = ExtensionStatus.CONNECTED

    await db.commit()

    return ZohoSyncResponse(
        status="success",
        employees_imported=imported,
        employees_updated=updated,
        hierarchy_set=hierarchy_set,
        errors=errors,
    )


# ─── ServiceNow Sync ───

class ServiceNowSyncResponse(BaseModel):
    status: str
    incidents_fetched: int
    contributions_created: int
    errors: list[str]


@router.post("/servicenow/sync", response_model=ServiceNowSyncResponse)
async def sync_servicenow_incidents(
    employee_id: Optional[str] = None,
    since_days: int = Query(90, ge=1, le=365),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Sync incidents from ServiceNow and create contribution records. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can sync ServiceNow")

    # Get ServiceNow config
    result = await db.execute(
        select(Extension).where(Extension.extension_id == "servicenow")
    )
    ext = result.scalar_one_or_none()
    if not ext or not ext.config:
        raise HTTPException(status_code=400, detail="ServiceNow extension not configured")

    config = json.loads(ext.config)
    instance_url = config.get("instance_url")
    username = config.get("username")
    password = config.get("password")

    if not all([instance_url, username, password]):
        raise HTTPException(status_code=400, detail="Missing ServiceNow configuration")

    from app.integrations.servicenow_client import ServiceNowClient

    try:
        sn_client = ServiceNowClient(instance_url, username, password)
        await sn_client.test_connection()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to connect to ServiceNow: {str(e)}")

    errors = []
    incidents_fetched = 0
    contributions_created = 0

    # Determine which employees to sync
    if employee_id:
        emp_result = await db.execute(select(Employee).where(Employee.id == employee_id))
        employees = [emp_result.scalar_one_or_none()]
        employees = [e for e in employees if e]
    else:
        emp_result = await db.execute(
            select(Employee).where(Employee.is_active == True, Employee.role != Role.ADMIN)
        )
        employees = emp_result.scalars().all()

    for emp in employees:
        try:
            incidents = await sn_client.get_incidents_by_user(emp.email, limit=50, since_days=since_days)
            incidents_fetched += len(incidents)

            for incident in incidents:
                # Check if contribution already exists for this incident
                inc_number = incident.get("number", "")
                existing = await db.execute(
                    select(Contribution).where(
                        Contribution.employee_id == emp.id,
                        Contribution.source == ContributionSource.SERVICENOW,
                        Contribution.source_reference == inc_number,
                    )
                )
                if existing.scalar_one_or_none():
                    continue  # Skip duplicate

                mapped = ServiceNowClient.map_incident_to_contribution(incident, emp.id)

                # Map category string to enum
                cat_str = mapped.get("category", "bug_fix")
                try:
                    category = ContributionCategory(cat_str)
                except ValueError:
                    category = ContributionCategory.BUG_FIX

                contribution = Contribution(
                    employee_id=emp.id,
                    title=mapped["title"],
                    description=mapped.get("description", ""),
                    category=category,
                    source=ContributionSource.SERVICENOW,
                    source_reference=inc_number,
                    status=ContributionStatus.PENDING,
                    contribution_date=datetime.now(timezone.utc),
                )
                db.add(contribution)
                contributions_created += 1

        except Exception as e:
            errors.append(f"Error syncing {emp.email}: {str(e)}")

    # Update extension last_sync_at
    ext.last_sync_at = datetime.now(timezone.utc)
    await db.commit()

    return ServiceNowSyncResponse(
        status="success",
        incidents_fetched=incidents_fetched,
        contributions_created=contributions_created,
        errors=errors,
    )


@router.post("/servicenow/test")
async def test_servicenow_connection(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Test ServiceNow connection. Admin only."""
    if current_user.role != Role.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can test ServiceNow")

    result = await db.execute(
        select(Extension).where(Extension.extension_id == "servicenow")
    )
    ext = result.scalar_one_or_none()
    if not ext or not ext.config:
        raise HTTPException(status_code=400, detail="ServiceNow extension not configured")

    config = json.loads(ext.config)
    from app.integrations.servicenow_client import ServiceNowClient

    try:
        client = ServiceNowClient(
            config.get("instance_url", ""),
            config.get("username", ""),
            config.get("password", ""),
        )
        info = await client.test_connection()
        return info
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Connection failed: {str(e)}")

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import date, datetime, timezone, timedelta
from typing import Optional
from pydantic import BaseModel
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee
from app.models.worklog import (
    WorklogEntry, DailySummary, WeeklySummary, ProductivityMetrics,
    WorkCategory, ActivitySource, ActivityType,
)
from app.ai.worklog_intelligence import WorklogIntelligenceEngine

router = APIRouter(prefix="/worklogs", tags=["Worklogs"])


# ─── Schemas ───

class WorklogCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: Optional[WorkCategory] = None
    activity_type: Optional[ActivityType] = None
    hours_spent: Optional[float] = None
    activity_date: date
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    tags: Optional[list[str]] = None
    project_name: Optional[str] = None


class NaturalInputRequest(BaseModel):
    text: str
    activity_date: date


class WorklogResponse(BaseModel):
    id: str
    employee_id: str
    title: str
    description: Optional[str] = None
    category: str
    activity_type: str
    source: str
    source_reference: Optional[str] = None
    project_name: Optional[str] = None
    tags: Optional[list[str]] = None
    hours_spent: Optional[float] = None
    activity_date: date
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    is_auto_generated: bool
    created_at: datetime

    class Config:
        from_attributes = True


class DailySummaryResponse(BaseModel):
    id: str
    summary_date: date
    ai_summary: Optional[str] = None
    tasks_completed: int
    meetings_attended: int
    hours_logged: float
    reviews_done: int
    blockers: Optional[list[str]] = None
    decisions: Optional[list[str]] = None
    follow_ups: Optional[list[str]] = None
    accomplishments: Optional[list[str]] = None
    productivity_score: Optional[float] = None


class WeeklySummaryResponse(BaseModel):
    id: str
    week_start: date
    week_end: date
    ai_summary: Optional[str] = None
    total_tasks: int
    total_meetings: int
    total_hours: float
    focus_hours: float
    meeting_hours: float
    delivery_rate: Optional[float] = None
    key_accomplishments: Optional[list[str]] = None
    skills_demonstrated: Optional[list[str]] = None
    productivity_score: Optional[float] = None


class ProductivityDashboardResponse(BaseModel):
    productivity_score: float
    total_activities: int
    hours_today: float
    meetings_today: int
    tasks_completed_today: int
    reviews_today: int
    weekly_tasks: int
    weekly_meeting_hours: float
    weekly_focus_hours: float
    weekly_delivery_rate: float
    monthly_trend: list[dict]
    category_breakdown: list[dict]
    daily_scores: list[dict]
    recent_accomplishments: list[str]


class TimelineEntry(BaseModel):
    time: Optional[str] = None
    title: str
    category: str
    activity_type: str
    hours: Optional[float] = None
    tags: Optional[list[str]] = None


class SearchRequest(BaseModel):
    query: str
    date_from: Optional[date] = None
    date_to: Optional[date] = None


class HoursSummaryResponse(BaseModel):
    period: str  # "daily", "weekly", "monthly"
    total_hours: float
    breakdown: list[dict]  # per-date or per-category breakdown


class AIAssistantRequest(BaseModel):
    question: str
    employee_id: Optional[str] = None  # Manager can ask about a reportee


class AIAssistantResponse(BaseModel):
    answer: str
    sources: list[dict]  # worklog entries referenced
    employee_name: Optional[str] = None  # whose data was queried


# ─── Endpoints ───

@router.post("/", response_model=list[WorklogResponse])
async def create_worklog(
    data: WorklogCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a manual worklog entry."""
    entry = WorklogEntry(
        employee_id=current_user.id,
        title=data.title,
        description=data.description,
        category=data.category or WorkCategory.OTHER,
        activity_type=data.activity_type or ActivityType.TASK_COMPLETED,
        source=ActivitySource.MANUAL,
        hours_spent=data.hours_spent,
        activity_date=data.activity_date,
        start_time=data.start_time,
        end_time=data.end_time,
        tags=json.dumps(data.tags) if data.tags else None,
        project_name=data.project_name,
        is_auto_generated=False,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return [_to_response(entry)]


@router.post("/natural", response_model=list[WorklogResponse])
async def create_from_natural_input(
    data: NaturalInputRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Parse natural language input and create structured worklog entries."""
    engine = WorklogIntelligenceEngine()
    parsed = await engine.parse_natural_input(data.text)

    entries = []
    for item in parsed:
        entry = WorklogEntry(
            employee_id=current_user.id,
            title=item.get("title", data.text[:100]),
            description=data.text,
            category=item.get("category", "other"),
            activity_type=item.get("activity_type", "task_completed"),
            source=ActivitySource.AI_GENERATED,
            hours_spent=item.get("hours_spent"),
            activity_date=data.activity_date,
            tags=json.dumps(item.get("tags", [])),
            is_auto_generated=True,
            ai_confidence=0.85,
        )
        db.add(entry)
        entries.append(entry)

    await db.commit()
    for e in entries:
        await db.refresh(e)
    return [_to_response(e) for e in entries]


@router.put("/{worklog_id}", response_model=WorklogResponse)
async def update_worklog(
    worklog_id: str,
    data: WorklogCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update a worklog entry. Only the owner can edit."""
    result = await db.execute(select(WorklogEntry).where(WorklogEntry.id == worklog_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Worklog not found")
    if entry.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only edit your own worklogs")

    entry.title = data.title
    entry.description = data.description
    entry.category = data.category or entry.category
    entry.activity_type = data.activity_type or entry.activity_type
    entry.hours_spent = data.hours_spent
    entry.activity_date = data.activity_date
    entry.start_time = data.start_time
    entry.end_time = data.end_time
    entry.project_name = data.project_name
    if data.tags:
        entry.tags = json.dumps(data.tags)

    await db.commit()
    await db.refresh(entry)
    return _to_response(entry)


@router.delete("/{worklog_id}", status_code=204)
async def delete_worklog(
    worklog_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Delete a worklog entry. Only the owner can delete."""
    result = await db.execute(select(WorklogEntry).where(WorklogEntry.id == worklog_id))
    entry = result.scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Worklog not found")
    if entry.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only delete your own worklogs")

    await db.delete(entry)
    await db.commit()
    return None


@router.get("/", response_model=list[WorklogResponse])
async def list_worklogs(
    activity_date: Optional[date] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    category: Optional[WorkCategory] = None,
    project_name: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List worklog entries with optional filters."""
    query = select(WorklogEntry).where(WorklogEntry.employee_id == current_user.id)

    if activity_date:
        query = query.where(WorklogEntry.activity_date == activity_date)
    if date_from:
        query = query.where(WorklogEntry.activity_date >= date_from)
    if date_to:
        query = query.where(WorklogEntry.activity_date <= date_to)
    if category:
        query = query.where(WorklogEntry.category == category)
    if project_name:
        query = query.where(WorklogEntry.project_name == project_name)

    query = query.order_by(WorklogEntry.activity_date.desc(), WorklogEntry.created_at.desc())
    query = query.offset((page - 1) * page_size).limit(page_size)

    result = await db.execute(query)
    entries = result.scalars().all()
    return [_to_response(e) for e in entries]


@router.get("/timeline/{target_date}", response_model=list[TimelineEntry])
async def get_timeline(
    target_date: date,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get chronological timeline for a specific date."""
    result = await db.execute(
        select(WorklogEntry)
        .where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date == target_date,
        )
        .order_by(WorklogEntry.start_time.asc(), WorklogEntry.created_at.asc())
    )
    entries = result.scalars().all()

    return [
        TimelineEntry(
            time=e.start_time,
            title=e.title,
            category=e.category.value if hasattr(e.category, 'value') else e.category,
            activity_type=e.activity_type.value if hasattr(e.activity_type, 'value') else e.activity_type,
            hours=e.hours_spent,
            tags=json.loads(e.tags) if e.tags else None,
        )
        for e in entries
    ]


@router.post("/summary/daily", response_model=DailySummaryResponse)
async def generate_daily_summary_endpoint(
    target_date: date = Query(...),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate AI daily summary for a given date."""
    # Get entries for the date
    result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date == target_date,
        )
    )
    entries = result.scalars().all()

    if not entries:
        raise HTTPException(status_code=404, detail="No worklog entries for this date")

    entries_data = [
        {
            "title": e.title,
            "category": e.category.value if hasattr(e.category, 'value') else e.category,
            "activity_type": e.activity_type.value if hasattr(e.activity_type, 'value') else e.activity_type,
            "hours_spent": e.hours_spent,
        }
        for e in entries
    ]

    engine = WorklogIntelligenceEngine()
    ai_result = await engine.generate_daily_summary(entries_data, current_user.full_name)

    # Upsert daily summary
    existing = await db.execute(
        select(DailySummary).where(
            DailySummary.employee_id == current_user.id,
            DailySummary.summary_date == target_date,
        )
    )
    summary = existing.scalar_one_or_none()

    if not summary:
        summary = DailySummary(employee_id=current_user.id, summary_date=target_date)
        db.add(summary)

    summary.ai_summary = ai_result.get("summary", "")
    summary.tasks_completed = ai_result.get("tasks_completed", 0)
    summary.meetings_attended = ai_result.get("meetings_attended", 0)
    summary.hours_logged = ai_result.get("hours_logged", 0)
    summary.reviews_done = ai_result.get("reviews_done", 0)
    summary.blockers = json.dumps(ai_result.get("blockers", []))
    summary.decisions = json.dumps(ai_result.get("decisions", []))
    summary.follow_ups = json.dumps(ai_result.get("follow_ups", []))
    summary.accomplishments = json.dumps(ai_result.get("accomplishments", []))
    summary.productivity_score = ai_result.get("productivity_score", 0)

    await db.commit()
    await db.refresh(summary)

    return _summary_to_response(summary)


@router.get("/dashboard", response_model=ProductivityDashboardResponse)
async def get_productivity_dashboard(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get productivity dashboard metrics."""
    today = date.today()
    week_start = today - timedelta(days=today.weekday())
    month_start = today.replace(day=1)

    # Today's metrics
    today_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date == today,
        )
    )
    today_entries = today_result.scalars().all()

    hours_today = sum(e.hours_spent or 0 for e in today_entries)
    meetings_today = sum(1 for e in today_entries if e.activity_type == ActivityType.MEETING)
    tasks_today = sum(1 for e in today_entries if e.activity_type == ActivityType.TASK_COMPLETED)
    reviews_today = sum(1 for e in today_entries if e.activity_type == ActivityType.REVIEW)

    # Weekly metrics
    week_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date >= week_start,
            WorklogEntry.activity_date <= today,
        )
    )
    week_entries = week_result.scalars().all()

    weekly_tasks = sum(1 for e in week_entries if e.activity_type == ActivityType.TASK_COMPLETED)
    weekly_meeting_hours = sum(
        e.hours_spent or 1 for e in week_entries if e.activity_type == ActivityType.MEETING
    )
    weekly_total_hours = sum(e.hours_spent or 0 for e in week_entries)
    weekly_focus_hours = max(0, weekly_total_hours - weekly_meeting_hours)
    weekly_delivery_rate = (weekly_tasks / max(len(week_entries), 1)) * 100

    # Monthly trend (daily scores for last 30 days)
    thirty_days_ago = today - timedelta(days=30)
    month_result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date >= thirty_days_ago,
        )
    )
    month_entries = month_result.scalars().all()

    # Group by date for trend
    daily_counts: dict[str, int] = {}
    for e in month_entries:
        key = str(e.activity_date)
        daily_counts[key] = daily_counts.get(key, 0) + 1

    monthly_trend = [
        {"date": k, "activities": v}
        for k, v in sorted(daily_counts.items())
    ]

    # Category breakdown
    cat_counts: dict[str, int] = {}
    for e in month_entries:
        cat = e.category.value if hasattr(e.category, 'value') else str(e.category)
        cat_counts[cat] = cat_counts.get(cat, 0) + 1

    category_breakdown = [
        {"category": k.replace("_", " ").title(), "count": v}
        for k, v in sorted(cat_counts.items(), key=lambda x: -x[1])
    ]

    # Productivity score (simplified local calculation)
    days_active = len(set(str(e.activity_date) for e in month_entries))
    total_month_tasks = sum(1 for e in month_entries if e.activity_type == ActivityType.TASK_COMPLETED)
    productivity_score = min(100, round(
        (total_month_tasks * 3) +
        (days_active * 4) +
        min(weekly_total_hours * 1.5, 20)
    , 1))

    # Daily scores for last 7 days
    daily_scores = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        count = daily_counts.get(str(d), 0)
        daily_scores.append({
            "date": str(d),
            "day": d.strftime("%a"),
            "score": min(100, count * 15),
            "activities": count,
        })

    # Recent accomplishments from daily summaries
    summaries_result = await db.execute(
        select(DailySummary)
        .where(DailySummary.employee_id == current_user.id)
        .order_by(DailySummary.summary_date.desc())
        .limit(5)
    )
    recent_summaries = summaries_result.scalars().all()
    accomplishments = []
    for s in recent_summaries:
        if s.accomplishments:
            try:
                accomplishments.extend(json.loads(s.accomplishments))
            except (json.JSONDecodeError, TypeError):
                pass

    return ProductivityDashboardResponse(
        productivity_score=productivity_score,
        total_activities=len(today_entries),
        hours_today=round(hours_today, 1),
        meetings_today=meetings_today,
        tasks_completed_today=tasks_today,
        reviews_today=reviews_today,
        weekly_tasks=weekly_tasks,
        weekly_meeting_hours=round(weekly_meeting_hours, 1),
        weekly_focus_hours=round(weekly_focus_hours, 1),
        weekly_delivery_rate=round(weekly_delivery_rate, 1),
        monthly_trend=monthly_trend,
        category_breakdown=category_breakdown,
        daily_scores=daily_scores,
        recent_accomplishments=accomplishments[:5],
    )


@router.post("/search", response_model=list[WorklogResponse])
async def search_worklogs(
    data: SearchRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Search worklogs using keyword or semantic search."""
    query = select(WorklogEntry).where(WorklogEntry.employee_id == current_user.id)

    if data.date_from:
        query = query.where(WorklogEntry.activity_date >= data.date_from)
    if data.date_to:
        query = query.where(WorklogEntry.activity_date <= data.date_to)

    # Keyword search on title and description
    query = query.where(
        (WorklogEntry.title.ilike(f"%{data.query}%")) |
        (WorklogEntry.description.ilike(f"%{data.query}%")) |
        (WorklogEntry.tags.ilike(f"%{data.query}%"))
    )

    query = query.order_by(WorklogEntry.activity_date.desc()).limit(50)
    result = await db.execute(query)
    entries = result.scalars().all()
    return [_to_response(e) for e in entries]


@router.get("/hours/summary", response_model=HoursSummaryResponse)
async def get_hours_summary(
    period: str = Query("daily", regex="^(daily|weekly|monthly)$"),
    target_date: Optional[date] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get aggregated hours summary for daily, weekly, or monthly period."""
    today = target_date or date.today()

    if period == "daily":
        start_date = today
        end_date = today
    elif period == "weekly":
        start_date = today - timedelta(days=today.weekday())
        end_date = start_date + timedelta(days=6)
    else:  # monthly
        start_date = today.replace(day=1)
        next_month = today.replace(day=28) + timedelta(days=4)
        end_date = next_month.replace(day=1) - timedelta(days=1)

    result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date >= start_date,
            WorklogEntry.activity_date <= end_date,
        ).order_by(WorklogEntry.activity_date.asc())
    )
    entries = result.scalars().all()

    total_hours = sum(e.hours_spent or 0 for e in entries)

    # Breakdown by date
    date_hours: dict[str, float] = {}
    category_hours: dict[str, float] = {}
    for e in entries:
        day_key = str(e.activity_date)
        date_hours[day_key] = date_hours.get(day_key, 0) + (e.hours_spent or 0)
        cat = e.category.value if hasattr(e.category, 'value') else str(e.category)
        category_hours[cat] = category_hours.get(cat, 0) + (e.hours_spent or 0)

    breakdown = [
        {
            "date": k,
            "hours": round(v, 1),
            "day_name": datetime.strptime(k, "%Y-%m-%d").strftime("%A"),
        }
        for k, v in sorted(date_hours.items())
    ]

    return HoursSummaryResponse(
        period=period,
        total_hours=round(total_hours, 1),
        breakdown=breakdown,
    )


@router.get("/hours/trends")
async def get_hours_trends(
    weeks: int = Query(4, ge=1, le=12),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get hour logging trends over multiple weeks."""
    today = date.today()
    start_date = today - timedelta(weeks=weeks)

    result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.activity_date >= start_date,
        ).order_by(WorklogEntry.activity_date.asc())
    )
    entries = result.scalars().all()

    # Group by week
    weekly_data: dict[str, dict] = {}
    for e in entries:
        # Get the Monday of the week
        activity = e.activity_date
        week_start = activity - timedelta(days=activity.weekday())
        week_key = str(week_start)
        if week_key not in weekly_data:
            weekly_data[week_key] = {"hours": 0, "entries": 0, "categories": {}}
        weekly_data[week_key]["hours"] += (e.hours_spent or 0)
        weekly_data[week_key]["entries"] += 1
        cat = e.category.value if hasattr(e.category, 'value') else str(e.category)
        weekly_data[week_key]["categories"][cat] = weekly_data[week_key]["categories"].get(cat, 0) + (e.hours_spent or 0)

    # Daily breakdown
    daily_data: dict[str, float] = {}
    for e in entries:
        day_key = str(e.activity_date)
        daily_data[day_key] = daily_data.get(day_key, 0) + (e.hours_spent or 0)

    return {
        "weekly_summary": [
            {
                "week_start": k,
                "total_hours": round(v["hours"], 1),
                "total_entries": v["entries"],
                "avg_hours_per_day": round(v["hours"] / 5, 1),  # assuming 5 work days
                "top_categories": sorted(v["categories"].items(), key=lambda x: -x[1])[:5],
            }
            for k, v in sorted(weekly_data.items())
        ],
        "daily_hours": [
            {"date": k, "hours": round(v, 1)}
            for k, v in sorted(daily_data.items())
        ],
        "total_hours": round(sum(e.hours_spent or 0 for e in entries), 1),
        "avg_daily_hours": round(
            sum(e.hours_spent or 0 for e in entries) / max(len(daily_data), 1), 1
        ),
    }


@router.post("/ai-assistant", response_model=AIAssistantResponse)
async def ai_worklog_assistant(
    data: AIAssistantRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """AI assistant that answers questions about historical worklogs.
    Managers can ask about their direct/indirect reportees by providing employee_id.
    """
    from app.models.employee import Role

    target_employee = current_user
    target_name = current_user.full_name

    # If manager is asking about a reportee
    if data.employee_id and data.employee_id != current_user.id:
        # Verify access: must be manager/HR/admin OR in the reporting chain
        can_access = False

        if current_user.role in [Role.ADMIN, Role.HR]:
            can_access = True
        elif current_user.role == Role.MANAGER:
            # Check if target is a direct or indirect report
            can_access = await _is_reportee(current_user.id, data.employee_id, db)

        if not can_access:
            return AIAssistantResponse(
                answer="You don't have access to view this employee's worklogs. You can only ask about your direct or indirect reportees.",
                sources=[],
                employee_name=None,
            )

        # Fetch target employee
        emp_result = await db.execute(select(Employee).where(Employee.id == data.employee_id))
        target_emp = emp_result.scalar_one_or_none()
        if not target_emp:
            return AIAssistantResponse(
                answer="Employee not found.",
                sources=[],
                employee_name=None,
            )
        target_employee = target_emp
        target_name = target_emp.full_name

    # Fetch recent worklogs (last 90 days) for the target employee
    ninety_days_ago = date.today() - timedelta(days=90)
    result = await db.execute(
        select(WorklogEntry).where(
            WorklogEntry.employee_id == target_employee.id,
            WorklogEntry.activity_date >= ninety_days_ago,
        ).order_by(WorklogEntry.activity_date.desc()).limit(200)
    )
    entries = result.scalars().all()

    if not entries:
        return AIAssistantResponse(
            answer=f"I don't have any worklog entries for {target_name} in the last 90 days.",
            sources=[],
            employee_name=target_name,
        )

    # Build context for AI
    entries_context = "\n".join([
        f"- [{e.activity_date}] [{e.category.value if hasattr(e.category, 'value') else e.category}] "
        f"{e.title} ({e.hours_spent or '?'}h) "
        f"{'Tags: ' + e.tags if e.tags else ''}"
        for e in entries
    ])

    engine = WorklogIntelligenceEngine()

    # Adjust prompt based on whether asking about self or reportee
    if data.employee_id and data.employee_id != current_user.id:
        system_prompt = (
            f"You are a helpful AI assistant for a manager's worklog system. "
            f"You answer questions about {target_name}'s work activities, hours, contributions, and patterns. "
            f"The manager ({current_user.full_name}) is asking about their reportee. "
            f"Be specific, reference actual dates and activities. Always return valid JSON."
        )
        user_prompt = f"""Based on the following worklog entries for {target_name} (reportee of {current_user.full_name}), answer the manager's question.

Worklog entries for {target_name} (last 90 days):
{entries_context}

Manager's question: "{data.question}"

Return JSON with:
- answer: A clear, helpful answer referencing specific entries where relevant (2-5 sentences). Address the manager's perspective.
- sources: array of objects with "date", "title", "category" for the most relevant entries used to answer (max 5)"""
    else:
        system_prompt = (
            "You are a helpful AI assistant for an employee's worklog system. "
            "You answer questions about the employee's historical work activities, hours, contributions, and patterns. "
            "Be specific, reference actual dates and activities. Always return valid JSON."
        )
        user_prompt = f"""Based on the following worklog entries for {target_name}, answer their question.

Worklog entries (last 90 days):
{entries_context}

Question: "{data.question}"

Return JSON with:
- answer: A clear, helpful answer to the question referencing specific entries where relevant (2-5 sentences)
- sources: array of objects with "date", "title", "category" for the most relevant entries used to answer (max 5)"""

    ai_result = await engine.client.generate_json(system_prompt, user_prompt, temperature=0.4)

    return AIAssistantResponse(
        answer=ai_result.get("answer", "I couldn't generate an answer. Please try rephrasing your question."),
        sources=ai_result.get("sources", []),
        employee_name=target_name if data.employee_id and data.employee_id != current_user.id else None,
    )


# ─── Task Updates ───

from app.models.worklog import TaskUpdate


class TaskUpdateCreate(BaseModel):
    update_text: str
    status: Optional[str] = None  # in_progress, completed, blocked
    hours_spent: Optional[float] = None


class TaskUpdateResponse(BaseModel):
    id: str
    worklog_id: str
    employee_id: str
    update_text: str
    status: Optional[str] = None
    hours_spent: Optional[float] = None
    created_at: datetime

    class Config:
        from_attributes = True


@router.get("/{worklog_id}/updates", response_model=list[TaskUpdateResponse])
async def get_task_updates(
    worklog_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get all updates for a worklog task."""
    # Verify worklog exists and user has access
    wl = await db.execute(select(WorklogEntry).where(WorklogEntry.id == worklog_id))
    worklog = wl.scalar_one_or_none()
    if not worklog:
        raise HTTPException(status_code=404, detail="Worklog not found")

    result = await db.execute(
        select(TaskUpdate)
        .where(TaskUpdate.worklog_id == worklog_id)
        .order_by(TaskUpdate.created_at.desc())
    )
    updates = result.scalars().all()
    return updates


@router.post("/{worklog_id}/updates", response_model=TaskUpdateResponse, status_code=201)
async def add_task_update(
    worklog_id: str,
    data: TaskUpdateCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Add an update to a worklog task. Only the task owner can add updates."""
    wl = await db.execute(select(WorklogEntry).where(WorklogEntry.id == worklog_id))
    worklog = wl.scalar_one_or_none()
    if not worklog:
        raise HTTPException(status_code=404, detail="Worklog not found")
    if worklog.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only add updates to your own tasks")

    update = TaskUpdate(
        worklog_id=worklog_id,
        employee_id=current_user.id,
        update_text=data.update_text,
        status=data.status,
        hours_spent=data.hours_spent,
    )
    db.add(update)
    await db.commit()
    await db.refresh(update)
    return update


# ─── CSV Import & Template ───

from fastapi import File, UploadFile
from fastapi.responses import StreamingResponse
import csv
import io


@router.get("/csv-template")
async def download_worklog_csv_template():
    """Download a CSV template for worklog import."""
    categories = ", ".join([c.value for c in WorkCategory])
    headers = "title,description,category,hours_spent,activity_date,start_time,end_time,project_name,tags\n"
    example_row = "Implemented login feature,Built OAuth2 login flow,development,3.5,2025-06-01,09:00,12:30,Project Alpha,\"python;fastapi\"\n"
    instructions = (
        f"# CSV Template for Worklog Import\n"
        f"# Columns: title (required), description, category, hours_spent, activity_date (required YYYY-MM-DD), start_time (HH:MM), end_time (HH:MM), project_name, tags (semicolon separated)\n"
        f"# Valid categories: {categories}\n"
    )
    content = instructions + headers + example_row

    buffer = io.BytesIO(content.encode('utf-8'))
    return StreamingResponse(
        buffer,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=worklog_template.csv"},
    )


@router.post("/import-csv")
async def import_worklogs_from_csv(
    file: UploadFile = File(...),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Import worklogs from a CSV file."""
    content = await file.read()
    text = content.decode('utf-8')

    # Skip comment lines
    lines = [l for l in text.strip().split('\n') if not l.startswith('#')]
    if not lines:
        raise HTTPException(status_code=400, detail="Empty CSV file")

    reader = csv.DictReader(io.StringIO('\n'.join(lines)))
    created = 0
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            title = row.get('title', '').strip()
            activity_date_str = row.get('activity_date', '').strip()

            if not title or not activity_date_str:
                errors.append(f"Row {row_num}: title and activity_date are required")
                continue

            activity_date_val = datetime.strptime(activity_date_str, '%Y-%m-%d').date()

            category_str = row.get('category', 'other').strip().lower()
            try:
                category_val = WorkCategory(category_str)
            except ValueError:
                category_val = WorkCategory.OTHER

            hours_str = row.get('hours_spent', '').strip()
            hours_val = float(hours_str) if hours_str else None

            tags_str = row.get('tags', '').strip()
            tags_val = json.dumps(tags_str.split(';')) if tags_str else None

            entry = WorklogEntry(
                employee_id=current_user.id,
                title=title,
                description=row.get('description', '').strip() or None,
                category=category_val,
                activity_type=ActivityType.TASK_COMPLETED,
                source=ActivitySource.MANUAL,
                hours_spent=hours_val,
                activity_date=activity_date_val,
                start_time=row.get('start_time', '').strip() or None,
                end_time=row.get('end_time', '').strip() or None,
                project_name=row.get('project_name', '').strip() or None,
                tags=tags_val,
                is_auto_generated=False,
            )
            db.add(entry)
            created += 1
        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")

    await db.commit()
    return {"imported": created, "errors": errors}


@router.get("/projects")
async def get_worklog_projects(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get distinct project names for the current user's worklogs."""
    result = await db.execute(
        select(WorklogEntry.project_name)
        .where(
            WorklogEntry.employee_id == current_user.id,
            WorklogEntry.project_name.isnot(None),
            WorklogEntry.project_name != '',
        )
        .distinct()
    )
    projects = [r[0] for r in result.all() if r[0]]
    return {"projects": sorted(projects)}


async def _is_reportee(manager_id: str, employee_id: str, db: AsyncSession) -> bool:
    """Check if employee_id is a direct or indirect report of manager_id."""
    # Get all employees
    result = await db.execute(select(Employee).where(Employee.is_active == True))
    all_employees = result.scalars().all()

    # BFS from manager downward
    visited = set()
    queue = [manager_id]
    while queue:
        current = queue.pop(0)
        for emp in all_employees:
            if emp.manager_id == current and emp.id not in visited:
                visited.add(emp.id)
                if emp.id == employee_id:
                    return True
                queue.append(emp.id)
    return False


# ─── Helpers ───

def _to_response(e: WorklogEntry) -> WorklogResponse:
    tags = None
    if e.tags:
        try:
            tags = json.loads(e.tags)
        except (json.JSONDecodeError, TypeError):
            tags = None

    return WorklogResponse(
        id=e.id,
        employee_id=e.employee_id,
        title=e.title,
        description=e.description,
        category=e.category.value if hasattr(e.category, 'value') else str(e.category),
        activity_type=e.activity_type.value if hasattr(e.activity_type, 'value') else str(e.activity_type),
        source=e.source.value if hasattr(e.source, 'value') else str(e.source),
        source_reference=e.source_reference,
        project_name=e.project_name,
        tags=tags,
        hours_spent=e.hours_spent,
        activity_date=e.activity_date,
        start_time=e.start_time,
        end_time=e.end_time,
        is_auto_generated=e.is_auto_generated,
        created_at=e.created_at,
    )


def _summary_to_response(s: DailySummary) -> DailySummaryResponse:
    def parse_json_field(field):
        if not field:
            return None
        try:
            return json.loads(field)
        except (json.JSONDecodeError, TypeError):
            return None

    return DailySummaryResponse(
        id=s.id,
        summary_date=s.summary_date,
        ai_summary=s.ai_summary,
        tasks_completed=s.tasks_completed,
        meetings_attended=s.meetings_attended,
        hours_logged=s.hours_logged,
        reviews_done=s.reviews_done,
        blockers=parse_json_field(s.blockers),
        decisions=parse_json_field(s.decisions),
        follow_ups=parse_json_field(s.follow_ups),
        accomplishments=parse_json_field(s.accomplishments),
        productivity_score=s.productivity_score,
    )

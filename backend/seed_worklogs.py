"""Seed worklog data for a rich demo with realistic timeline and activities."""
import asyncio
import uuid
import json
import random
from datetime import date, timedelta, datetime, timezone

from sqlalchemy import select
from app.core.database import AsyncSessionLocal, engine, Base
from app.models.employee import Employee
from app.models.worklog import (
    WorklogEntry, DailySummary, ProductivityMetrics,
    WorkCategory, ActivitySource, ActivityType,
)


ACTIVITIES = {
    WorkCategory.DEVELOPMENT: [
        "Implemented user authentication module",
        "Built REST API for worklog management",
        "Developed dashboard analytics component",
        "Created database migration scripts",
        "Implemented WebSocket real-time updates",
        "Built file upload service",
        "Developed notification system",
        "Created CI/CD pipeline configuration",
        "Implemented caching layer with Redis",
        "Built search indexing service",
    ],
    WorkCategory.BUG_FIXING: [
        "Fixed login session timeout issue",
        "Resolved database connection pool leak",
        "Fixed pagination offset error",
        "Patched CORS configuration issue",
        "Fixed race condition in approval workflow",
        "Resolved timezone handling bug",
        "Fixed memory leak in background worker",
    ],
    WorkCategory.CODE_REVIEW: [
        "Reviewed PR for payment integration",
        "Code review for auth module refactor",
        "Reviewed database schema changes",
        "PR review for API versioning",
        "Reviewed frontend accessibility fixes",
    ],
    WorkCategory.MEETING: [
        "Daily standup",
        "Sprint planning session",
        "Architecture review meeting",
        "Customer requirements discussion",
        "Team retrospective",
        "1-on-1 with manager",
        "Cross-team sync on integration",
        "Product roadmap discussion",
    ],
    WorkCategory.DOCUMENTATION: [
        "Wrote API documentation for new endpoints",
        "Updated deployment runbook",
        "Created architecture decision record",
        "Documented data flow diagrams",
        "Updated onboarding guide",
    ],
    WorkCategory.TESTING: [
        "Wrote integration tests for payment flow",
        "Created E2E test scenarios",
        "Performance testing for search API",
        "Security testing for auth endpoints",
    ],
    WorkCategory.DEPLOYMENT: [
        "Deployed v2.3 to staging environment",
        "Production release validation",
        "Rollback and hotfix deployment",
        "Infrastructure scaling for load test",
    ],
    WorkCategory.RESEARCH: [
        "Evaluated vector database options",
        "Research on AI summarization approaches",
        "POC for real-time streaming",
        "Benchmarked search engine alternatives",
    ],
    WorkCategory.INTEGRATION: [
        "Integrated Jira API for task sync",
        "Set up Zoho People webhook",
        "Connected GitHub webhook for commits",
        "Integrated Slack notifications",
    ],
    WorkCategory.SUPPORT: [
        "Resolved customer data export issue",
        "Investigated production alert",
        "Supported QA team with test environment",
        "Helped onboard new team member",
    ],
}

TIMES = [
    ("09:00", "09:30"), ("09:30", "10:00"), ("10:00", "11:00"),
    ("11:00", "12:00"), ("12:00", "12:30"), ("13:00", "14:00"),
    ("14:00", "15:00"), ("15:00", "16:00"), ("16:00", "17:00"),
    ("17:00", "18:00"),
]

TAGS_POOL = [
    ["Python", "FastAPI"], ["React", "TypeScript"], ["SQL", "PostgreSQL"],
    ["Azure", "Cloud"], ["Docker", "Kubernetes"], ["CI/CD", "GitHub Actions"],
    ["REST API", "Integration"], ["Redis", "Caching"], ["Security", "Auth"],
    ["Performance", "Optimization"], ["AI", "OpenAI"], ["Testing", "QA"],
]


async def seed_worklogs():
    async with AsyncSessionLocal() as db:
        # Get all employees
        result = await db.execute(select(Employee))
        employees = result.scalars().all()

        if not employees:
            print("No employees found. Run seed_data.py first.")
            return

        today = date.today()
        entries_count = 0

        for emp in employees:  # Seed for all employees
            # Generate 30 days of worklogs
            for days_ago in range(30):
                current_date = today - timedelta(days=days_ago)

                # Skip weekends
                if current_date.weekday() >= 5:
                    continue

                # 4-8 activities per day
                num_activities = random.randint(4, 8)
                day_categories = random.sample(list(ACTIVITIES.keys()), min(num_activities, len(ACTIVITIES)))

                used_times = random.sample(TIMES, min(num_activities, len(TIMES)))

                for i in range(num_activities):
                    category = day_categories[i % len(day_categories)]
                    titles = ACTIVITIES[category]
                    title = random.choice(titles)
                    time_slot = used_times[i] if i < len(used_times) else (None, None)

                    # Map categories to activity types
                    type_map = {
                        WorkCategory.DEVELOPMENT: ActivityType.TASK_COMPLETED,
                        WorkCategory.BUG_FIXING: ActivityType.TASK_COMPLETED,
                        WorkCategory.CODE_REVIEW: ActivityType.REVIEW,
                        WorkCategory.MEETING: ActivityType.MEETING,
                        WorkCategory.DOCUMENTATION: ActivityType.DOCUMENTATION,
                        WorkCategory.TESTING: ActivityType.TASK_COMPLETED,
                        WorkCategory.DEPLOYMENT: ActivityType.DEPLOYMENT,
                        WorkCategory.RESEARCH: ActivityType.RESEARCH,
                        WorkCategory.INTEGRATION: ActivityType.TASK_COMPLETED,
                        WorkCategory.SUPPORT: ActivityType.PRODUCTION_SUPPORT,
                    }

                    hours = round(random.uniform(0.5, 2.5), 1)
                    if category == WorkCategory.MEETING:
                        hours = round(random.uniform(0.5, 1.5), 1)

                    source = random.choices(
                        [ActivitySource.MANUAL, ActivitySource.JIRA, ActivitySource.GITHUB, ActivitySource.AI_GENERATED],
                        weights=[0.3, 0.3, 0.2, 0.2],
                    )[0]

                    # Assign some worklogs to projects randomly
                    project_names = ['Project Alpha', 'Project Beta', 'ABC', None, None, None]
                    assigned_project = random.choice(project_names)

                    entry = WorklogEntry(
                        id=str(uuid.uuid4()),
                        employee_id=emp.id,
                        title=title,
                        description=f"Worked on: {title}. Part of the ongoing sprint deliverables.",
                        category=category,
                        activity_type=type_map.get(category, ActivityType.TASK_COMPLETED),
                        source=source,
                        source_reference=f"PRV-{random.randint(100, 999)}" if source == ActivitySource.JIRA else None,
                        tags=json.dumps(random.choice(TAGS_POOL)),
                        hours_spent=hours,
                        activity_date=current_date,
                        start_time=time_slot[0],
                        end_time=time_slot[1],
                        project_name=assigned_project,
                        is_auto_generated=source != ActivitySource.MANUAL,
                        ai_confidence=round(random.uniform(0.75, 0.98), 2) if source == ActivitySource.AI_GENERATED else None,
                        created_at=datetime(
                            current_date.year, current_date.month, current_date.day,
                            random.randint(9, 18), random.randint(0, 59),
                            tzinfo=timezone.utc
                        ),
                    )
                    db.add(entry)
                    entries_count += 1

                # Create daily summary for some days
                if days_ago < 14:
                    tasks = random.randint(3, 7)
                    meetings = random.randint(1, 3)
                    hours_total = round(random.uniform(6, 9), 1)
                    score = round(random.uniform(65, 95), 1)

                    summary = DailySummary(
                        id=str(uuid.uuid4()),
                        employee_id=emp.id,
                        summary_date=current_date,
                        ai_summary=f"Productive day with {tasks} tasks completed and {meetings} meetings. "
                                   f"Focus areas included development and code reviews.",
                        tasks_completed=tasks,
                        meetings_attended=meetings,
                        hours_logged=hours_total,
                        reviews_done=random.randint(0, 2),
                        blockers=json.dumps(random.choice([
                            [], ["Waiting for API credentials from vendor"],
                            ["Deployment pipeline timeout needs investigation"],
                        ])),
                        decisions=json.dumps(random.choice([
                            [], ["Use PostgreSQL full-text search instead of Elasticsearch"],
                            ["Adopt event-driven architecture for notifications"],
                        ])),
                        follow_ups=json.dumps(random.choice([
                            [], ["Schedule architecture review for new service"],
                            ["Follow up with QA on test coverage report"],
                        ])),
                        accomplishments=json.dumps(random.choice([
                            ["Delivered key feature ahead of schedule"],
                            ["Resolved critical production issue within SLA"],
                            ["Successfully onboarded new team member"],
                            [],
                        ])),
                        productivity_score=score,
                    )
                    db.add(summary)

        await db.commit()
        print(f"✅ Worklog seed data created!")
        print(f"   - {entries_count} worklog entries across {len(employees)} employees")
        print(f"   - ~14 days of daily summaries per employee")
        print(f"   - Covers last 30 weekdays")


if __name__ == "__main__":
    asyncio.run(seed_worklogs())

"""Export endpoints for downloading appraisal data as CSV."""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import csv
import io

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee
from app.models.contribution import Contribution, ContributionStatus
from app.models.certification import Certification
from app.models.worklog import WorklogEntry

router = APIRouter(prefix="/export", tags=["Export"])


@router.get("/contributions")
async def export_contributions_csv(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export all contributions as CSV."""
    result = await db.execute(
        select(Contribution)
        .where(Contribution.employee_id == current_user.id)
        .order_by(Contribution.contribution_date.desc())
    )
    contributions = result.scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Title', 'Category', 'Source', 'Status', 'Impact Score', 'Date'])
    for c in contributions:
        writer.writerow([
            c.title,
            c.category.value if hasattr(c.category, 'value') else c.category,
            c.source.value if hasattr(c.source, 'value') else c.source,
            c.status.value if hasattr(c.status, 'value') else c.status,
            c.impact_score or '',
            str(c.contribution_date),
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=contributions_{current_user.full_name.replace(' ', '_')}.csv"},
    )


@router.get("/worklogs")
async def export_worklogs_csv(
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export worklogs as CSV."""
    result = await db.execute(
        select(WorklogEntry)
        .where(WorklogEntry.employee_id == current_user.id)
        .order_by(WorklogEntry.activity_date.desc())
    )
    entries = result.scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['Date', 'Title', 'Category', 'Activity Type', 'Hours', 'Source', 'Tags'])
    for e in entries:
        import json
        tags = ''
        if e.tags:
            try:
                tags = ', '.join(json.loads(e.tags))
            except (json.JSONDecodeError, TypeError):
                pass
        writer.writerow([
            str(e.activity_date),
            e.title,
            e.category.value if hasattr(e.category, 'value') else e.category,
            e.activity_type.value if hasattr(e.activity_type, 'value') else e.activity_type,
            e.hours_spent or '',
            e.source.value if hasattr(e.source, 'value') else e.source,
            tags,
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=worklogs_{current_user.full_name.replace(' ', '_')}.csv"},
    )


@router.get("/appraisal-summary")
async def export_appraisal_markdown(
    period: str = "2025-2026",
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export appraisal summary as Markdown."""
    from app.models.appraisal_summary import AppraisalSummary
    import json

    result = await db.execute(
        select(AppraisalSummary).where(
            AppraisalSummary.employee_id == current_user.id,
            AppraisalSummary.appraisal_period == period,
        )
    )
    summary = result.scalar_one_or_none()
    if not summary:
        raise HTTPException(status_code=404, detail="No summary found for this period")

    def parse_json(s):
        if not s:
            return []
        try:
            return json.loads(s)
        except (json.JSONDecodeError, TypeError):
            return []

    md = f"""# Appraisal Summary - {current_user.full_name}
## Period: {summary.appraisal_period}

### Performance Summary
{summary.ai_generated_summary or 'Not generated'}

### Key Strengths
"""
    for s in parse_json(summary.strengths):
        md += f"- {s}\n"

    md += "\n### Areas for Improvement\n"
    for a in parse_json(summary.areas_of_improvement):
        md += f"- {a}\n"

    md += "\n### Skill Recommendations\n"
    for r in parse_json(summary.skill_recommendations):
        md += f"- {r}\n"

    if summary.overall_rating:
        md += f"\n### Overall Rating: {summary.overall_rating}/5\n"

    md += f"\n---\n*Generated on {summary.generated_at or 'N/A'}*\n"

    return StreamingResponse(
        iter([md]),
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename=appraisal_{current_user.full_name.replace(' ', '_')}_{period}.md"},
    )

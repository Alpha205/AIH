from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timezone
import json

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee
from app.models.contribution import Contribution, ContributionStatus
from app.models.certification import Certification
from app.models.appraisal_summary import AppraisalSummary, SummaryStatus
from app.schemas.appraisal import (
    GenerateSummaryRequest,
    AppraisalSummaryResponse,
    ManagerReviewRequest,
)
from app.ai.summary_generator import AppraisalSummaryGenerator

router = APIRouter(prefix="/appraisals", tags=["Appraisals"])


@router.post("/generate", response_model=AppraisalSummaryResponse)
async def generate_appraisal_summary(
    data: GenerateSummaryRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate an AI-powered appraisal summary for the current user."""
    # Fetch approved contributions
    result = await db.execute(
        select(Contribution).where(
            Contribution.employee_id == current_user.id,
            Contribution.status == ContributionStatus.APPROVED,
        )
    )
    contributions = result.scalars().all()

    # Fetch certifications
    cert_result = await db.execute(
        select(Certification).where(
            Certification.employee_id == current_user.id
        )
    )
    certifications = cert_result.scalars().all()

    # Prepare data for AI
    contributions_data = [
        {
            "title": c.title,
            "description": c.description or "",
            "category": c.category.value,
            "impact_score": c.impact_score,
            "contribution_date": str(c.contribution_date),
        }
        for c in contributions
    ]

    certifications_data = [
        {
            "name": c.name,
            "issuing_organization": c.issuing_organization,
            "issue_date": str(c.issue_date),
        }
        for c in certifications
    ]

    # Generate AI summary
    try:
        generator = AppraisalSummaryGenerator()
        ai_result = await generator.generate_summary(
            employee_name=current_user.full_name,
            contributions=contributions_data,
            certifications=certifications_data,
        )
    except Exception as e:
        raise HTTPException(
            status_code=503,
            detail=f"AI service temporarily unavailable: {str(e)[:200]}. Please try again in a moment."
        )

    # Create or update appraisal summary
    existing = await db.execute(
        select(AppraisalSummary).where(
            AppraisalSummary.employee_id == current_user.id,
            AppraisalSummary.appraisal_period == data.appraisal_period,
        )
    )
    summary = existing.scalar_one_or_none()

    if summary:
        summary.ai_generated_summary = ai_result.get("summary", "")
        summary.strengths = json.dumps(ai_result.get("strengths", []))
        summary.areas_of_improvement = json.dumps(
            ai_result.get("areas_of_improvement", [])
        )
        summary.skill_recommendations = json.dumps(
            ai_result.get("skill_recommendations", [])
        )
        summary.status = SummaryStatus.GENERATED
        summary.generated_at = datetime.now(timezone.utc)
    else:
        summary = AppraisalSummary(
            employee_id=current_user.id,
            appraisal_period=data.appraisal_period,
            ai_generated_summary=ai_result.get("summary", ""),
            strengths=json.dumps(ai_result.get("strengths", [])),
            areas_of_improvement=json.dumps(
                ai_result.get("areas_of_improvement", [])
            ),
            skill_recommendations=json.dumps(
                ai_result.get("skill_recommendations", [])
            ),
            status=SummaryStatus.GENERATED,
            generated_at=datetime.now(timezone.utc),
        )
        db.add(summary)

    await db.commit()
    await db.refresh(summary)
    return summary


@router.get("/{appraisal_period}", response_model=AppraisalSummaryResponse)
async def get_appraisal_summary(
    appraisal_period: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get the appraisal summary for a specific period."""
    result = await db.execute(
        select(AppraisalSummary).where(
            AppraisalSummary.employee_id == current_user.id,
            AppraisalSummary.appraisal_period == appraisal_period,
        )
    )
    summary = result.scalar_one_or_none()
    if not summary:
        raise HTTPException(status_code=404, detail="Appraisal summary not found")
    return summary


@router.put("/{summary_id}/review", response_model=AppraisalSummaryResponse)
async def manager_review(
    summary_id: str,
    data: ManagerReviewRequest,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Manager reviews and finalizes an appraisal summary."""
    from app.models.employee import Role

    if current_user.role not in [Role.MANAGER, Role.HR, Role.ADMIN]:
        raise HTTPException(status_code=403, detail="Only managers can review")

    result = await db.execute(
        select(AppraisalSummary).where(AppraisalSummary.id == summary_id)
    )
    summary = result.scalar_one_or_none()
    if not summary:
        raise HTTPException(status_code=404, detail="Summary not found")

    if data.manager_comments is not None:
        summary.manager_comments = data.manager_comments
    if data.overall_rating is not None:
        summary.overall_rating = data.overall_rating
    summary.status = data.status

    await db.commit()
    await db.refresh(summary)
    return summary

from fastapi import APIRouter, Depends, HTTPException, Query, File, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
import csv
import io
from datetime import datetime

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.employee import Employee
from app.models.contribution import Contribution, ContributionStatus, ContributionCategory, ContributionSource
from app.schemas.contribution import (
    ContributionCreate,
    ContributionUpdate,
    ContributionResponse,
    ContributionListResponse,
)
from app.services.contribution_service import ContributionService

router = APIRouter(prefix="/contributions", tags=["Contributions"])


@router.post("/", response_model=ContributionResponse, status_code=201)
async def create_contribution(
    data: ContributionCreate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ContributionService(db)
    contribution = await service.create(current_user.id, data)
    return contribution


@router.get("/", response_model=ContributionListResponse)
async def list_contributions(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: Optional[ContributionStatus] = None,
    source: Optional[str] = None,
    category: Optional[str] = None,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ContributionService(db)
    contributions, total = await service.get_by_employee(
        current_user.id, page, page_size, status, source, category
    )
    return ContributionListResponse(
        contributions=contributions,
        total=total,
        page=page,
        page_size=page_size,
    )


# ─── CSV Import & Template (must be before /{contribution_id} routes) ───

@router.get("/csv-template")
async def download_contribution_csv_template():
    """Download a CSV template for contribution import."""
    categories = ", ".join([c.value for c in ContributionCategory])
    headers = "title,description,category,contribution_date,project_name\n"
    example_row = "Delivered payment module,Completed full payment integration with Stripe,project_delivery,2025-06-01,Project Alpha\n"
    instructions = (
        f"# CSV Template for Contribution Import\n"
        f"# Columns: title (required), description, category (required), contribution_date (required YYYY-MM-DD), project_name\n"
        f"# Valid categories: {categories}\n"
    )
    content = instructions + headers + example_row

    buffer = io.BytesIO(content.encode('utf-8'))
    return StreamingResponse(
        buffer,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=contribution_template.csv"},
    )


@router.post("/import-csv")
async def import_contributions_from_csv(
    file: UploadFile = File(...),
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Import contributions from a CSV file."""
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
            category_str = row.get('category', '').strip().lower()
            date_str = row.get('contribution_date', '').strip()

            if not title or not category_str or not date_str:
                errors.append(f"Row {row_num}: title, category, and contribution_date are required")
                continue

            try:
                category_val = ContributionCategory(category_str)
            except ValueError:
                errors.append(f"Row {row_num}: invalid category '{category_str}'")
                continue

            contribution_date_val = datetime.strptime(date_str, '%Y-%m-%d')

            contribution = Contribution(
                employee_id=current_user.id,
                title=title,
                description=row.get('description', '').strip() or None,
                category=category_val,
                source=ContributionSource.MANUAL,
                project_name=row.get('project_name', '').strip() or None,
                contribution_date=contribution_date_val,
                status=ContributionStatus.PENDING,
            )
            db.add(contribution)
            created += 1
        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")

    await db.commit()
    return {"imported": created, "errors": errors}


# ─── Individual contribution routes ───

@router.get("/{contribution_id}", response_model=ContributionResponse)
async def get_contribution(
    contribution_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ContributionService(db)
    contribution = await service.get_by_id(contribution_id)
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")
    if contribution.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    return contribution


@router.put("/{contribution_id}", response_model=ContributionResponse)
async def update_contribution(
    contribution_id: str,
    data: ContributionUpdate,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ContributionService(db)
    contribution = await service.get_by_id(contribution_id)
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")
    if contribution.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if contribution.status not in [ContributionStatus.PENDING, ContributionStatus.NEEDS_REVIEW]:
        raise HTTPException(
            status_code=400,
            detail="Only pending or needs revision contributions can be edited",
        )

    updated = await service.update(contribution_id, data)
    return updated


@router.delete("/{contribution_id}", status_code=204)
async def delete_contribution(
    contribution_id: str,
    current_user: Employee = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ContributionService(db)
    contribution = await service.get_by_id(contribution_id)
    if not contribution:
        raise HTTPException(status_code=404, detail="Contribution not found")
    if contribution.employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    if contribution.status not in [ContributionStatus.PENDING, ContributionStatus.NEEDS_REVIEW]:
        raise HTTPException(
            status_code=400,
            detail="Only pending or needs revision contributions can be deleted",
        )

    await service.delete(contribution_id)
    return None

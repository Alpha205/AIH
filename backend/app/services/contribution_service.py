from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional

from app.models.contribution import Contribution, ContributionStatus
from app.schemas.contribution import ContributionCreate, ContributionUpdate


class ContributionService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, employee_id: str, data: ContributionCreate) -> Contribution:
        contribution = Contribution(
            employee_id=employee_id,
            title=data.title,
            description=data.description,
            category=data.category,
            source=data.source,
            source_reference=data.source_reference,
            impact_score=data.impact_score,
            project_name=data.project_name,
            contribution_date=data.contribution_date,
        )
        self.db.add(contribution)
        await self.db.commit()
        await self.db.refresh(contribution)
        return contribution

    async def get_by_id(self, contribution_id: str) -> Optional[Contribution]:
        result = await self.db.execute(
            select(Contribution).where(Contribution.id == contribution_id)
        )
        return result.scalar_one_or_none()

    async def get_by_employee(
        self,
        employee_id: str,
        page: int = 1,
        page_size: int = 20,
        status: Optional[ContributionStatus] = None,
        source: Optional[str] = None,
        category: Optional[str] = None,
    ) -> tuple[list[Contribution], int]:
        query = select(Contribution).where(
            Contribution.employee_id == employee_id
        )
        if status:
            query = query.where(Contribution.status == status)
        if source:
            query = query.where(Contribution.source == source)
        if category:
            query = query.where(Contribution.category == category)

        # Count total
        count_query = select(func.count()).select_from(query.subquery())
        total = (await self.db.execute(count_query)).scalar()

        # Paginate
        query = query.order_by(Contribution.contribution_date.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await self.db.execute(query)
        contributions = result.scalars().all()
        return contributions, total

    async def get_pending_for_manager(
        self, manager_id: str, page: int = 1, page_size: int = 20
    ) -> tuple[list[Contribution], int]:
        """Get contributions pending approval for a manager's team."""
        from app.models.employee import Employee

        # Get employees managed by this manager
        emp_query = select(Employee.id).where(Employee.manager_id == manager_id)
        emp_result = await self.db.execute(emp_query)
        employee_ids = [r[0] for r in emp_result.all()]

        if not employee_ids:
            return [], 0

        query = select(Contribution).where(
            Contribution.employee_id.in_(employee_ids),
            Contribution.status == ContributionStatus.PENDING,
        )

        count_query = select(func.count()).select_from(query.subquery())
        total = (await self.db.execute(count_query)).scalar()

        query = query.order_by(Contribution.created_at.desc())
        query = query.offset((page - 1) * page_size).limit(page_size)

        result = await self.db.execute(query)
        contributions = result.scalars().all()
        return contributions, total

    async def update(
        self, contribution_id: str, data: ContributionUpdate
    ) -> Optional[Contribution]:
        contribution = await self.get_by_id(contribution_id)
        if not contribution:
            return None

        update_data = data.model_dump(exclude_unset=True)
        for key, value in update_data.items():
            setattr(contribution, key, value)

        # If an employee revises a contribution that was returned for changes,
        # move it back to pending so the manager sees it again for review.
        if contribution.status == ContributionStatus.NEEDS_REVIEW:
            contribution.status = ContributionStatus.PENDING

        await self.db.commit()
        await self.db.refresh(contribution)
        return contribution

    async def update_status(
        self, contribution_id: str, status: ContributionStatus
    ) -> Optional[Contribution]:
        contribution = await self.get_by_id(contribution_id)
        if not contribution:
            return None
        contribution.status = status
        await self.db.commit()
        await self.db.refresh(contribution)
        return contribution

    async def delete(self, contribution_id: str) -> bool:
        contribution = await self.get_by_id(contribution_id)
        if not contribution:
            return False
        await self.db.delete(contribution)
        await self.db.commit()
        return True

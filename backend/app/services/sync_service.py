from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.jira_client import JiraClient
from app.models.contribution import Contribution, ContributionSource, ContributionStatus
from app.models.employee import Employee
from app.schemas.contribution import ContributionCreate


class SyncService:
    """Service to synchronize contributions from external systems."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.jira_client = JiraClient()

    async def sync_jira_contributions(
        self, employee: Employee, start_date: str, end_date: str
    ) -> list[Contribution]:
        """Sync completed Jira issues as contributions."""
        if not employee.jira_account_id:
            return []

        issues = await self.jira_client.get_issues_for_user(
            account_id=employee.jira_account_id,
            start_date=start_date,
            end_date=end_date,
        )

        new_contributions = []
        for issue in issues:
            mapped = self.jira_client.map_issue_to_contribution(issue)

            # Check if already imported (by source_reference)
            from sqlalchemy import select

            existing = await self.db.execute(
                select(Contribution).where(
                    Contribution.employee_id == employee.id,
                    Contribution.source == ContributionSource.JIRA,
                    Contribution.source_reference == mapped["source_reference"],
                )
            )
            if existing.scalar_one_or_none():
                continue

            contribution = Contribution(
                employee_id=employee.id,
                title=mapped["title"],
                description=mapped["description"],
                category=mapped["category"],
                source=ContributionSource.JIRA,
                source_reference=mapped["source_reference"],
                contribution_date=mapped["contribution_date"],
                status=ContributionStatus.PENDING,
            )
            self.db.add(contribution)
            new_contributions.append(contribution)

        await self.db.commit()
        return new_contributions

import httpx
from typing import Optional
from datetime import datetime

from app.core.config import get_settings


class JiraClient:
    """Client for Jira REST API integration."""

    def __init__(self):
        settings = get_settings()
        self.base_url = settings.jira_base_url
        self.email = settings.jira_email
        self.api_token = settings.jira_api_token

    @property
    def _auth(self):
        return (self.email, self.api_token)

    @property
    def _headers(self):
        return {"Accept": "application/json", "Content-Type": "application/json"}

    async def get_issues_for_user(
        self,
        account_id: str,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        max_results: int = 100,
    ) -> list[dict]:
        """Fetch completed issues assigned to a user within a date range."""
        jql_parts = [
            f'assignee = "{account_id}"',
            'status = "Done"',
        ]
        if start_date:
            jql_parts.append(f'resolved >= "{start_date}"')
        if end_date:
            jql_parts.append(f'resolved <= "{end_date}"')

        jql = " AND ".join(jql_parts)

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/rest/api/3/search",
                params={
                    "jql": jql,
                    "maxResults": max_results,
                    "fields": "summary,description,status,priority,project,issuetype,resolutiondate,labels,created",
                },
                auth=self._auth,
                headers=self._headers,
            )
            response.raise_for_status()
            data = response.json()
            return data.get("issues", [])

    async def get_issue_details(self, issue_key: str) -> dict:
        """Fetch detailed information about a specific Jira issue."""
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/rest/api/3/issue/{issue_key}",
                auth=self._auth,
                headers=self._headers,
            )
            response.raise_for_status()
            return response.json()

    def map_issue_to_contribution(self, issue: dict) -> dict:
        """Map a Jira issue to our contribution format."""
        fields = issue.get("fields", {})
        issue_type = fields.get("issuetype", {}).get("name", "").lower()

        # Map Jira issue types to contribution categories
        category_map = {
            "bug": "bug_fix",
            "story": "project_delivery",
            "task": "project_delivery",
            "epic": "project_delivery",
            "improvement": "process_improvement",
        }
        category = category_map.get(issue_type, "project_delivery")

        resolution_date = fields.get("resolutiondate")
        contribution_date = (
            datetime.fromisoformat(resolution_date.replace("Z", "+00:00"))
            if resolution_date
            else datetime.now()
        )

        return {
            "title": f"[{issue.get('key')}] {fields.get('summary', '')}",
            "description": self._extract_description(fields.get("description")),
            "category": category,
            "source": "jira",
            "source_reference": issue.get("key"),
            "contribution_date": contribution_date,
        }

    def _extract_description(self, description: dict | None) -> str:
        """Extract plain text from Jira's Atlassian Document Format."""
        if not description:
            return ""
        if isinstance(description, str):
            return description
        # Simplified ADF extraction
        content_parts = []
        for block in description.get("content", []):
            for inline in block.get("content", []):
                if inline.get("type") == "text":
                    content_parts.append(inline.get("text", ""))
        return " ".join(content_parts)

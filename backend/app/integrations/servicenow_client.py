"""ServiceNow integration for incident tracking and contribution mapping."""
import httpx
from typing import Optional
from datetime import datetime


class ServiceNowClient:
    """Client for ServiceNow REST API to fetch incidents and work data."""

    def __init__(self, instance_url: str, username: str, password: str):
        """
        Args:
            instance_url: e.g., https://your-instance.service-now.com
            username: ServiceNow API username
            password: ServiceNow API password
        """
        self.instance_url = instance_url.rstrip("/")
        self.auth = (username, password)

    async def test_connection(self) -> dict:
        """Test the connection to ServiceNow."""
        url = f"{self.instance_url}/api/now/table/sys_user?sysparm_limit=1"
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, auth=self.auth)
            response.raise_for_status()
            return {"status": "connected", "instance": self.instance_url}

    async def get_incidents_by_user(
        self,
        user_email: str,
        limit: int = 50,
        since_days: int = 90,
    ) -> list[dict]:
        """Fetch incidents assigned to or resolved by a user."""
        # First find the sys_id of the user by email
        user_url = f"{self.instance_url}/api/now/table/sys_user?sysparm_query=email={user_email}&sysparm_limit=1"
        async with httpx.AsyncClient(timeout=30.0) as client:
            user_response = await client.get(user_url, auth=self.auth)
            user_response.raise_for_status()
            users = user_response.json().get("result", [])
            if not users:
                return []

            user_sys_id = users[0]["sys_id"]

            # Fetch incidents
            query = (
                f"assigned_to={user_sys_id}"
                f"^ORresolved_by={user_sys_id}"
                f"^sys_updated_on>javascript:gs.daysAgoStart({since_days})"
            )
            fields = (
                "number,short_description,state,priority,assignment_group,"
                "resolved_at,work_notes,close_notes,sys_created_on,sys_updated_on,"
                "category,subcategory,time_worked"
            )
            incidents_url = (
                f"{self.instance_url}/api/now/table/incident"
                f"?sysparm_query={query}"
                f"&sysparm_fields={fields}"
                f"&sysparm_limit={limit}"
                f"&sysparm_display_value=true"
            )

            inc_response = await client.get(incidents_url, auth=self.auth)
            inc_response.raise_for_status()
            return inc_response.json().get("result", [])

    async def get_all_incidents(
        self,
        limit: int = 100,
        since_days: int = 30,
    ) -> list[dict]:
        """Fetch all recent incidents."""
        query = f"sys_updated_on>javascript:gs.daysAgoStart({since_days})"
        fields = (
            "number,short_description,state,priority,assignment_group,"
            "assigned_to,resolved_by,resolved_at,work_notes,close_notes,"
            "sys_created_on,sys_updated_on,category,subcategory,time_worked"
        )
        url = (
            f"{self.instance_url}/api/now/table/incident"
            f"?sysparm_query={query}"
            f"&sysparm_fields={fields}"
            f"&sysparm_limit={limit}"
            f"&sysparm_display_value=true"
        )

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, auth=self.auth)
            response.raise_for_status()
            return response.json().get("result", [])

    @staticmethod
    def map_incident_to_contribution(incident: dict, employee_id: str) -> dict:
        """Map a ServiceNow incident to a contribution record."""
        # Determine category based on state and priority
        priority = incident.get("priority", "4 - Low")
        state = incident.get("state", "")

        if "1 - Critical" in priority or "2 - High" in priority:
            category = "production_issue" if "Resolved" in state else "bug_fix"
        else:
            category = "bug_fix"

        # Map to contribution-friendly category
        category_map = {
            "production_issue": "project_delivery",
            "bug_fix": "bug_fix",
        }

        title = f"[{incident.get('number', '')}] {incident.get('short_description', 'Incident Resolution')}"

        description_parts = [
            f"Incident: {incident.get('number', '')}",
            f"Priority: {priority}",
            f"Status: {state}",
            f"Category: {incident.get('category', '')}",
        ]
        if incident.get("close_notes"):
            description_parts.append(f"Resolution: {incident['close_notes']}")

        return {
            "employee_id": employee_id,
            "title": title[:500],
            "description": "\n".join(description_parts),
            "category": category_map.get(category, "bug_fix"),
            "source": "servicenow",
            "source_reference": incident.get("number", ""),
            "contribution_date": incident.get("sys_updated_on") or incident.get("sys_created_on"),
            "hours_spent": _parse_time_worked(incident.get("time_worked")),
        }


def _parse_time_worked(time_str: Optional[str]) -> Optional[float]:
    """Parse ServiceNow time_worked field to hours."""
    if not time_str:
        return None
    try:
        # Format is usually "HH:MM:SS" or seconds
        parts = time_str.split(":")
        if len(parts) == 3:
            return round(int(parts[0]) + int(parts[1]) / 60, 1)
        return round(float(time_str) / 3600, 1)
    except (ValueError, TypeError):
        return None

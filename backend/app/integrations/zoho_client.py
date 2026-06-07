import httpx
from typing import Optional

from app.core.config import get_settings


class ZohoClient:
    """Client for Zoho People REST API integration."""

    def __init__(self):
        settings = get_settings()
        self.client_id = settings.zoho_client_id
        self.client_secret = settings.zoho_client_secret
        self.refresh_token = settings.zoho_refresh_token
        self.base_url = settings.zoho_base_url
        self._access_token: Optional[str] = None

    async def _get_access_token(self) -> str:
        """Refresh the OAuth access token."""
        if self._access_token:
            return self._access_token

        async with httpx.AsyncClient() as client:
            response = await client.post(
                "https://accounts.zoho.com/oauth/v2/token",
                params={
                    "refresh_token": self.refresh_token,
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "grant_type": "refresh_token",
                },
            )
            response.raise_for_status()
            data = response.json()
            self._access_token = data["access_token"]
            return self._access_token

    @property
    async def _headers(self):
        token = await self._get_access_token()
        return {
            "Authorization": f"Zoho-oauthtoken {token}",
            "Content-Type": "application/json",
        }

    async def get_employee_details(self, employee_id: str) -> dict:
        """Fetch employee details from Zoho People."""
        headers = await self._headers
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/forms/P_EmployeeView/records",
                params={"searchColumn": "EMPLOYEEID", "searchValue": employee_id},
                headers=headers,
            )
            response.raise_for_status()
            return response.json()

    async def get_attendance_records(
        self, employee_id: str, from_date: str, to_date: str
    ) -> list[dict]:
        """Fetch attendance records for productivity analysis."""
        headers = await self._headers
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/attendance",
                params={
                    "empId": employee_id,
                    "sdate": from_date,
                    "edate": to_date,
                },
                headers=headers,
            )
            response.raise_for_status()
            return response.json()

    async def get_leave_records(
        self, employee_id: str, from_date: str, to_date: str
    ) -> list[dict]:
        """Fetch leave records for an employee."""
        headers = await self._headers
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/forms/P_ApplyLeaveView/records",
                params={
                    "searchColumn": "EMPLOYEEID",
                    "searchValue": employee_id,
                    "fromDate": from_date,
                    "toDate": to_date,
                },
                headers=headers,
            )
            response.raise_for_status()
            return response.json()

    async def get_goals(self, employee_id: str) -> list[dict]:
        """Fetch performance goals for an employee."""
        headers = await self._headers
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/forms/P_GoalView/records",
                params={"searchColumn": "EMPLOYEEID", "searchValue": employee_id},
                headers=headers,
            )
            response.raise_for_status()
            return response.json()

    async def get_all_employees(self) -> list[dict]:
        """Fetch all employees from Zoho People directory."""
        headers = await self._headers
        employees = []
        index = 1
        async with httpx.AsyncClient(timeout=60.0) as client:
            while True:
                response = await client.get(
                    f"{self.base_url}/forms/P_EmployeeView/records",
                    params={"sIndex": index, "limit": 200},
                    headers=headers,
                )
                response.raise_for_status()
                data = response.json()
                if isinstance(data, dict) and data.get("response"):
                    records = data["response"].get("result", [])
                    if not records:
                        break
                    employees.extend(records)
                    index += 200
                elif isinstance(data, list):
                    employees.extend(data)
                    break
                else:
                    break
        return employees

    @staticmethod
    def map_employee(zoho_record: dict) -> dict:
        """Map Zoho People record to our employee format."""
        # Zoho People field names vary by organization setup
        # Common fields: EmployeeID, FirstName, LastName, EmailID, Department, Designation, Reporting_To
        first = zoho_record.get("FirstName", zoho_record.get("First_Name", ""))
        last = zoho_record.get("LastName", zoho_record.get("Last_Name", ""))
        email = zoho_record.get("EmailID", zoho_record.get("Email_ID", zoho_record.get("Work_Email", "")))
        dept = zoho_record.get("Department", "")
        designation = zoho_record.get("Designation", zoho_record.get("Job_Title", ""))
        reporting_to = zoho_record.get("Reporting_To", zoho_record.get("ReportingTo", ""))
        emp_id = zoho_record.get("EmployeeID", zoho_record.get("Zoho_ID", ""))

        return {
            "email": email.lower().strip() if email else "",
            "full_name": f"{first} {last}".strip() or email.split("@")[0] if email else "",
            "department": dept,
            "designation": designation,
            "reporting_to_name": reporting_to,  # Name of manager (need to resolve to ID)
            "zoho_employee_id": emp_id,
        }

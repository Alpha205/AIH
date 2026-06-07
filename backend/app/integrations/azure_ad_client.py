"""Azure Active Directory integration using Microsoft Graph API."""
import httpx
from typing import Optional


class AzureADClient:
    """Client for Microsoft Graph API to sync employee data from Azure AD."""

    GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"
    TOKEN_URL = "https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"

    def __init__(self, tenant_id: str, client_id: str, client_secret: str):
        self.tenant_id = tenant_id
        self.client_id = client_id
        self.client_secret = client_secret
        self._access_token: Optional[str] = None

    async def _get_access_token(self) -> str:
        """Get OAuth2 access token using client credentials flow."""
        if self._access_token:
            return self._access_token

        token_url = self.TOKEN_URL.format(tenant_id=self.tenant_id)
        async with httpx.AsyncClient() as client:
            response = await client.post(
                token_url,
                data={
                    "grant_type": "client_credentials",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "scope": "https://graph.microsoft.com/.default",
                },
            )
            response.raise_for_status()
            data = response.json()
            self._access_token = data["access_token"]
            return self._access_token

    async def _get_headers(self) -> dict:
        token = await self._get_access_token()
        return {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }

    async def get_all_users(self) -> list[dict]:
        """Fetch all users from Azure AD with relevant attributes."""
        headers = await self._get_headers()
        users = []
        # Select fields we need
        select_fields = (
            "id,displayName,mail,userPrincipalName,jobTitle,department,"
            "officeLocation,mobilePhone,employeeId,employeeType,"
            "accountEnabled,manager"
        )
        url = f"{self.GRAPH_BASE_URL}/users?$select={select_fields}&$top=999&$expand=manager($select=id,displayName,mail)"

        async with httpx.AsyncClient(timeout=60.0) as client:
            while url:
                response = await client.get(url, headers=headers)
                response.raise_for_status()
                data = response.json()
                users.extend(data.get("value", []))
                # Handle pagination
                url = data.get("@odata.nextLink")

        return users

    async def get_user(self, user_id: str) -> dict:
        """Fetch a single user by ID."""
        headers = await self._get_headers()
        select_fields = (
            "id,displayName,mail,userPrincipalName,jobTitle,department,"
            "officeLocation,mobilePhone,employeeId,employeeType,accountEnabled"
        )
        url = f"{self.GRAPH_BASE_URL}/users/{user_id}?$select={select_fields}&$expand=manager($select=id,displayName,mail)"

        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            return response.json()

    async def get_user_photo(self, user_id: str) -> Optional[bytes]:
        """Fetch user profile photo."""
        headers = await self._get_headers()
        url = f"{self.GRAPH_BASE_URL}/users/{user_id}/photo/$value"

        async with httpx.AsyncClient(timeout=30.0) as client:
            try:
                response = await client.get(url, headers=headers)
                if response.status_code == 200:
                    return response.content
            except Exception:
                pass
        return None

    async def test_connection(self) -> dict:
        """Test the connection by fetching org info."""
        headers = await self._get_headers()
        url = f"{self.GRAPH_BASE_URL}/organization"

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=headers)
            response.raise_for_status()
            data = response.json()
            orgs = data.get("value", [])
            if orgs:
                return {
                    "status": "connected",
                    "organization": orgs[0].get("displayName", "Unknown"),
                    "tenant_id": self.tenant_id,
                }
            return {"status": "connected", "organization": "Unknown"}

    @staticmethod
    def map_user_to_employee(ad_user: dict) -> dict:
        """Map Azure AD user fields to our Employee model fields."""
        manager_email = None
        if ad_user.get("manager"):
            manager_email = ad_user["manager"].get("mail") or ad_user["manager"].get("userPrincipalName")

        email = ad_user.get("mail") or ad_user.get("userPrincipalName", "")

        return {
            "azure_ad_id": ad_user.get("id"),
            "email": email.lower() if email else "",
            "full_name": ad_user.get("displayName", ""),
            "designation": ad_user.get("jobTitle", ""),
            "department": ad_user.get("department", ""),
            "office_location": ad_user.get("officeLocation", ""),
            "mobile_phone": ad_user.get("mobilePhone", ""),
            "employee_id_external": ad_user.get("employeeId", ""),
            "employee_type": ad_user.get("employeeType", ""),
            "is_active": ad_user.get("accountEnabled", True),
            "manager_email": manager_email,
        }

from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime

from app.models.employee import Role


class EmployeeCreate(BaseModel):
    email: str
    full_name: str
    department: Optional[str] = None
    designation: Optional[str] = None
    manager_id: Optional[str] = None
    role: Role = Role.EMPLOYEE
    password: str
    jira_account_id: Optional[str] = None
    zoho_employee_id: Optional[str] = None


class EmployeeResponse(BaseModel):
    id: str
    email: str
    full_name: str
    department: Optional[str] = None
    designation: Optional[str] = None
    manager_id: Optional[str] = None
    role: Role
    jira_account_id: Optional[str] = None
    zoho_employee_id: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    employee: EmployeeResponse

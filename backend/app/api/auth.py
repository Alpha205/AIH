from datetime import timedelta
from email.message import EmailMessage
import smtplib
import ssl

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from pydantic import BaseModel
from typing import Optional
import httpx

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    decode_access_token,
)
from app.models.employee import Employee, Role
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeResponse,
    LoginRequest,
    TokenResponse,
)
from app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])

settings = get_settings()


class SSOCallbackRequest(BaseModel):
    code: str
    redirect_uri: str
    state: Optional[str] = None


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str


def send_password_reset_email(to_email: str, reset_url: str) -> bool:
    import logging
    logger = logging.getLogger("uvicorn.error")
    
    if not settings.smtp_host or not settings.smtp_from_email:
        logger.warning("SMTP not configured. SMTP_HOST or SMTP_FROM_EMAIL is missing.")
        return False

    message = EmailMessage()
    message["Subject"] = "Your password reset link"
    message["From"] = settings.smtp_from_email
    message["To"] = to_email
    message.set_content(
        f"Hello,\n\nTo reset your password, click the link below:\n\n{reset_url}\n\nIf you did not request this, please ignore this email.\n"
    )

    try:
        if settings.smtp_use_ssl:
            context = ssl.create_default_context()
            with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, context=context, timeout=10) as server:
                if settings.smtp_username and settings.smtp_password:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(message)
        else:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
                if settings.smtp_use_tls:
                    server.starttls(context=ssl.create_default_context())
                if settings.smtp_username and settings.smtp_password:
                    server.login(settings.smtp_username, settings.smtp_password)
                server.send_message(message)
        logger.info(f"Password reset email sent successfully to {to_email}")
        return True
    except Exception as e:
        logger.error(f"Failed to send password reset email to {to_email}: {str(e)}")
        return False


def build_password_reset_url(token: str) -> str:
    return f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"


@router.post("/register", response_model=EmployeeResponse, status_code=201)
async def register(data: EmployeeCreate, db: AsyncSession = Depends(get_db)):
    # Normalize email to lowercase
    email = data.email.strip().lower()

    # Check if email already exists (case-insensitive)
    result = await db.execute(
        select(Employee).where(func.lower(Employee.email) == email)
    )
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    employee = Employee(
        email=email,
        full_name=data.full_name,
        department=data.department,
        designation=data.designation,
        manager_id=data.manager_id,
        role=data.role,
        hashed_password=get_password_hash(data.password),
        jira_account_id=data.jira_account_id,
        zoho_employee_id=data.zoho_employee_id,
    )
    db.add(employee)
    await db.commit()
    await db.refresh(employee)
    return employee


@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    # Normalize email to lowercase for case-insensitive lookup
    email = data.email.strip().lower()

    result = await db.execute(
        select(Employee).where(func.lower(Employee.email) == email)
    )
    employee = result.scalar_one_or_none()

    if not employee or not verify_password(data.password, employee.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    access_token = create_access_token(data={"sub": employee.id})
    return TokenResponse(
        access_token=access_token,
        employee=EmployeeResponse.model_validate(employee),
    )


@router.post("/password-reset/request")
async def password_reset_request(
    data: PasswordResetRequest,
    db: AsyncSession = Depends(get_db),
):
    email = data.email.strip().lower()
    result = await db.execute(
        select(Employee).where(func.lower(Employee.email) == email)
    )
    employee = result.scalar_one_or_none()

    if employee:
        token = create_access_token(
            data={"sub": employee.id, "pwd_reset": True, "email": employee.email},
            expires_delta=timedelta(minutes=settings.password_reset_token_exp_minutes),
        )
        reset_url = build_password_reset_url(token)
        sent = send_password_reset_email(employee.email, reset_url)
        if not sent:
            import logging
            logging.getLogger("uvicorn.error").warning(
                "Password reset email could not be sent for %s. Check SMTP settings.", employee.email
            )

    return {
        "message": "If an account with that email exists, password reset instructions have been sent.",
    }


@router.post("/password-reset/confirm")
async def password_reset_confirm(
    data: PasswordResetConfirmRequest,
    db: AsyncSession = Depends(get_db),
):
    payload = decode_access_token(data.token)
    if not payload or not payload.get("pwd_reset"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    employee_id = payload.get("sub")
    if not employee_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid password reset token.",
        )

    result = await db.execute(
        select(Employee).where(Employee.id == employee_id)
    )
    employee = result.scalar_one_or_none()
    if not employee:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Employee not found.",
        )

    if len(data.new_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 6 characters.",
        )

    employee.hashed_password = get_password_hash(data.new_password)
    await db.commit()

    return {"message": "Password has been reset successfully."}


class ChangePasswordRequest(BaseModel):
    current_password: Optional[str] = None
    new_password: str


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: Employee = Depends(get_current_user),
):
    """Change password. SSO users setting a password for the first time can skip current_password."""
    # Check if user is an SSO-only user (has the placeholder password)
    is_sso_only = False
    try:
        is_sso_only = verify_password("SSO_USER_NO_PASSWORD", current_user.hashed_password)
    except Exception:
        is_sso_only = False

    if not is_sso_only:
        # User has a real password — require current_password
        if not data.current_password:
            raise HTTPException(status_code=400, detail="Current password is required")
        if not verify_password(data.current_password, current_user.hashed_password):
            raise HTTPException(status_code=400, detail="Current password is incorrect")

    # Validate new password
    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    current_user.hashed_password = get_password_hash(data.new_password)
    await db.commit()

    return {"message": "Password updated successfully"}


@router.get("/sso/config")
async def get_sso_config(db: AsyncSession = Depends(get_db)):
    """Get SSO configuration (public info only — client_id and tenant_id, no secrets)."""
    from app.models.extension import Extension
    import json

    result = await db.execute(
        select(Extension).where(Extension.extension_id == "azure_ad")
    )
    ext = result.scalar_one_or_none()

    if not ext or not ext.config:
        raise HTTPException(status_code=404, detail="SSO not configured")

    config = json.loads(ext.config)
    client_id = config.get("client_id")
    tenant_id = config.get("tenant_id", "common")

    if not client_id:
        raise HTTPException(status_code=404, detail="SSO not configured")

    return {"client_id": client_id, "tenant_id": tenant_id}


@router.post("/sso/callback", response_model=TokenResponse)
async def sso_callback(data: SSOCallbackRequest, db: AsyncSession = Depends(get_db)):
    """Exchange Microsoft OAuth2 code for access token and log in or register the user."""
    from app.models.extension import Extension
    import json

    # Get Azure AD config from extensions
    result = await db.execute(
        select(Extension).where(Extension.extension_id == "azure_ad")
    )
    ext = result.scalar_one_or_none()

    if not ext or not ext.config:
        raise HTTPException(status_code=400, detail="Azure AD not configured. Ask admin to set up the Azure AD extension.")

    config = json.loads(ext.config)
    tenant_id = config.get("tenant_id", "common")
    client_id = config.get("client_id")
    client_secret = config.get("client_secret")

    if not client_id or not client_secret:
        raise HTTPException(status_code=400, detail="Azure AD configuration incomplete")

    # Exchange code for tokens
    token_url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            token_response = await client.post(
                token_url,
                data={
                    "grant_type": "authorization_code",
                    "client_id": client_id,
                    "client_secret": client_secret,
                    "code": data.code,
                    "redirect_uri": data.redirect_uri,
                    "scope": "openid profile email User.Read",
                },
            )

            if token_response.status_code != 200:
                detail = token_response.json().get("error_description", "Token exchange failed")
                raise HTTPException(status_code=401, detail=detail)

            tokens = token_response.json()
            ms_access_token = tokens.get("access_token")

            # Get user info from Microsoft Graph
            graph_response = await client.get(
                "https://graph.microsoft.com/v1.0/me",
                headers={"Authorization": f"Bearer {ms_access_token}"},
            )

            if graph_response.status_code != 200:
                raise HTTPException(status_code=401, detail="Failed to fetch user profile from Microsoft")

            user_info = graph_response.json()

    except HTTPException:
        raise  # Re-raise our own HTTP exceptions
    except httpx.HTTPError as e:
        raise HTTPException(status_code=502, detail=f"Failed to communicate with Microsoft: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"SSO authentication error: {str(e)}")

    # Extract user details
    email = (user_info.get("mail") or user_info.get("userPrincipalName") or "").strip().lower()
    full_name = user_info.get("displayName") or email.split("@")[0]
    department = user_info.get("department") or ""
    designation = user_info.get("jobTitle") or ""

    if not email:
        raise HTTPException(status_code=400, detail="Could not determine email from Microsoft account")

    # Only allow @pravaltech.com emails to auto-register
    allowed_domain = "pravaltech.com"
    email_domain = email.split("@")[-1] if "@" in email else ""
    if email_domain != allowed_domain:
        raise HTTPException(
            status_code=403,
            detail=f"Access denied. Only @{allowed_domain} accounts are allowed to sign in."
        )

    # Find or create employee
    emp_result = await db.execute(
        select(Employee).where(func.lower(Employee.email) == email)
    )
    employee = emp_result.scalar_one_or_none()

    if not employee:
        # Auto-create user for @pravaltech.com SSO login
        employee = Employee(
            email=email,
            full_name=full_name,
            department=department or "Unassigned",
            designation=designation or "Employee",
            role=Role.EMPLOYEE,
            hashed_password=get_password_hash("SSO_USER_NO_PASSWORD"),
            is_active=True,
        )
        db.add(employee)
        await db.commit()
        await db.refresh(employee)
    else:
        # Update name/dept from AD if changed
        if full_name and full_name != employee.full_name:
            employee.full_name = full_name
        if department and department != employee.department:
            employee.department = department
        if designation and designation != employee.designation:
            employee.designation = designation
        await db.commit()
        await db.refresh(employee)

    # Generate our app's JWT
    access_token = create_access_token(data={"sub": employee.id})
    return TokenResponse(
        access_token=access_token,
        employee=EmployeeResponse.model_validate(employee),
    )


class TestEmailRequest(BaseModel):
    to_email: str


@router.post("/test-email")
async def test_email(data: TestEmailRequest):
    """Test SMTP configuration by sending a test email."""
    import logging
    logger = logging.getLogger("uvicorn.error")
    
    test_url = f"{settings.frontend_url.rstrip('/')}/reset-password?token=test-token-12345"
    success = send_password_reset_email(data.to_email, test_url)
    
    if success:
        return {
            "status": "success",
            "message": f"Test email sent to {data.to_email}. Check your inbox/spam.",
            "smtp_host": settings.smtp_host,
            "smtp_port": settings.smtp_port,
            "smtp_from": settings.smtp_from_email,
        }
    else:
        return {
            "status": "failed",
            "message": "Failed to send test email. Check backend logs for error details.",
            "smtp_host": settings.smtp_host,
            "smtp_port": settings.smtp_port,
            "smtp_from": settings.smtp_from_email,
            "note": "Check the backend console/logs for detailed error information.",
        }

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import engine, Base
from app.api import auth, contributions, approvals, appraisals, sync
from app.api import worklogs
from app.api import extensions
from app.api import employee_view
from app.api import organization
from app.api import scoring
from app.api import export as export_api
from app.api import notifications
from app.api import goals
from app.api import projects

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="AI-powered workforce intelligence system for automated appraisal management",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(contributions.router, prefix="/api/v1")
app.include_router(approvals.router, prefix="/api/v1")
app.include_router(appraisals.router, prefix="/api/v1")
app.include_router(sync.router, prefix="/api/v1")
app.include_router(worklogs.router, prefix="/api/v1")
app.include_router(extensions.router, prefix="/api/v1")
app.include_router(employee_view.router, prefix="/api/v1")
app.include_router(organization.router, prefix="/api/v1")
app.include_router(scoring.router, prefix="/api/v1")
app.include_router(export_api.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(goals.router, prefix="/api/v1")
app.include_router(projects.router, prefix="/api/v1")


@app.on_event("startup")
async def startup():
    # Warn about default secret key
    if settings.secret_key == "change-me-in-production":
        import logging
        logging.getLogger("uvicorn").warning(
            "⚠️  Using default secret key! Set SECRET_KEY in .env for production."
        )
    # Create tables (in production, use Alembic migrations)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": settings.app_name}

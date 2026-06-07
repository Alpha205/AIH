# Praval — Appraisal Intelligence Hub

AI-powered workforce intelligence platform for automated contribution tracking, multi-factor performance scoring, and data-driven appraisals.

## Quick Start

```bash
# Backend
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # Edit with your API keys
python seed_data.py   # Seed demo data
python seed_worklogs.py  # Seed worklog data
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev  # Opens at http://localhost:5173
```

## Default Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@pravaltech.com | admin123 |
| Manager | gaurav.ranjan@pravaltech.com | demo123 |
| HR | priya.s@pravaltech.com | demo123 |
| Employee | hema.k@pravaltech.com | demo123 |

## Key Features

- 🔐 **Microsoft SSO** — Azure AD OAuth2 login with auto-registration
- 📊 **Multi-Factor Scoring** — Configurable KRA-based performance scoring
- 🤖 **AI-Powered** — Natural language worklog parsing, AI summaries
- 📁 **Project Management** — Task logging, updates, PM dashboards
- ✅ **Approval Workflow** — Manager review with feedback
- 🔗 **Integrations** — Azure AD, Zoho People, Jira, ServiceNow
- 📥 **CSV Import/Export** — Bulk data operations
- 👥 **Organization** — Directory, appreciations, role management

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS
- **Backend**: Python FastAPI + SQLAlchemy (async)
- **Database**: SQLite (dev) / PostgreSQL (prod)
- **AI**: Google Gemini / OpenAI / Claude

## Documentation

- [Project Documentation](docs/PROJECT_DOCUMENTATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Setup Guide](docs/SETUP_GUIDE.md)
- [Q&A Document](docs/QA_DOCUMENT.md)
- [Azure Hosting Guide](docs/AZURE_HOSTING_GUIDE.md)

## License

Praval Technologies © 2026 — Center of Excellence

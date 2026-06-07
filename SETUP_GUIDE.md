# Praval – Setup Guide

Complete guide to set up the Praval Appraisal Intelligence Hub on a new system.

---

## Prerequisites

| Software | Version | Purpose |
|----------|---------|---------|
| Python | 3.11+ | Backend runtime |
| Node.js | 18+ | Frontend build |
| npm | 9+ | Package management |
| Git | Any | Version control |

---

## 1. Backend Setup

### 1.1 Clone and Navigate

```bash
git clone <repository-url>
cd Praval/backend
```

### 1.2 Create Virtual Environment

```bash
python3 -m venv venv
source venv/bin/activate    # macOS/Linux
# OR
venv\Scripts\activate       # Windows
```

### 1.3 Install Dependencies

```bash
pip install -r requirements.txt
```

### 1.4 Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
# Required
SECRET_KEY=generate-a-random-string-here
DATABASE_URL=sqlite+aiosqlite:///./appraisal_hub.db

# AI Provider (choose one)
AI_PROVIDER=gemini          # Options: openai, gemini, claude

# If using OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# If using Gemini
GEMINI_API_KEY=your-gemini-key

# If using Claude
CLAUDE_API_KEY=sk-ant-...
CLAUDE_MODEL=claude-sonnet-4-20250514

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:5173
```

### 1.5 Initialize Database and Seed Data

```bash
# Create tables and seed demo data
python seed_data.py

# Seed worklog entries (optional, for demo)
python seed_worklogs.py
```

### 1.6 Start Backend Server

```bash
uvicorn app.main:app --reload --port 8000
```

Backend runs at: http://localhost:8000
API docs at: http://localhost:8000/docs

---

## 2. Frontend Setup

### 2.1 Navigate and Install

```bash
cd Praval/frontend
npm install
```

### 2.2 Start Development Server

```bash
npm run dev
```

Frontend runs at: http://localhost:5173

### 2.3 Build for Production

```bash
npm run build
```

Output in `frontend/dist/` — serve with any static file server.

---

## 3. Post-Setup Configuration

### 3.1 Seed KRA Weightages

Login as admin → Scoring → Designation KRAs tab → Click "Seed Defaults"

Or via API:
```bash
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@pravaltech.com","password":"admin123"}' \
  | python3 -c "import json,sys; print(json.load(sys.stdin)['access_token'])")

curl -X POST http://localhost:8000/api/v1/scoring/kras/seed-defaults \
  -H "Authorization: Bearer $TOKEN"
```

### 3.2 Configure Azure AD (Optional)

1. Go to Extensions page (login as admin)
2. Find "Azure Active Directory" card
3. Enter: Tenant ID, Client ID, Client Secret
4. Click "Save & Connect"
5. Go to Organization tab → Click "Sync Azure AD"

**Azure AD App Registration Requirements:**
- Application (Client) ID
- Directory (Tenant) ID
- Client Secret (Certificates & secrets)
- API Permissions: `User.Read.All` (Application type, admin consent granted)

### 3.3 Configure AI Provider

Either set in `.env` file or via Extensions page:
- Extensions → "OpenAI / Gemini / Claude" card
- Set Provider, API Key, Model

### 3.4 Configure ServiceNow (Optional)

- Extensions → "ServiceNow" card
- Enter: Instance URL, Username, Password
- Click "Save & Connect", then "Sync"

---

## 4. Production Deployment

### 4.1 Database (PostgreSQL recommended)

```env
DATABASE_URL=postgresql+asyncpg://user:password@host:5432/praval_db
```

Install driver: `pip install asyncpg`

### 4.2 Backend (Gunicorn + Uvicorn)

```bash
pip install gunicorn
gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

### 4.3 Frontend (Nginx)

```bash
npm run build
# Serve dist/ folder with nginx
```

Nginx config:
```nginx
server {
    listen 80;
    server_name praval.yourdomain.com;

    location / {
        root /path/to/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### 4.4 Docker (Optional)

```dockerfile
# Backend Dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/ .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 5. Default Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@pravaltech.com | admin123 |
| Manager (Tech Lead) | gaurav.r@pravaltech.com | demo123 |
| Manager (Eng Manager) | abhinay.a@pravaltech.com | demo123 |
| HR | priya.s@pravaltech.com | demo123 |
| Employee | hema.k@pravaltech.com | demo123 |
| Employee | gagarin@pravaltech.com | demo123 |
| Employee | rishabh.g@pravaltech.com | demo123 |

Pattern: `firstname.lastinitial@pravaltech.com` / `demo123`

---

## 6. Troubleshooting

| Issue | Solution |
|-------|----------|
| CORS errors | Ensure `FRONTEND_URL` in `.env` matches your frontend URL |
| DB locked (SQLite) | Restart backend, only one process can write at a time |
| AI features not working | Check `AI_PROVIDER` and corresponding API key in `.env` |
| Azure AD sync fails | Verify App Registration has `User.Read.All` permission with admin consent |
| Skills/Profile fields missing | Run the ALTER TABLE migration (see below) |

### Database Migration (if upgrading from older version)

```bash
cd backend
source venv/bin/activate
python3 -c "
import asyncio
from sqlalchemy import text
from app.core.database import engine

async def migrate():
    columns = [
        'skills TEXT', 'phone VARCHAR(20)', 'birthday VARCHAR(10)',
        'blood_group VARCHAR(5)', 'bio TEXT', 'location VARCHAR(200)',
        'linkedin_url VARCHAR(300)', 'github_url VARCHAR(300)',
        'profile_pic_url VARCHAR(500)', 'emergency_contact VARCHAR(200)',
        'joining_date VARCHAR(10)',
    ]
    async with engine.begin() as conn:
        for col in columns:
            try:
                await conn.execute(text(f'ALTER TABLE employees ADD COLUMN {col}'))
            except: pass
    print('Migration complete')
asyncio.run(migrate())
"
```

---

## 7. API Endpoints Reference

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/v1/auth/login` | POST | Login, get JWT token |
| `/api/v1/auth/register` | POST | Register new employee |
| `/api/v1/contributions/` | GET/POST | List/create contributions |
| `/api/v1/worklogs/` | GET/POST | List/create worklogs |
| `/api/v1/worklogs/ai-assistant` | POST | AI Q&A about worklogs |
| `/api/v1/worklogs/hours/summary` | GET | Hour aggregations |
| `/api/v1/scoring/org` | GET | Org-wide scores (admin) |
| `/api/v1/scoring/kras` | GET/POST | KRA management |
| `/api/v1/scoring/kras/seed-defaults` | POST | Seed KRA weightages |
| `/api/v1/employees/me/profile` | GET/PUT | Own profile |
| `/api/v1/employees/me/skills` | GET/PUT | Own skills |
| `/api/v1/extensions/azure-ad/sync` | POST | Sync employees from AD |
| `/api/v1/extensions/servicenow/sync` | POST | Sync incidents |
| `/api/v1/organization/directory` | GET | Employee directory |
| `/api/v1/organization/hierarchy` | GET | Org tree |

Full API docs: http://localhost:8000/docs

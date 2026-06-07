# Praval — Setup Guide

## Prerequisites

- Python 3.11+
- Node.js 18+
- npm 9+

---

## 1. Backend Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### Configure Environment

Copy the example env file:
```bash
cp .env.example .env
```

Edit `backend/.env` with your values:

```env
# Required
SECRET_KEY=your-random-secret-key-change-this

# AI Provider (choose one)
AI_PROVIDER=gemini                    # Options: gemini, openai, claude
GEMINI_API_KEY=your-gemini-api-key    # Get from https://aistudio.google.com
OPENAI_API_KEY=your-openai-key        # Or use OpenAI
CLAUDE_API_KEY=your-claude-key        # Or use Claude

# Database (default SQLite, change for production)
DATABASE_URL=sqlite+aiosqlite:///./appraisal_hub.db

# CORS (frontend URL)
FRONTEND_URL=http://localhost:5173
```

### Seed Data

```bash
python seed_data.py      # Creates employees, contributions, certifications
python seed_worklogs.py  # Creates worklog entries with project tags
```

### Run Backend

```bash
uvicorn app.main:app --reload --port 8000
```

Backend available at: http://localhost:8000
API docs at: http://localhost:8000/docs

---

## 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend available at: http://localhost:5173

---

## 3. Azure AD SSO Configuration

### Step 1: Create Azure App Registration

1. Go to [Azure Portal](https://portal.azure.com) → Azure Active Directory → App registrations → New registration
2. Name: "Praval Appraisal Hub"
3. Supported account types: "Accounts in this organizational directory only"
4. Redirect URI: `http://localhost:5173/login` (add production URL later)
5. Click Register

### Step 2: Get Credentials

After registration, note:
- **Application (client) ID** — shown on Overview page
- **Directory (tenant) ID** — shown on Overview page

### Step 3: Create Client Secret

1. Go to Certificates & secrets → New client secret
2. Description: "Praval Backend"
3. Expiry: 24 months
4. Copy the **Value** (shown only once!)

### Step 4: Configure API Permissions

1. Go to API permissions → Add a permission
2. Microsoft Graph → Delegated permissions
3. Add: `openid`, `profile`, `email`, `User.Read`
4. Click "Grant admin consent"

### Step 5: Add to Praval

1. Login as admin (admin@pravaltech.com)
2. Go to Extensions page
3. Configure Azure AD:
   - **Tenant ID**: paste your Directory (tenant) ID
   - **Client ID**: paste your Application (client) ID
   - **Client Secret**: paste the secret value
4. Click Save & Test Connection

### Step 6: Add Redirect URIs (for production)

In Azure Portal → App registration → Authentication → Add URI:
- `http://localhost:5173/login` (dev)
- `https://your-domain.com/login` (production)

---

## 4. Where to Edit Code for Configuration

### Azure AD / SSO Settings

**Location**: Configured via Extensions page (UI), stored in DB.

If you need to hardcode (not recommended):
- Backend reads from: `backend/app/api/auth.py` → `sso_callback()` function
- Config fetched from `extensions` table where `extension_id = 'azure_ad'`

### AI Provider Settings

**File**: `backend/.env`
```env
AI_PROVIDER=gemini          # Change to: openai, gemini, or claude
GEMINI_API_KEY=xxx
OPENAI_API_KEY=xxx
CLAUDE_API_KEY=xxx
```

**Code**: `backend/app/ai/ai_client.py` — handles provider selection

### Frontend API URL

**File**: `frontend/.env` (create if not exists)
```env
VITE_API_URL=http://localhost:8000/api/v1
```

For production:
```env
VITE_API_URL=https://your-backend-url.com/api/v1
```

### CORS Configuration

**File**: `backend/.env`
```env
FRONTEND_URL=http://localhost:5173
```

**Code**: `backend/app/main.py` line 30:
```python
allow_origins=[settings.frontend_url],
```

For multiple origins in production, edit `main.py`:
```python
allow_origins=["https://your-frontend.com", "http://localhost:5173"],
```

### Database URL

**File**: `backend/.env`
```env
# SQLite (development)
DATABASE_URL=sqlite+aiosqlite:///./appraisal_hub.db

# PostgreSQL (production)
DATABASE_URL=postgresql+asyncpg://user:password@host:5432/praval_db
```

### Domain Restriction for SSO

**File**: `backend/app/api/auth.py` line ~185
```python
allowed_domain = "pravaltech.com"  # Change to your domain
```

### Super Admin Email

**File**: `frontend/src/components/Layout.tsx` line ~86
```typescript
const isSuperAdmin = isAdmin && user?.email === 'admin@pravaltech.com'
```
Change `admin@pravaltech.com` to your super admin's email.

### JWT Token Expiry

**File**: `backend/app/core/security.py` line 10
```python
ACCESS_TOKEN_EXPIRE_MINUTES = 480  # 8 hours
```

### Scoring Defaults

**File**: `backend/app/api/scoring.py` → `SCORING_CONFIG_DEFAULT` dict
- Performance bands, time decay multipliers, factors

---

## 5. Zoho People Configuration

### Option A: Via .env file

```env
ZOHO_CLIENT_ID=your-zoho-client-id
ZOHO_CLIENT_SECRET=your-zoho-client-secret
ZOHO_REFRESH_TOKEN=your-zoho-refresh-token
ZOHO_BASE_URL=https://people.zoho.com/api
```

### Option B: Via Extensions page (UI)

Configure in the Zoho People extension card on the Extensions page.

### Getting Zoho Credentials

1. Go to [Zoho API Console](https://api-console.zoho.com)
2. Create a Self Client
3. Generate refresh token with scope: `ZOHOPEOPLE.forms.ALL`

---

## 6. Jira Configuration

**File**: `backend/.env`
```env
JIRA_BASE_URL=https://your-org.atlassian.net
JIRA_EMAIL=your-jira-email@company.com
JIRA_API_TOKEN=your-jira-api-token
```

Get API token from: https://id.atlassian.com/manage-profile/security/api-tokens

---

## 7. Production Checklist

- [ ] Change `SECRET_KEY` in `.env` to a random 32+ character string
- [ ] Set `DATABASE_URL` to PostgreSQL
- [ ] Set `FRONTEND_URL` to production domain
- [ ] Add production redirect URI to Azure AD app registration
- [ ] Change `allowed_domain` in auth.py if not pravaltech.com
- [ ] Update super admin email in Layout.tsx
- [ ] Set `DEBUG=false` in .env
- [ ] Configure HTTPS (handled by Azure App Service)

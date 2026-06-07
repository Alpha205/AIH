# Praval – Project Documentation

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Frontend (React + Vite)                │
│  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌───────────┐ │
│  │Dashboard │ │Worklogs  │ │Scoring    │ │Organization│ │
│  │          │ │AI Assist │ │KRA Config │ │Profile     │ │
│  └──────────┘ └──────────┘ └───────────┘ └───────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │ REST API (JWT Auth)
┌────────────────────────┴────────────────────────────────┐
│                 Backend (FastAPI + SQLAlchemy)            │
│  ┌──────────┐ ┌──────────┐ ┌───────────┐ ┌───────────┐ │
│  │Auth/RBAC │ │Scoring   │ │AI Engine  │ │Integrations│ │
│  │JWT+bcrypt│ │Engine    │ │Multi-LLM  │ │Azure/SNOW  │ │
│  └──────────┘ └──────────┘ └───────────┘ └───────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
        ┌────────────────┼────────────────┐
        │                │                │
   ┌────┴────┐    ┌──────┴──────┐   ┌────┴────┐
   │ SQLite  │    │  AI APIs    │   │ External│
   │ / PgSQL │    │ OpenAI/     │   │ Azure AD│
   │         │    │ Gemini/     │   │ ServiceN│
   │         │    │ Claude      │   │ Jira    │
   └─────────┘    └─────────────┘   └─────────┘
```

---

## 2. Data Models

### Employee
| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| email | String | Unique login email |
| full_name | String | Display name |
| department | String | Department |
| designation | String | Job title (maps to KRA) |
| manager_id | UUID FK | Reporting manager |
| role | Enum | admin, hr, manager, employee |
| skills | JSON | Self-declared skills array |
| phone, birthday, blood_group, bio, location | String | Profile fields |
| linkedin_url, github_url, profile_pic_url | String | Social links |
| emergency_contact, joining_date | String | Personal info |

### Contribution
| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| employee_id | UUID FK | Owner |
| title | String | Contribution title |
| category | Enum | 19 categories (project_delivery, bug_fix, etc.) |
| source | Enum | jira, manual, servicenow, email, etc. |
| status | Enum | pending, approved, rejected, needs_review |
| impact_score | Float | 1-10 impact rating |
| contribution_date | DateTime | When the work was done |

### WorklogEntry
| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| employee_id | UUID FK | Owner |
| title | String | Activity description |
| category | Enum | 19 work categories |
| activity_type | Enum | task_completed, meeting, review, etc. |
| hours_spent | Float | Hours logged |
| activity_date | Date | Date of activity |
| start_time, end_time | String | Time range |
| is_auto_generated | Boolean | AI-parsed flag |

### DesignationKRA
| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| designation | String | Job title |
| kra_name | String | KRA label |
| weightage | Float | Percentage (total 100% per designation) |
| category_keys | JSON | Contribution categories mapped to this KRA |

---

## 3. Scoring Methodology

### Multi-Factor Impartial Scoring

The scoring engine uses 5 factors for fair, unbiased evaluation:

#### Factor 1: Impact-Weighted Contributions
Each contribution's `impact_score` (1-10) is used instead of simple count. High-impact work scores more than volume.

#### Factor 2: Time Decay
- Last 3 months: 1.0x weight
- 3-6 months ago: 0.7x weight
- 6-12 months ago: 0.4x weight

Recent contributions matter more for current appraisal.

#### Factor 3: Category Diversity Bonus (+15% max)
Using multiple categories within a KRA earns a bonus. Rewards breadth across different contribution types.

#### Factor 4: Consistency Bonus (+10% max)
Contributing across 6+ distinct months gives a bonus. Steady work scores higher than burst in one month.

#### Factor 5: Sigmoid Normalization
```
score = impact_weighted_sum / (impact_weighted_sum + 25)
```
No hard cap — diminishing returns naturally. No one gets stuck at a ceiling.

### KRA Weightage Table

| Designation | Primary Resp. | Org/COE | Training/Leadership | Behaviour |
|-------------|:---:|:---:|:---:|:---:|
| Associate Software Engineer | 60% | 10% | 20% | 10% |
| Software Engineer | 60% | 20% | 10% | 10% |
| Senior Software Engineer | 55% | 25% | 10% | 10% |
| Lead Software Engineer | 50% | 30% | 10% | 10% |
| Manager/PM/TPM | 50% | 20% | 20% | 10% |
| Architect/Tech Manager | 40% | 30% | 20% | 10% |

---

## 4. Role-Based Access Control

| Feature | Admin | HR | Manager | Employee |
|---------|:-----:|:--:|:-------:|:--------:|
| Dashboard | Org view | All employees | Team view | Self view |
| Contributions | Hidden | View all | View team | Self only |
| Approvals | Hidden | View all | Approve team | Hidden if no reports |
| Scoring | Org + Config | Org view | Team view | Self score |
| Worklogs | — | — | Self + reportees AI | Self |
| Organization | Full + Sync AD | Full | Directory | Directory |
| Extensions | Configure all | View | View | View |
| Goals | Hidden | View | Team | Self |

---

## 5. Integrations

### Azure Active Directory
- **Protocol**: Microsoft Graph API v1.0
- **Auth**: OAuth2 Client Credentials flow
- **Fields synced**: displayName, mail, jobTitle, department, manager, officeLocation, mobilePhone, employeeId
- **Behavior**: Creates new employees, updates existing (by email match), deletes non-AD employees

### ServiceNow
- **Protocol**: REST Table API
- **Auth**: Basic authentication
- **Data**: Incidents assigned to/resolved by employees
- **Mapping**: Incidents → Contribution records (bug_fix/project_delivery category)

### Jira
- **Protocol**: Jira Cloud REST API v3
- **Auth**: Email + API Token
- **Data**: Issues assigned to user with completion status

### AI Providers
| Provider | Endpoint | Model |
|----------|----------|-------|
| OpenAI | api.openai.com | gpt-4o-mini |
| Gemini | generativelanguage.googleapis.com | gemini-2.0-flash |
| Claude | api.anthropic.com | claude-sonnet-4-20250514 |

---

## 6. Frontend Pages

| Page | Route | Description |
|------|-------|-------------|
| Dashboard | `/` | Stats, charts, skills (role-specific view) |
| Worklogs | `/worklogs` | Daily/Weekly/Monthly views, AI assistant, hour tracking |
| Contributions | `/contributions` | List, filter by category/source/status, add manual |
| Approvals | `/approvals` | Manager review workflow |
| Scoring | `/scoring` | Org scores, Designation KRAs config, Generic criteria |
| Goals | `/goals` | OKR tracking |
| AI Summary | `/appraisal` | AI-generated appraisal summaries |
| Organization | `/organization` | Directory, appreciations wall, Azure AD sync |
| Extensions | `/extensions` | Integration configuration |
| Profile | `/employee/:id` | Editable profile, skills, contact info |
| Employee Dashboard | `/employee/:id/dashboard` | Manager view of employee metrics |

---

## 7. API Structure

```
/api/v1/
├── auth/           → login, register
├── contributions/  → CRUD, filters (category, source, status)
├── approvals/      → pending list, approve/reject/return
├── worklogs/       → CRUD, natural language, AI assistant, hours
├── scoring/        → criteria, KRAs, org/team/employee scores
├── employees/      → profile, skills, dashboard views
├── organization/   → directory, hierarchy, appreciations, AD sync
├── extensions/     → configure, connect, sync (Azure AD, ServiceNow)
├── goals/          → CRUD, progress tracking
├── notifications/  → badge counts
├── export/         → CSV/MD downloads
└── sync/           → Jira sync
```

---

## 8. Security

- **Authentication**: JWT tokens (24h expiry)
- **Password Storage**: bcrypt hashing (12 rounds)
- **CORS**: Configured for specific frontend origin
- **Role Enforcement**: Every endpoint checks user role
- **Hierarchy Access**: Manager sees only their reporting chain
- **Sensitive Data**: Emergency contact visible only to self
- **Extension Secrets**: Stored encrypted, only key names returned to frontend

---

## 9. File Structure

```
Praval/
├── README.md
├── SETUP_GUIDE.md
├── PROJECT_DOCUMENTATION.md
├── ENHANCEMENT_REQUIREMENTS.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── seed_data.py              # Demo employee/contribution data
│   ├── seed_worklogs.py          # Demo worklog entries
│   └── app/
│       ├── main.py               # FastAPI app entry
│       ├── core/
│       │   ├── config.py         # Settings (env vars)
│       │   ├── database.py       # Async SQLAlchemy setup
│       │   └── security.py       # JWT + bcrypt
│       ├── models/
│       │   ├── employee.py       # Employee + Role enum
│       │   ├── contribution.py   # Contribution + Category/Source/Status enums
│       │   ├── worklog.py        # WorklogEntry, DailySummary, etc.
│       │   ├── appraisal_criteria.py  # AppraisalCriteria + DesignationKRA
│       │   ├── approval.py
│       │   ├── certification.py
│       │   ├── appreciation.py
│       │   ├── goal.py
│       │   └── extension.py
│       ├── api/
│       │   ├── auth.py
│       │   ├── contributions.py
│       │   ├── worklogs.py       # Includes AI assistant, hours endpoints
│       │   ├── scoring.py        # KRA config + multi-factor scoring engine
│       │   ├── approvals.py
│       │   ├── employee_view.py  # Profile, skills, dashboard
│       │   ├── organization.py   # Directory, hierarchy, appreciations
│       │   ├── extensions.py     # Azure AD sync, ServiceNow sync
│       │   ├── goals.py
│       │   ├── notifications.py
│       │   ├── export.py
│       │   └── sync.py           # Jira sync
│       ├── ai/
│       │   ├── ai_client.py      # Multi-provider (OpenAI/Gemini/Claude)
│       │   ├── summary_generator.py
│       │   └── worklog_intelligence.py
│       ├── integrations/
│       │   ├── azure_ad_client.py    # Microsoft Graph API client
│       │   ├── servicenow_client.py  # ServiceNow REST client
│       │   ├── jira_client.py
│       │   └── zoho_client.py
│       ├── services/
│       │   ├── contribution_service.py
│       │   └── sync_service.py
│       └── schemas/
│           ├── employee.py
│           ├── contribution.py
│           ├── appraisal.py
│           └── approval.py
└── frontend/
    ├── package.json
    ├── index.html
    ├── vite.config.ts (implicit)
    ├── tailwind.config.js (implicit)
    └── src/
        ├── App.tsx               # Router
        ├── main.tsx              # Entry
        ├── index.css             # Tailwind imports
        ├── components/
        │   ├── Layout.tsx        # Sidebar + role-based menu
        │   └── PravalLogo.tsx
        ├── pages/
        │   ├── Dashboard.tsx     # Role-specific dashboards
        │   ├── Worklogs.tsx      # Daily/Weekly/Monthly + AI assistant
        │   ├── Contributions.tsx # Filter by category/source/status
        │   ├── Scoring.tsx       # Org scores + KRA config
        │   ├── Organization.tsx  # Directory + AD sync button
        │   ├── Extensions.tsx    # Azure AD, ServiceNow, AI config
        │   ├── EmployeeProfile.tsx  # Editable profile
        │   ├── EmployeeDashboard.tsx # Manager view with charts
        │   ├── Approvals.tsx
        │   ├── AppraisalSummary.tsx
        │   ├── Goals.tsx
        │   └── Login.tsx
        ├── services/
        │   └── api.ts            # Axios instance with JWT
        ├── store/
        │   └── authStore.ts      # Zustand auth state
        └── types/
            └── index.ts          # TypeScript interfaces
```

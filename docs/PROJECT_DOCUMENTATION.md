# Praval — Appraisal Intelligence Hub
## Complete Project Documentation

---

## Overview

Praval is an AI-powered workforce intelligence platform that automates contribution tracking, generates performance summaries, and enables data-driven appraisals. It integrates with Microsoft Azure AD and Zoho People for employee directory sync, and provides a comprehensive scoring engine for performance evaluation.

**Tech Stack:**
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + Recharts
- **Backend**: Python FastAPI + SQLAlchemy (async) + SQLite (dev) / PostgreSQL (prod)
- **AI**: Google Gemini / OpenAI GPT-4 / Claude (configurable)
- **Auth**: Microsoft SSO (OAuth2) + Email/Password (JWT)

---

## Pages & Functionality

### 1. Login Page (`/login`)

**Purpose**: Authentication entry point.

**Features**:
- **Microsoft SSO (Primary)**: Single-click sign in via Azure AD OAuth2 flow
  - Auto-creates user if email is `@pravaltech.com`
  - Fetches name, department, designation from Microsoft profile
  - Rejects non-pravaltech.com domains
- **Email/Password (Secondary)**: Collapsible form for manual login
  - Case-insensitive email matching
  - Used by admin and pre-created dummy users
- **SSO Callback Handler**: Automatically detects OAuth redirect code and exchanges it

**Backend Endpoints**:
- `POST /auth/login` — email/password authentication
- `GET /auth/sso/config` — returns client_id and tenant_id (no secrets)
- `POST /auth/sso/callback` — exchanges OAuth code for JWT token

---

### 2. Dashboard (`/`)

**Purpose**: Role-specific overview of key metrics.

**Admin View**:
- Organization-wide stats (total employees, contributions, approval rate)
- Employees by Department (horizontal bar chart)
- Top Performers by Approval Rate (bar chart)
- Project Health cards (activity level per project)
- Contribution Status by Employee (stacked bar)
- Employee Performance table with contribution counts

**Manager/HR View**:
- Team contribution stats
- Team members list with their contribution counts
- Personal skills summary

**Employee View**:
- Quick Actions (Log Work, Contributions, Projects, Goals)
- Personal stats (total, approved, pending contributions)
- Category breakdown (pie chart)
- Monthly contribution trend
- Skills list

---

### 3. Worklogs (`/worklogs`)

**Purpose**: AI-powered activity tracking and time management.

**Features**:
- **Dashboard Tab**: Productivity score, hours today, tasks completed, weekly metrics, category breakdown, daily scores
- **Daily/Weekly/Monthly Tabs**: Hours breakdown by period with area charts
- **All Entries Tab**: Full worklog table with edit/delete, project filter
- **Search Tab**: Keyword search across worklogs
- **Natural Language Input**: Type "fixed auth bug, 2 hours" → AI parses into structured entry
- **Manual Form**: Title, description, category, activity type, hours, time range, project name
- **CSV Import/Export**: Download template, upload filled CSV to bulk import
- **Project Filter**: Filter entries by project name
- **Edit/Delete**: Pencil and trash icons on each entry

**Backend Endpoints**:
- `POST /worklogs/` — create manual entry
- `POST /worklogs/natural` — AI natural language parsing
- `GET /worklogs/` — list with filters (date, category, project)
- `PUT /worklogs/{id}` — edit entry
- `DELETE /worklogs/{id}` — delete entry
- `GET /worklogs/timeline/{date}` — chronological day view
- `POST /worklogs/summary/daily` — AI daily summary generation
- `GET /worklogs/dashboard` — productivity metrics
- `POST /worklogs/search` — keyword search
- `GET /worklogs/hours/summary` — period-based hours
- `GET /worklogs/hours/trends` — multi-week trends
- `GET /worklogs/projects` — distinct project names
- `GET /worklogs/csv-template` — download CSV template
- `POST /worklogs/import-csv` — bulk CSV import
- `GET /worklogs/{id}/updates` — task updates
- `POST /worklogs/{id}/updates` — add update to a task

---

### 4. Contributions (`/contributions`)

**Purpose**: Track significant work items for appraisal consideration.

**Features**:
- **Add Manual**: Title, description, category, date, project name
- **Filter by**: Category, source, status
- **Edit/Delete**: Available for pending/needs_revision items
- **View Feedback**: See manager's approval comments
- **CSV Import/Export**: Bulk contribution import
- **Status Tracking**: Pending → Approved/Rejected/Needs Revision

**Categories**: project_delivery, bug_fix, code_review, mentoring, innovation, process_improvement, documentation, leadership, client_engagement, certification, coe, hackathon, training_conducted, volunteer_activity, event, award, client_appreciation, peer_appreciation, other

**Backend Endpoints**:
- `POST /contributions/` — create
- `GET /contributions/` — list with pagination and filters
- `PUT /contributions/{id}` — edit (pending/needs_review only)
- `DELETE /contributions/{id}` — delete (pending/needs_review only)
- `GET /contributions/csv-template` — template download
- `POST /contributions/import-csv` — bulk import

---

### 5. Approvals (`/approvals`)

**Purpose**: Manager workflow for reviewing team contributions.

**Features**:
- **Pending Tab**: Cards with employee info, contribution details, action buttons
- **Past Tab**: History of reviewed items with comments
- **Reportee Filter**: Dropdown to filter by specific team member
- **Actions**: Approve / Return for Revision / Reject (with comments)
- **Comment Dialog**: Modal for adding feedback on any action

**Backend Endpoints**:
- `GET /approvals/pending` — pending items with employee_id filter
- `GET /approvals/past` — reviewed items with status and employee filters
- `POST /approvals/{contribution_id}` — approve/reject/return
- `GET /approvals/history/{contribution_id}` — approval history

---

### 6. Projects (`/projects`)

**Purpose**: Project management with task tracking and team visibility.

**Features**:
- **Project List**: All projects user belongs to (admins see all)
- **Project Stats**: Total tasks, hours, weekly activity, in-progress/blocked counts
- **Members View**: Team list with role badges (PM indicator)
- **Worklogs View**: All project tasks with updates
  - **PM/Admin**: Filter by member name and date range, see all member tasks
  - **Regular Members**: See only own tasks
- **Log Task**: Members can log work directly to a project
- **Task Updates**: Add progress updates (status + text + hours) to any task
- **Add/Remove Members**: PM and admin can manage team
- **Create/Delete Projects**: Admin only

**Backend Endpoints**:
- `GET /projects/` — list projects
- `POST /projects/` — create (admin only)
- `GET /projects/{id}` — detail with members
- `PUT /projects/{id}` — update
- `DELETE /projects/{id}` — delete (admin only)
- `GET /projects/{id}/stats` — project metrics
- `GET /projects/{id}/worklogs` — filtered worklogs with updates
- `POST /projects/{id}/members` — add member
- `DELETE /projects/{id}/members/{emp_id}` — remove member

---

### 7. Scoring (`/scoring`)

**Purpose**: AI-powered performance scoring with configurable criteria.

**Features**:
- **Org Scores Tab** (Admin): All employee scores, performance band distribution, filters by name/department
- **Team Scores** (Manager): Reportees' scores
- **My Score** (Employee): Personal score breakdown
- **Designation KRAs Tab**: Configure Key Result Areas per designation with category mapping and weightages
- **Generic Criteria Tab**: Fallback scoring criteria
- **Scoring Logic Tab**: 
  - View the full algorithm (7-step explanation)
  - Edit performance bands (high/mid thresholds)
  - Edit time decay multipliers
  - Toggle scoring factors (impact weighting, time decay, diversity bonus, consistency)
  - Save configuration

**Scoring Algorithm**:
1. Fetch approved contributions (last 12 months)
2. Apply impact weighting (impact_score × contribution)
3. Time decay (recent 1.0x, mid 0.7x, old 0.4x — configurable)
4. Category diversity bonus (breadth across KRA categories)
5. Consistency factor (steady monthly contributions)
6. Project worklog hours bonus (10h = 1 impact point)
7. Sigmoid normalization → 0-100, weighted by KRA weightage

**Backend Endpoints**:
- `GET /scoring/criteria` — list criteria
- `POST /scoring/criteria` — add criteria
- `DELETE /scoring/criteria/{id}` — remove
- `GET /scoring/kras` — list KRAs (filter by designation)
- `POST /scoring/kras` — add KRA
- `DELETE /scoring/kras/{id}` — remove
- `POST /scoring/kras/seed-defaults` — seed default KRAs
- `GET /scoring/kras/designations` — list configured designations
- `GET /scoring/employee/{id}` — individual score
- `GET /scoring/org` — all scores (optimized batch)
- `GET /scoring/team` — team scores
- `GET /scoring/config` — get scoring parameters
- `PUT /scoring/config` — update scoring parameters

---

### 8. Goals & OKRs (`/goals`)

**Purpose**: Objective tracking with key results.

**Features**:
- **Create Goal**: Title, description, key results, priority, quarter, target date
- **Status Filter**: Not Started / In Progress / Completed / On Hold
- **Progress Tracking**: 0-100% progress bar per goal
- **Update Status/Progress**: Click to update
- **Delete Goal**: Trash icon with confirmation
- **Stats Cards**: Total, In Progress, Completed, Avg Progress
- **Zoho Sync**: Import goals from Zoho People

**Backend Endpoints**:
- `POST /goals/` — create
- `GET /goals/` — list with status filter
- `PUT /goals/{id}` — update status/progress
- `DELETE /goals/{id}` — delete
- `POST /goals/sync/zoho` — sync from Zoho

---

### 9. AI Summary (`/appraisal`)

**Purpose**: AI-generated appraisal narratives.

**Features**:
- Generate AI summary from all approved contributions
- Manager review and comments
- Export as PDF/document
- Historical summaries

---

### 10. Organization (`/organization`)

**Purpose**: People directory, appreciations, and admin controls.

**Features**:
- **Directory Tab**: Search employees by name/email/role, filter by department/manager
- **Appreciations Tab**: Post appreciations for colleagues, react with emojis, tags
- **Manage Roles Tab** (Admin):
  - Change role dropdown (Employee/Manager/PM/HR/Admin)
  - Assign/change manager dropdown
  - Add new employee form
  - Delete employee with data cleanup
  - Search/filter employees
- **Sync Buttons** (Admin): Sync Zoho People (priority) / Sync Azure AD

**Backend Endpoints**:
- `GET /organization/directory` — employee list with filters
- `GET /organization/my-reportees` — direct/indirect reports
- `GET /organization/hierarchy` — org tree
- `POST /organization/appreciations` — create appreciation
- `GET /organization/appreciations` — list
- `POST /organization/appreciations/{id}/react` — add reaction
- `PUT /organization/employees/{id}/role` — change role
- `PUT /organization/employees/{id}/manager` — assign manager
- `POST /organization/employees` — add employee
- `DELETE /organization/employees/{id}` — delete employee

---

### 11. Extensions (`/extensions`) — Super Admin Only

**Purpose**: Configure external integrations.

**Features**:
- Azure AD configuration (tenant_id, client_id, client_secret)
- Zoho People configuration
- ServiceNow integration
- Jira integration settings
- Connection testing
- Sync triggers

---

### 12. Employee Profile (`/employee/:id`)

**Purpose**: View/edit personal profile and appreciations.

**Features**:
- Full profile view (bio, skills, contact, links)
- Edit profile fields
- Skills management (add/remove)
- Appreciations received
- **Change Password** section (supports SSO users setting first password)
- Public profile visible to all authenticated users

---

## Role-Based Access Control

| Feature | Employee | Manager | PM | HR | Admin |
|---------|----------|---------|----|----|-------|
| Own worklogs | ✓ | ✓ | ✓ | ✓ | — |
| Own contributions | ✓ | ✓ | ✓ | ✓ | — |
| Team approvals | — | ✓ | — | ✓ | — |
| Project worklogs (all members) | — | — | ✓ | — | ✓ |
| Project worklogs (own) | ✓ | ✓ | ✓ | ✓ | — |
| Scoring (org) | — | — | — | — | ✓ |
| Scoring (team) | — | ✓ | — | ✓ | — |
| Manage roles | — | — | — | — | ✓ |
| Manage projects | — | — | — | — | ✓ |
| Extensions | — | — | — | — | Super Admin |
| Add/Delete employees | — | — | — | — | ✓ |
| Assign managers | — | — | — | — | ✓ |

---

## Data Flow

```
Employee logs work → Worklog Entry (with project_name)
                   → Contribution (manual or synced)
                   → Goal progress update

Manager reviews → Approve/Reject contributions
              → View team dashboard
              → Generate AI summaries

Scoring Engine ← Approved Contributions (impact-weighted, time-decayed)
              ← Certifications
              ← Appreciations received
              ← Project worklog hours
              → Performance score (0-100)
              → Performance band (High/Mid/Low)
```

# Praval — System Architecture
## High-Level Architecture Document

---

## Slide 1: System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         USERS                                │
│  Employees │ Managers │ HR │ Project Managers │ Admins       │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React SPA)                       │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │
│  │Dashboard │ │Worklogs  │ │Projects  │ │Scoring   │      │
│  │          │ │+ AI Input│ │          │ │          │      │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘      │
│  Vite + React 18 + TypeScript + Tailwind CSS + Recharts     │
└──────────────────────────┬──────────────────────────────────┘
                           │ REST API (JSON)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    BACKEND (FastAPI)                          │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │              API Layer (Routers)                       │   │
│  │  auth │ worklogs │ contributions │ approvals │        │   │
│  │  projects │ scoring │ goals │ organization │          │   │
│  │  extensions │ notifications │ export                   │   │
│  └──────────────────────┬───────────────────────────────┘   │
│                          │                                    │
│  ┌──────────────────────┼───────────────────────────────┐   │
│  │         Business Logic Layer                          │   │
│  │  ┌────────────┐ ┌────────────┐ ┌────────────────┐   │   │
│  │  │ Scoring    │ │ AI Engine  │ │ Sync Service   │   │   │
│  │  │ Engine     │ │ (Gemini/   │ │ (Zoho/AD/Jira) │   │   │
│  │  │ (KRA/      │ │  OpenAI/   │ │                │   │   │
│  │  │  Generic)  │ │  Claude)   │ │                │   │   │
│  │  └────────────┘ └────────────┘ └────────────────┘   │   │
│  └──────────────────────┬───────────────────────────────┘   │
│                          │                                    │
│  ┌──────────────────────┼───────────────────────────────┐   │
│  │            Data Layer (SQLAlchemy Async)               │   │
│  │  Models: Employee, Contribution, WorklogEntry,        │   │
│  │          Project, ProjectMember, Goal, Approval,      │   │
│  │          TaskUpdate, DailySummary, Certification       │   │
│  └──────────────────────┬───────────────────────────────┘   │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                    DATABASE                                   │
│          SQLite (dev) │ PostgreSQL (prod)                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Slide 2: Authentication Flow

```
┌────────┐        ┌──────────┐        ┌───────────────┐        ┌────────────┐
│ Browser│        │ Frontend │        │  Backend      │        │ Microsoft  │
│        │        │ (React)  │        │  (FastAPI)    │        │ Azure AD   │
└───┬────┘        └────┬─────┘        └──────┬────────┘        └─────┬──────┘
    │                   │                      │                       │
    │ Click "Sign in    │                      │                       │
    │ with Microsoft"   │                      │                       │
    │──────────────────>│                      │                       │
    │                   │ GET /auth/sso/config  │                       │
    │                   │─────────────────────>│                       │
    │                   │ {client_id,tenant_id} │                       │
    │                   │<─────────────────────│                       │
    │                   │                      │                       │
    │ Redirect to MS    │                      │                       │
    │<──────────────────│                      │                       │
    │                   │                      │                       │
    │ Login at Microsoft│                      │                       │
    │──────────────────────────────────────────────────────────────────>│
    │                   │                      │                       │
    │ Redirect back with code                  │                       │
    │<─────────────────────────────────────────────────────────────────│
    │                   │                      │                       │
    │ Code in URL params│                      │                       │
    │──────────────────>│                      │                       │
    │                   │ POST /auth/sso/callback                      │
    │                   │ {code, redirect_uri}  │                       │
    │                   │─────────────────────>│                       │
    │                   │                      │ Exchange code for token│
    │                   │                      │──────────────────────>│
    │                   │                      │ {access_token}         │
    │                   │                      │<──────────────────────│
    │                   │                      │ GET /me (Graph API)   │
    │                   │                      │──────────────────────>│
    │                   │                      │ {email,name,dept}     │
    │                   │                      │<──────────────────────│
    │                   │                      │                       │
    │                   │                      │ Create/Update Employee│
    │                   │                      │ Generate JWT          │
    │                   │ {jwt, employee}       │                       │
    │                   │<─────────────────────│                       │
    │                   │                      │                       │
    │ Store JWT +       │                      │                       │
    │ navigate to /     │                      │                       │
    │<──────────────────│                      │                       │
```

---

## Slide 3: Scoring Architecture

```
┌─────────────────────────────────────────────────┐
│              SCORING ENGINE                       │
│                                                  │
│  ┌──────────────────────────────────────────┐   │
│  │         Configuration Layer               │   │
│  │  • Performance Bands (high≥70, mid≥40)   │   │
│  │  • Time Decay (1.0 / 0.7 / 0.4)          │   │
│  │  • Factor Toggles (impact, decay, etc)    │   │
│  └──────────────────────────────────────────┘   │
│                      │                           │
│  ┌──────────────────┼──────────────────────┐   │
│  │      Data Collection (Batch Queries)     │   │
│  │                                          │   │
│  │  1 query: All approved contributions     │   │
│  │  1 query: Certification counts (GROUP BY)│   │
│  │  1 query: Appreciation counts (GROUP BY) │   │
│  │  1 query: Project worklog hours (GROUP BY)│  │
│  │  1 query: All KRAs                       │   │
│  │  1 query: All employees                  │   │
│  │                                          │   │
│  │  Total: 6 queries regardless of size     │   │
│  └──────────────────┬──────────────────────┘   │
│                      │                           │
│  ┌──────────────────┼──────────────────────┐   │
│  │     In-Memory Calculation (per employee)  │   │
│  │                                          │   │
│  │  For each KRA:                           │   │
│  │    → Filter contributions by category    │   │
│  │    → Apply impact × time_decay           │   │
│  │    → Add diversity bonus                 │   │
│  │    → Add consistency bonus               │   │
│  │    → Add project hours bonus             │   │
│  │    → Sigmoid normalize                   │   │
│  │    → Weight by KRA weightage             │   │
│  │                                          │   │
│  │  Sum all KRA scores → 0-100             │   │
│  │  Assign band (high/mid/low)             │   │
│  └──────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

---

## Slide 4: Database Schema (Key Tables)

```
employees ──────┐
  id             │
  email          │
  full_name      │
  role           │     contributions ────────── approvals
  manager_id ────┘       id                       id
  department             employee_id ──┐          contribution_id
  designation            title          │          manager_id
                         category       │          status
                         status         │          comments
                         impact_score   │
                         project_name   │
                                       │
worklog_entries ───────────────────────┘
  id                                    
  employee_id                           
  title                                 projects ──── project_members
  category                                id            id
  hours_spent                             name          project_id
  project_name                            description   employee_id
  activity_date                                         is_project_manager
      │
      └── task_updates
            id
            worklog_id
            update_text
            status
            hours_spent
```

---

## Slide 5: Deployment Architecture (Azure)

```
┌─────────────────────────────────────────────────────────┐
│                    AZURE CLOUD                            │
│                                                          │
│  ┌────────────────────┐    ┌────────────────────────┐   │
│  │ Azure App Service  │    │ Azure App Service      │   │
│  │ (Frontend)         │    │ (Backend)              │   │
│  │                    │    │                        │   │
│  │ praval.azurewebsites│   │ praval-api.azurewebsites│  │
│  │ .net               │    │ .net                   │   │
│  │                    │    │                        │   │
│  │ Static React Build │    │ Python FastAPI         │   │
│  └─────────┬──────────┘    └───────────┬────────────┘   │
│            │                            │                │
│            │    ┌───────────────────┐   │                │
│            └───>│  Azure PostgreSQL │<──┘                │
│                 │  (Flexible Server)│                     │
│                 └───────────────────┘                     │
│                                                          │
│  ┌──────────────────┐     ┌──────────────────────┐      │
│  │ Azure AD         │     │ Azure Key Vault      │      │
│  │ (App Registration│     │ (Secrets: DB pass,   │      │
│  │  for SSO)        │     │  API keys, JWT secret│      │
│  └──────────────────┘     └──────────────────────┘      │
└─────────────────────────────────────────────────────────┘
```

---

## Slide 6: API Structure

```
/api/v1/
├── auth/
│   ├── POST /login
│   ├── POST /register
│   ├── GET  /sso/config
│   ├── POST /sso/callback
│   └── POST /change-password
├── worklogs/
│   ├── CRUD + search + CSV import
│   ├── dashboard + hours + trends
│   └── task updates
├── contributions/
│   ├── CRUD + CSV import
│   └── status management
├── approvals/
│   ├── pending + past (with filters)
│   └── approve/reject/return
├── projects/
│   ├── CRUD + members
│   ├── stats + worklogs
│   └── task updates
├── scoring/
│   ├── org + team + employee scores
│   ├── criteria + KRA management
│   └── config (get/put)
├── goals/
│   ├── CRUD + sync
│   └── status/progress updates
├── organization/
│   ├── directory + hierarchy
│   ├── appreciations
│   ├── role + manager assignment
│   └── employee add/delete
├── extensions/
│   ├── org overview + project health
│   ├── Azure AD sync + test
│   ├── Zoho People sync
│   └── ServiceNow sync
└── notifications/
    └── badge counts
```

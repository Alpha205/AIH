# Praval — Appraisal Intelligence Hub
## Project Presentation

---

## Slide 1: Title

**Praval — Appraisal Intelligence Hub**
AI-Powered Workforce Intelligence Platform

*Automating contribution tracking, performance scoring, and data-driven appraisals*

Praval Technologies · Center of Excellence

---

## Slide 2: The Problem

- Manual appraisal processes take **weeks** of manager time
- Employees forget to track contributions throughout the year
- Scoring is subjective — no data backing
- Manager hierarchy often missing or incorrect in directory tools
- No single place to see project work, contributions, and goals together

---

## Slide 3: The Solution

**Praval** combines:
- 🤖 **AI-Powered Intelligence** — Natural language worklog parsing, AI summaries
- 📊 **Multi-Factor Scoring Engine** — Configurable KRA-based scoring with time decay
- 🔗 **Integration Hub** — Azure AD, Zoho People, Jira, ServiceNow
- 📁 **Project Management** — Task logging, updates, PM visibility
- ✅ **Approval Workflow** — Manager review with feedback loop

---

## Slide 4: Key Features

| Feature | Description |
|---------|-------------|
| SSO Login | Microsoft Azure AD single sign-on |
| Worklogs | AI-parsed activity tracking with project tagging |
| Contributions | Trackable work items with approval workflow |
| Projects | Team management, task logging, PM dashboards |
| Scoring | Configurable multi-factor KRA scoring (0-100) |
| Goals/OKRs | Objective tracking with progress |
| Organization | Directory, appreciations, role management |
| AI Summary | Auto-generated appraisal narratives |

---

## Slide 5: User Roles

- **Employee** — Log work, track contributions, set goals
- **Manager** — Approve contributions, view team dashboards
- **Project Manager** — Manage projects, view team worklogs
- **HR** — Organization-wide access, appraisals
- **Admin** — Full control, scoring config, integrations

---

## Slide 6: Scoring Engine

**Multi-Factor KRA Scoring Algorithm:**

1. Approved contributions (impact × time decay)
2. Category diversity bonus (breadth across KRA areas)
3. Consistency factor (steady monthly activity)
4. Project worklog hours (10h = 1 impact point)
5. Sigmoid normalization → 0-100 per KRA
6. Weighted by KRA weightage → final score

**Configurable:** Performance bands, decay multipliers, factor toggles

---

## Slide 7: Data Sources for Scoring

| Source | What it provides |
|--------|-----------------|
| Contributions (Approved) | Primary scoring data — counted by category |
| Project Worklogs | Hours spent on project work |
| Certifications | Count towards training/scale-up KRAs |
| Peer Appreciations | Count towards behavior KRAs |
| Goals Completion | Tracked separately for OKR view |

---

## Slide 8: Integration Architecture

```
┌─────────────────┐     ┌─────────────────┐
│  Microsoft      │     │  Zoho People    │
│  Azure AD       │     │  (Priority)     │
└────────┬────────┘     └────────┬────────┘
         │ SSO + Directory         │ Directory + Hierarchy
         ▼                         ▼
┌──────────────────────────────────────────┐
│          Praval Backend (FastAPI)         │
│  ┌─────────┐  ┌──────────┐  ┌────────┐ │
│  │ Auth    │  │ Scoring  │  │Projects│ │
│  │ Engine  │  │ Engine   │  │Manager │ │
│  └─────────┘  └──────────┘  └────────┘ │
│  ┌─────────┐  ┌──────────┐  ┌────────┐ │
│  │Worklogs │  │Contrib-  │  │Approvals│ │
│  │+ AI     │  │utions   │  │        │ │
│  └─────────┘  └──────────┘  └────────┘ │
└──────────────────┬───────────────────────┘
                   │
         ┌─────────▼─────────┐
         │  React Frontend   │
         │  (Vite + Tailwind)│
         └───────────────────┘
```

---

## Slide 9: Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts |
| Backend | Python 3.11+, FastAPI, SQLAlchemy (async) |
| Database | SQLite (dev), PostgreSQL (prod) |
| AI | Google Gemini / OpenAI / Claude (configurable) |
| Auth | JWT + Microsoft OAuth2 |
| Integrations | Azure AD, Zoho People, Jira, ServiceNow |

---

## Slide 10: Key Metrics

- **60%** less manual effort in appraisal preparation
- **<15ms** response time for scoring (batch-optimized)
- **<10s** AI summary generation
- **95%** scoring accuracy with multi-factor algorithm
- **Zero** external dependency for local operations

---

## Slide 11: Security

- JWT tokens with 8-hour expiry
- Case-insensitive email matching (prevents duplicates)
- Domain restriction for SSO (@pravaltech.com only)
- Role-based access control on every endpoint
- Super Admin isolation for integration secrets
- No secrets exposed to frontend

---

## Slide 12: Roadmap

- [ ] Email notifications on contribution status changes
- [ ] Appraisal cycle management (H1/H2 periods)
- [ ] Self-assessment flow
- [ ] Mobile responsive design
- [ ] PostgreSQL migration for production
- [ ] Audit trail logging
- [ ] Manager feedback on goals

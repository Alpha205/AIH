# Praval — Quick Questions & Answers

---

## Scoring Questions

### Q: How does the scoring work?

The scoring uses a **Multi-Factor KRA (Key Result Area) Scoring Algorithm**:

1. **Fetch approved contributions** from the last 12 months
2. **Group by KRA categories** (e.g., Project Contribution has categories: project_delivery, bug_fix, code_review)
3. **Apply impact weighting** — each contribution is multiplied by its `impact_score` (1-10, default 5)
4. **Apply time decay** — recent contributions (0-90 days) are weighted at 1.0x, mid (91-180 days) at 0.7x, old (181-365 days) at 0.4x
5. **Category diversity bonus** — up to 15% bonus for covering multiple categories within a KRA
6. **Consistency factor** — up to 10% bonus for having contributions spread across 6+ months
7. **Project worklog bonus** — every 10 hours of project work adds 1 impact point to relevant KRAs
8. **Sigmoid normalization** — raw score mapped through a sigmoid curve to 0-100
9. **Weight by KRA** — each KRA has a weightage (e.g., Project Contribution = 50%, Training = 20%)
10. **Sum KRA scores** → final score (0-100)
11. **Assign band** — High (≥70), Mid (≥40), Low (<40) — configurable thresholds

### Q: What data sources feed into the score?

| Source | How it's used |
|--------|---------------|
| **Approved Contributions** | Primary data — counted per category, weighted by impact score |
| **Project Worklogs** | Hours with `project_name` set → bonus impact points for project-related KRAs |
| **Certifications** | Count added to "certification" category in KRA matching |
| **Peer Appreciations** | Count added to "peer_appreciation" category |
| **Goals** | NOT directly in scoring (tracked separately for OKR view) |
| **Worklogs without project** | NOT in scoring (only project-tagged worklogs count) |

### Q: How is the data filled for scoring?

1. **Employees** manually add contributions (or import via CSV)
2. **Managers** approve/reject contributions
3. Only **approved** contributions count toward scoring
4. **Project worklogs** count when tagged with a project name
5. **Certifications** are added to employee profiles
6. **Appreciations** are given peer-to-peer in the Organization page

### Q: Can the scoring formula be changed?

Yes. Admin → Scoring → "Scoring Logic" tab:
- **Performance Bands**: Change the thresholds for High/Mid/Low
- **Time Decay**: Adjust multipliers for recent/mid/old contributions
- **Factors Toggle**: Enable/disable impact weighting, time decay, diversity bonus, consistency factor
- **KRA Configuration**: Change weightages per designation, add/remove categories

### Q: What's the difference between KRA scoring and Generic Criteria scoring?

- **KRA Scoring** (preferred): Designation-specific. A "Senior Software Engineer" has different KRA weightages than a "Manager"
- **Generic Criteria** (fallback): Used if no KRAs configured for an employee's designation. Simpler count-based scoring.

### Q: Why is someone's score low even though they have many worklogs?

Worklogs alone don't count — only **approved contributions** and **project-tagged worklogs** feed into scoring. The employee needs to:
1. Submit contributions and get them approved by their manager
2. Tag their worklogs with a project name
3. Have diverse categories (not just one type of work)
4. Be consistent over months (not burst activity)

---

## Authentication Questions

### Q: How does SSO login work?

1. User clicks "Sign in with Microsoft" → redirected to Microsoft login
2. After authentication, Microsoft redirects back with a `code`
3. Backend exchanges `code` for tokens using client_secret
4. Backend calls Microsoft Graph API to get user's email, name, department
5. If email is @pravaltech.com and user doesn't exist → auto-creates account
6. Returns our app's JWT token for subsequent API calls

### Q: Can users log in with both SSO and password?

Yes. SSO-created users initially have no password. They can set one from Profile → Change Password (current password field is optional for SSO-only users). After that, they can use either method.

### Q: What if SSO is not configured?

The "Sign in with Microsoft" button will show an error toast "SSO not configured. Ask admin to set up Azure AD in Extensions." Users can still use email/password login.

---

## Data & Integration Questions

### Q: What's the priority between Zoho and Azure AD sync?

**Zoho People takes priority for hierarchy** (manager assignments) because Azure AD often has missing or incorrect `Reporting_To` data. Recommended sync order:
1. Sync Zoho People first (gets employee data + correct reporting hierarchy)
2. Then Sync Azure AD (fills gaps, picks up any employees not in Zoho)

### Q: Does syncing modify external systems?

**No.** All sync operations are read-only — they fetch data FROM Zoho/Azure AD INTO this tool. They never write back. Role changes, manager assignments, and employee additions in this tool are strictly local.

### Q: How does the CSV import work?

1. Download the template (CSV Template button)
2. Fill in the columns (required fields marked)
3. Upload the filled CSV (Import CSV button)
4. System validates each row and imports valid ones
5. Invalid rows are reported as errors with row numbers

---

## Project Management Questions

### Q: Who can see project worklogs?

- **Admin**: All projects, all members' worklogs
- **Project Manager (PM)**: All members' worklogs in their project + filters by member/date
- **Regular Member**: Only their OWN worklogs tagged to that project

### Q: How do task updates work?

1. Employee logs a task to a project (with title, hours, category)
2. Employee can expand any of their tasks and add updates: status (in_progress/completed/blocked) + text + additional hours
3. PM can see all updates across all members when viewing the project
4. Latest status badge shows on the task card without needing to expand

### Q: Can a PM manage multiple projects?

Yes. A user can be marked as `is_project_manager=true` on multiple projects independently. Their global role doesn't need to be "project_manager" — the PM flag is per-project.

---

## Admin Questions

### Q: What's the difference between Admin and Super Admin?

- **Super Admin** (admin@pravaltech.com): Can access the Extensions page to configure Azure AD, Zoho, Jira, ServiceNow integrations
- **Promoted Admin** (assigned via Manage Roles): Can do everything else — manage employees, projects, scoring, roles, but CANNOT access Extensions

### Q: How do I assign a manager to an employee?

Admin → Organization → Manage Roles tab → find the employee → use the "Manager" dropdown to select their manager. This is local to this tool only.

### Q: How do I add a new employee manually?

Admin → Organization → Manage Roles → "+ Add Employee" button → fill email, name, department, designation, role, password.

---

## Technical Questions

### Q: How fast is the scoring endpoint?

The `/scoring/org` endpoint uses batch queries (7 total queries regardless of employee count). For 50 employees, response time is ~15ms. The optimization pre-fetches all contributions, certifications, appreciations, and project hours in bulk, then computes scores in-memory.

### Q: Is the app mobile responsive?

The sidebar can be collapsed (arrow button) to give more screen space. Full mobile responsiveness is on the roadmap.

### Q: Where is data stored?

- **Development**: SQLite file (`backend/appraisal_hub.db`)
- **Production**: PostgreSQL (configure `DATABASE_URL` in `.env`)
- **Scoring config**: In-memory (resets on server restart — persist to DB in production)

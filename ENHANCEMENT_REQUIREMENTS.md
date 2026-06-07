# Employee Contribution & Worklog Platform – Enhancement Requirements

## 1. Worklog Enhancements

### 1.1 Hour Logging
* Add an hour logging feature within the Worklog module.
* Employees should be able to record the number of hours spent on each task or activity.
* Display total hours logged per:
  * Day
  * Week
  * Month
* Include hours in analytics, reports, and AI-generated summaries.

### 1.2 Worklog Views
Provide multiple worklog views:
* Daily Worklog View
* Weekly Worklog View
* Monthly Worklog View

Users should be able to:
* Filter worklogs by date range.
* Search within worklogs.
* View aggregated effort and activity summaries.

### 1.3 AI Worklog Assistant
Add an AI-powered assistant within the Worklog module that can answer questions based on historical worklogs.

Example queries:
* What tasks did I work on last week?
* What contributions did I make this month?
* What meetings did I attend during the last sprint?
* What work did I perform related to Oracle integrations?
* Show all production issues I worked on.

The assistant should leverage historical worklogs and contribution records to provide contextual responses.

---

## 2. Scoring Configuration Improvements

### 2.1 Criteria Configuration by Designation
Enhance the Scoring Administration page to support designation-based criteria configuration.

Requirements:
* Criteria should be mapped to employee designations.
* Different designations can have different scoring criteria.
* Example:
  * Software Engineer
  * Senior Software Engineer
  * Technical Lead
  * Architect
  * Manager

The scoring engine should automatically apply the correct criteria based on the employee's designation.

### 2.2 Multiple Categories per Criteria
Allow administrators to associate multiple contribution categories with a single scoring criterion.

Example:
Criteria Name: "Technical Contributions"
Associated Categories:
* Development
* Bug Fixing
* Code Review
* Optimization

This should eliminate the need to create separate criteria for similar contribution types.

---

## 3. Designation-Based Contribution Scoring

### Requirement
Personal scoring should be calculated relative to employees within the same designation.

### Example
Designation: Software Engineer
Employees: Employee A, B, C, D, E
Total Contributions: 100

Contribution Distribution:
* Employee A = 20
* Employee B = 50
* Employee C = 10
* Employee D = 15
* Employee E = 5

Scoring should be calculated based on:
* Employee contribution count
* Percentage contribution within designation group
* Relative ranking among peers
* Weighted contribution score

The system should:
* Compare employees only against others with the same designation.
* Calculate contribution percentage.
* Generate ranking and score automatically.
* Support analytics showing individual performance compared to peers.

---

## 4. Organization Hierarchy-Based Data Visibility

### Manager Access Control
Restrict employee visibility based on organizational hierarchy.
Managers should only be able to view:
* Direct reports
* Indirect reports (manager of manager hierarchy)

Access should automatically follow the reporting structure.

### HR Access
HR users should have visibility across all employees.

### Admin Access
Admins should have organization-wide administrative access where applicable.

### Reporting Hierarchy Update
Update reporting relationships so that:
* Gaurav reports to Abhinay.
* Abhinay becomes Gaurav's manager in the hierarchy.

---

## 5. Azure Active Directory Integration

### Employee Synchronization
Add integration with Microsoft Azure Active Directory using Microsoft Graph API.

Requirements:
* Automatically import employee information.
* Synchronize employee records periodically.
* Support manual sync option.

### Employee Information to Retrieve
* Employee Name
* Employee ID
* Email Address
* Job Title
* Designation
* Department
* Manager
* Office Location
* Mobile Number
* Profile Photo
* Employee Type
* Organization Details
* Reporting Structure

---

## 6. Responsive User Interface Improvements

### Layout Requirements
* Automatically adapt to different screen sizes.
* Support various resolutions and monitor sizes.
* Optimize layouts for: Laptop, Desktop, Large displays, Tablets.
* No horizontal scrolling or layout issues.

---

## 7. Role-Based Menu and Feature Visibility

### Admin Users
Admin users should NOT have access to:
* Contributions
* Goals
* Approvals

### Employees Without Reportees
Employees who do not manage any users should NOT see:
* Approval Page
* Approval Notifications
* Approval Workflows

---

## 8. ServiceNow Integration

### Incident Contribution Tracking
* Connect to ServiceNow APIs.
* Fetch incidents assigned to the employee.
* Retrieve: Incident Number, Short Description, Status, Priority, Assignment Group, Resolution Notes, Work Notes, Time Spent

### Contribution Mapping
Categories: Production Support, Incident Resolution, Problem Management, Service Operations

---

## 9. Reporting and Analytics Enhancements

### Worklog Analytics
* Daily, Weekly, Monthly effort trends

### Contribution Analytics
* Count by category, by designation, top contributors, trends

### Scoring Analytics
* Designation-wise rankings, peer comparison, score distribution

### Management Insights
* Team productivity, activity summaries, workload distribution, contribution effectiveness

---

## KRA Weightage by Job Title

| Job Title | KRA | Weightage (%) |
|-----------|-----|---------------|
| Associate Software Engineer | Project Contribution / Primary Responsibilities | 60 |
| Associate Software Engineer | Organization or COE contribution | 10 |
| Associate Software Engineer | Training / Scale up / Leadership Qualities | 20 |
| Associate Software Engineer | Behaviour and Process Adherence | 10 |
| Software Engineer | Primary Responsibilities | 60 |
| Software Engineer | Organization or COE contribution | 20 |
| Software Engineer | Training / Scale up / Leadership Qualities | 10 |
| Software Engineer | Behaviour and Process Adherence | 10 |
| Senior Software Engineer | Project Contribution / Primary Responsibilities | 55 |
| Senior Software Engineer | Organization or COE contribution | 25 |
| Senior Software Engineer | Training / Scale up / Leadership Qualities | 10 |
| Senior Software Engineer | Behaviour and Process Adherence | 10 |
| Lead Software Engineer | Project Contribution / Primary Responsibilities | 50 |
| Lead Software Engineer | Organization or COE contribution | 30 |
| Lead Software Engineer | Training / Scale up / Leadership Qualities | 10 |
| Lead Software Engineer | Behaviour and Process Adherence | 10 |
| Manager / Project Manager / Associate TPM | Project Contribution / Primary Responsibilities | 50 |
| Manager / Project Manager / Associate TPM | Organization or COE contribution | 20 |
| Manager / Project Manager / Associate TPM | Training / Scale up / Leadership Qualities | 20 |
| Manager / Project Manager / Associate TPM | Behaviour and Process Adherence | 10 |
| Architect / Technical Managers and above | Project Contribution / Primary Responsibilities | 40 |
| Architect / Technical Managers and above | Organization or Practice Contribution | 30 |
| Architect / Technical Managers and above | Training / Scale up / Leadership Qualities | 20 |
| Architect / Technical Managers and above | Behaviour and Process Adherence | 10 |

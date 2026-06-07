export type Role = 'employee' | 'manager' | 'project_manager' | 'hr' | 'admin'

export type ContributionCategory =
  | 'project_delivery'
  | 'bug_fix'
  | 'code_review'
  | 'mentoring'
  | 'innovation'
  | 'process_improvement'
  | 'documentation'
  | 'leadership'
  | 'client_engagement'
  | 'certification'
  | 'coe'
  | 'hackathon'
  | 'training_conducted'
  | 'volunteer_activity'
  | 'event'
  | 'award'
  | 'client_appreciation'
  | 'peer_appreciation'
  | 'other'

export type ContributionSource =
  | 'jira'
  | 'zoho'
  | 'servicenow'
  | 'manual'
  | 'email'
  | 'certification'
  | 'appreciation'

export type ContributionStatus = 'pending' | 'approved' | 'rejected' | 'needs_review'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'returned'

export type SummaryStatus = 'draft' | 'generated' | 'manager_reviewed' | 'finalized'

export interface Employee {
  id: string
  email: string
  full_name: string
  department?: string
  designation?: string
  manager_id?: string
  role: Role
  jira_account_id?: string
  zoho_employee_id?: string
  is_active: boolean
  created_at: string
}

export interface Contribution {
  id: string
  employee_id: string
  title: string
  description?: string
  category: ContributionCategory
  source: ContributionSource
  source_reference?: string
  status: ContributionStatus
  impact_score?: number
  contribution_date: string
  created_at: string
  updated_at: string
}

export interface ContributionListResponse {
  contributions: Contribution[]
  total: number
  page: number
  page_size: number
}

export interface AppraisalSummary {
  id: string
  employee_id: string
  appraisal_period: string
  ai_generated_summary?: string
  manager_comments?: string
  strengths?: string
  areas_of_improvement?: string
  skill_recommendations?: string
  overall_rating?: number
  status: SummaryStatus
  generated_at?: string
  created_at: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  employee: Employee
}

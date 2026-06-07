import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import api from '@/services/api'
import type { ContributionListResponse } from '@/types'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import { FileText, CheckCircle, Clock, TrendingUp, Award, Users, Building2, Sparkles } from 'lucide-react'

const CATEGORY_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316',
  '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6',
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

interface OrgOverview {
  total_employees: number
  total_contributions: number
  approved_contributions: number
  pending_contributions: number
  departments: { name: string; count: number }[]
  employees: {
    id: string
    full_name: string
    email: string
    department?: string
    designation?: string
    role: string
    total_contributions: number
    approved_contributions: number
    pending_contributions: number
  }[]
}

function Dashboard() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const isManager = user?.role === 'manager' || user?.role === 'hr'
  const [loading, setLoading] = useState(true)

  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    pending: 0,
    avgImpact: 0,
    categories: [] as { name: string; value: number }[],
    monthlyTrend: [] as { month: string; contributions: number; approved: number }[],
  })
  const [orgData, setOrgData] = useState<OrgOverview | null>(null)
  const [teamMembers, setTeamMembers] = useState<{ id: string; full_name: string; email: string; designation?: string; total_contributions: number; approved_contributions: number; pending_contributions: number }[]>([])
  const [mySkills, setMySkills] = useState<string[]>([])
  const [projectHealth, setProjectHealth] = useState<{ name: string; members: number; total_tasks: number; total_hours: number; week_tasks: number; activity_level: string }[]>([])
  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        if (isAdmin) {
          await loadOrgData()
        } else if (isManager) {
          await Promise.all([loadStats(), loadTeam(), loadMySkills()])
        } else {
          await Promise.all([loadStats(), loadMySkills()])
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const loadOrgData = async () => {
    try {
      const res = await api.get<OrgOverview>('/extensions/org/overview')
      setOrgData(res.data)

      // Also compute category distribution from all employees
      // Use the org totals for stat cards
      setStats({
        total: res.data.total_contributions,
        approved: res.data.approved_contributions,
        pending: res.data.pending_contributions,
        avgImpact: 0,
        categories: res.data.departments.map((d) => ({ name: d.name, value: d.count })),
        monthlyTrend: [],
      })
    } catch {
      // fallback
    }
    // Load project health
    try {
      const phRes = await api.get<{ projects: { name: string; members: number; total_tasks: number; total_hours: number; week_tasks: number; activity_level: string }[] }>('/extensions/org/project-health')
      setProjectHealth(phRes.data.projects)
    } catch { /* ignore */ }
  }

  const loadTeam = async () => {
    try {
      const res = await api.get('/extensions/team/members')
      setTeamMembers(res.data)
    } catch { /* ignore */ }
  }

  const loadMySkills = async () => {
    try {
      const res = await api.get<{ skills: string[] }>('/employees/me/skills')
      setMySkills(res.data.skills)
    } catch { /* ignore */ }
  }

  const loadStats = async () => {
    try {
      const [allRes, approvedRes, pendingRes] = await Promise.all([
        api.get<ContributionListResponse>('/contributions?page_size=100'),
        api.get<ContributionListResponse>('/contributions?status=approved&page_size=100'),
        api.get<ContributionListResponse>('/contributions?status=pending&page_size=100'),
      ])

      const allContributions = allRes.data.contributions
      const approvedContributions = approvedRes.data.contributions

      const categoryMap: Record<string, number> = {}
      allContributions.forEach((c) => {
        categoryMap[c.category] = (categoryMap[c.category] || 0) + 1
      })
      const categories = Object.entries(categoryMap)
        .map(([name, value]) => ({ name: name.replace(/_/g, ' '), value }))
        .sort((a, b) => b.value - a.value)

      const monthlyMap: Record<string, { contributions: number; approved: number }> = {}
      const now = new Date()
      for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        monthlyMap[key] = { contributions: 0, approved: 0 }
      }
      allContributions.forEach((c) => {
        const date = new Date(c.contribution_date)
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        if (monthlyMap[key]) monthlyMap[key].contributions += 1
      })
      approvedContributions.forEach((c) => {
        const date = new Date(c.contribution_date)
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
        if (monthlyMap[key]) monthlyMap[key].approved += 1
      })
      const monthlyTrend = Object.entries(monthlyMap).map(([key, val]) => {
        const [year, month] = key.split('-')
        return { month: `${MONTHS[parseInt(month) - 1]} ${year.slice(2)}`, contributions: val.contributions, approved: val.approved }
      })

      const scores = allContributions.filter((c) => c.impact_score != null).map((c) => c.impact_score as number)
      const avgImpact = scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0

      setStats({ total: allRes.data.total, approved: approvedRes.data.total, pending: pendingRes.data.total, avgImpact, categories, monthlyTrend })
    } catch { /* remain defaults */ }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  // ─── ADMIN ORG DASHBOARD ───
  if (isAdmin && orgData) {
    return (
      <div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Building2 size={24} className="text-primary-600" />
            Organization Health Dashboard
          </h1>
          <p className="text-gray-600 mt-1">Org-wide view of all contributions, employees, and performance</p>
        </div>

        {/* Org Stat Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center"><Users size={24} className="text-blue-600" /></div>
              <div><p className="text-2xl font-bold text-gray-900">{orgData.total_employees}</p><p className="text-sm text-gray-500">Total Employees</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-indigo-50 flex items-center justify-center"><FileText size={24} className="text-indigo-600" /></div>
              <div><p className="text-2xl font-bold text-gray-900">{orgData.total_contributions}</p><p className="text-sm text-gray-500">Total Contributions</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-green-50 flex items-center justify-center"><CheckCircle size={24} className="text-green-600" /></div>
              <div><p className="text-2xl font-bold text-green-600">{orgData.approved_contributions}</p><p className="text-sm text-gray-500">Approved</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-yellow-50 flex items-center justify-center"><Clock size={24} className="text-yellow-600" /></div>
              <div><p className="text-2xl font-bold text-yellow-600">{orgData.pending_contributions}</p><p className="text-sm text-gray-500">Pending Review</p></div>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Department Distribution */}
          <div className="bg-white rounded-xl p-6 border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Employees by Department</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={orgData.departments.sort((a: any, b: any) => b.count - a.count)} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={75} />
                <Tooltip />
                <Bar dataKey="count" name="Employees" radius={[0, 6, 6, 0]}>
                  {orgData.departments.map((_: any, i: number) => <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top Performers - Horizontal comparison */}
          <div className="bg-white rounded-xl p-6 border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Performers — Approval Rate</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={orgData.employees
                  .filter(e => e.total_contributions > 0)
                  .map(e => ({ ...e, approval_rate: Math.round((e.approved_contributions / e.total_contributions) * 100), name: e.full_name.split(' ')[0] }))
                  .sort((a, b) => b.approval_rate - a.approval_rate)
                  .slice(0, 8)
                }
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                <Tooltip formatter={(value: number, name: string) => [name === 'approval_rate' ? `${value}%` : value, name === 'approval_rate' ? 'Approval Rate' : name]} />
                <Bar dataKey="approval_rate" name="Approval Rate" fill="#6366f1" radius={[6, 6, 0, 0]}>
                  {orgData.employees.filter(e => e.total_contributions > 0).slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={CATEGORY_COLORS[i % CATEGORY_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Project Health */}
        {projectHealth.length > 0 && (
          <div className="bg-white rounded-xl p-6 border border-gray-200 mb-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Project Health</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projectHealth.map((p) => (
                <div key={p.name} className={`rounded-xl p-4 border ${
                  p.activity_level === 'high' ? 'border-green-200 bg-green-50' :
                  p.activity_level === 'mid' ? 'border-yellow-200 bg-yellow-50' :
                  'border-red-200 bg-red-50'
                }`}>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-semibold text-gray-900">{p.name}</h4>
                    <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                      p.activity_level === 'high' ? 'bg-green-200 text-green-800' :
                      p.activity_level === 'mid' ? 'bg-yellow-200 text-yellow-800' :
                      'bg-red-200 text-red-800'
                    }`}>
                      {p.activity_level === 'high' ? 'Active' : p.activity_level === 'mid' ? 'Moderate' : 'Low Activity'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-gray-500">Members</p>
                      <p className="font-bold text-gray-900">{p.members}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">This Week</p>
                      <p className="font-bold text-blue-600">{p.week_tasks} tasks</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Total Tasks</p>
                      <p className="font-bold text-gray-900">{p.total_tasks}</p>
                    </div>
                    <div>
                      <p className="text-gray-500">Total Hours</p>
                      <p className="font-bold text-purple-600">{p.total_hours}h</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Second Row of Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Contribution Volume — Stacked Bar */}
          <div className="bg-white rounded-xl p-6 border border-gray-200 lg:col-span-2">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Contribution Status by Employee</h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={orgData.employees.filter(e => e.total_contributions > 0).sort((a, b) => b.total_contributions - a.total_contributions).slice(0, 10).map(e => ({ ...e, name: e.full_name.split(' ')[0] }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="approved_contributions" name="Approved" fill="#22c55e" stackId="stack" radius={[0, 0, 0, 0]} />
                <Bar dataKey="pending_contributions" name="Pending" fill="#eab308" stackId="stack" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Contribution Health Gauge */}
          <div className="bg-white rounded-xl p-6 border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Organization Health</h3>
            <div className="space-y-5 mt-6">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-600">Approval Rate</span>
                  <span className="text-sm font-bold text-green-600">{orgData.total_contributions > 0 ? Math.round((orgData.approved_contributions / orgData.total_contributions) * 100) : 0}%</span>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-green-500 rounded-full" style={{ width: `${orgData.total_contributions > 0 ? (orgData.approved_contributions / orgData.total_contributions) * 100 : 0}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-600">Pending Backlog</span>
                  <span className="text-sm font-bold text-yellow-600">{orgData.total_contributions > 0 ? Math.round((orgData.pending_contributions / orgData.total_contributions) * 100) : 0}%</span>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-yellow-500 rounded-full" style={{ width: `${orgData.total_contributions > 0 ? (orgData.pending_contributions / orgData.total_contributions) * 100 : 0}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-600">Employee Engagement</span>
                  <span className="text-sm font-bold text-blue-600">{Math.round((orgData.employees.filter(e => e.total_contributions > 0).length / Math.max(orgData.total_employees, 1)) * 100)}%</span>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(orgData.employees.filter(e => e.total_contributions > 0).length / Math.max(orgData.total_employees, 1)) * 100}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-600">Avg per Employee</span>
                  <span className="text-sm font-bold text-purple-600">{orgData.total_employees > 0 ? Math.round(orgData.total_contributions / orgData.total_employees) : 0}</span>
                </div>
                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full" style={{ width: `${Math.min((orgData.total_contributions / Math.max(orgData.total_employees, 1)) * 5, 100)}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Info */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-gradient-to-br from-primary-50 to-indigo-50 rounded-xl p-6 border border-primary-100">
            <div className="flex items-center gap-3 mb-3"><Award size={20} className="text-primary-600" /><h4 className="font-semibold text-gray-900">Approval Rate</h4></div>
            <p className="text-lg font-bold text-primary-700">{orgData.total_contributions > 0 ? Math.round((orgData.approved_contributions / orgData.total_contributions) * 100) : 0}%</p>
            <p className="text-sm text-gray-500 mt-1">{orgData.approved_contributions} of {orgData.total_contributions} approved</p>
          </div>
          <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-6 border border-green-100">
            <div className="flex items-center gap-3 mb-3"><TrendingUp size={20} className="text-green-600" /><h4 className="font-semibold text-gray-900">Avg Contributions</h4></div>
            <p className="text-lg font-bold text-green-700">{orgData.total_employees > 0 ? Math.round(orgData.total_contributions / orgData.total_employees) : 0}</p>
            <p className="text-sm text-gray-500 mt-1">per employee</p>
          </div>
          <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-6 border border-amber-100">
            <div className="flex items-center gap-3 mb-3"><Clock size={20} className="text-amber-600" /><h4 className="font-semibold text-gray-900">Departments</h4></div>
            <p className="text-lg font-bold text-amber-700">{orgData.departments.length}</p>
            <p className="text-sm text-gray-500 mt-1">active departments</p>
          </div>
        </div>

        {/* Top Performers */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b bg-gray-50">
            <h3 className="text-sm font-semibold text-gray-900">Employee Performance Overview</h3>
          </div>
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Total</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Approved</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Pending</th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orgData.employees
                .filter((e) => e.total_contributions > 0)
                .sort((a, b) => b.approved_contributions - a.approved_contributions)
                .slice(0, 10)
                .map((emp) => (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3">
                      <Link to={`/employee/${emp.id}/dashboard`} className="text-sm font-medium text-primary-700 hover:underline">{emp.full_name}</Link>
                      <p className="text-xs text-gray-400">{emp.designation}</p>
                    </td>
                    <td className="px-6 py-3 text-sm text-gray-600">{emp.department}</td>
                    <td className="px-6 py-3 text-center text-sm font-medium">{emp.total_contributions}</td>
                    <td className="px-6 py-3 text-center text-sm text-green-600 font-medium">{emp.approved_contributions}</td>
                    <td className="px-6 py-3 text-center text-sm text-yellow-600 font-medium">{emp.pending_contributions}</td>
                    <td className="px-6 py-3 text-center text-sm font-medium">
                      {emp.total_contributions > 0 ? Math.round((emp.approved_contributions / emp.total_contributions) * 100) : 0}%
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // ─── EMPLOYEE / MANAGER DASHBOARD ───
  const statCards = [
    { label: 'Total Contributions', value: stats.total, icon: FileText, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Approved', value: stats.approved, icon: CheckCircle, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Pending Review', value: stats.pending, icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-50' },
    { label: 'Avg Impact Score', value: stats.avgImpact || '--', icon: TrendingUp, color: 'text-purple-600', bg: 'bg-purple-50' },
  ]

  return (
    <div>
      {/* Greeting */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          {new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening'}, {user?.full_name?.split(' ')[0]} 👋
        </h1>
        <p className="text-gray-600 mt-1">Here's an overview of your appraisal portfolio</p>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <Link to="/worklogs" className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-4 hover:border-primary-300 hover:shadow-sm transition group">
          <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center group-hover:bg-blue-200 transition"><FileText size={16} className="text-blue-600" /></div>
          <div><p className="text-sm font-medium text-gray-900">Log Work</p><p className="text-xs text-gray-400">Add worklog entry</p></div>
        </Link>
        <Link to="/contributions" className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-4 hover:border-primary-300 hover:shadow-sm transition group">
          <div className="w-9 h-9 rounded-lg bg-green-100 flex items-center justify-center group-hover:bg-green-200 transition"><CheckCircle size={16} className="text-green-600" /></div>
          <div><p className="text-sm font-medium text-gray-900">Contributions</p><p className="text-xs text-gray-400">Add or view</p></div>
        </Link>
        <Link to="/projects" className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-4 hover:border-primary-300 hover:shadow-sm transition group">
          <div className="w-9 h-9 rounded-lg bg-purple-100 flex items-center justify-center group-hover:bg-purple-200 transition"><TrendingUp size={16} className="text-purple-600" /></div>
          <div><p className="text-sm font-medium text-gray-900">Projects</p><p className="text-xs text-gray-400">View & update</p></div>
        </Link>
        <Link to="/goals" className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-4 hover:border-primary-300 hover:shadow-sm transition group">
          <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center group-hover:bg-amber-200 transition"><Award size={16} className="text-amber-600" /></div>
          <div><p className="text-sm font-medium text-gray-900">Goals</p><p className="text-xs text-gray-400">Track OKRs</p></div>
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {statCards.map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow">
            <div className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-lg ${stat.bg} flex items-center justify-center`}><stat.icon size={24} className={stat.color} /></div>
              <div><p className="text-2xl font-bold text-gray-900">{stat.value}</p><p className="text-sm text-gray-500">{stat.label}</p></div>
            </div>
          </div>
        ))}
      </div>

      {/* Manager: Team Quick View */}
      {isManager && teamMembers.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2"><Users size={18} className="text-primary-600" /> Your Team</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {teamMembers.map((m) => (
              <Link key={m.id} to={`/employee/${m.id}/dashboard`} className="p-3 rounded-lg border border-gray-100 hover:border-primary-200 hover:bg-primary-50 transition">
                <p className="text-sm font-medium text-gray-900">{m.full_name}</p>
                <p className="text-xs text-gray-500">{m.designation}</p>
                <div className="flex items-center gap-3 mt-2 text-xs">
                  <span className="text-green-600">{m.approved_contributions} approved</span>
                  <span className="text-yellow-600">{m.pending_contributions} pending</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Contributions by Category</h3>
          {stats.categories.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={stats.categories} cx="50%" cy="50%" outerRadius={100} innerRadius={50} dataKey="value" label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`} labelLine>
                  {stats.categories.map((_, index) => <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-gray-400">No contributions yet.</div>
          )}
        </div>

        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Monthly Contribution Trend</h3>
          {stats.monthlyTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={stats.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="contributions" name="Total" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="approved" name="Approved" fill="#22c55e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-gray-400">No data yet.</div>
          )}
        </div>
      </div>

      {/* Quick Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gradient-to-br from-primary-50 to-indigo-50 rounded-xl p-6 border border-primary-100">
          <div className="flex items-center gap-3 mb-3"><Award size={20} className="text-primary-600" /><h4 className="font-semibold text-gray-900">Top Category</h4></div>
          <p className="text-lg font-bold text-primary-700 capitalize">{stats.categories[0]?.name || 'N/A'}</p>
          <p className="text-sm text-gray-500 mt-1">{stats.categories[0]?.value || 0} contributions</p>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-6 border border-green-100">
          <div className="flex items-center gap-3 mb-3"><CheckCircle size={20} className="text-green-600" /><h4 className="font-semibold text-gray-900">Approval Rate</h4></div>
          <p className="text-lg font-bold text-green-700">{stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0}%</p>
          <p className="text-sm text-gray-500 mt-1">{stats.approved} of {stats.total} approved</p>
        </div>
        <div className="bg-gradient-to-br from-amber-50 to-yellow-50 rounded-xl p-6 border border-amber-100">
          <div className="flex items-center gap-3 mb-3"><Clock size={20} className="text-amber-600" /><h4 className="font-semibold text-gray-900">Needs Attention</h4></div>
          <p className="text-lg font-bold text-amber-700">{stats.pending}</p>
          <p className="text-sm text-gray-500 mt-1">contributions awaiting review</p>
        </div>
      </div>

      {/* My Skills Section */}
      {!isAdmin && mySkills.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 mt-8">
          <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
            <Sparkles size={20} className="text-purple-500" />
            My Skills & Technologies
          </h3>
          <div className="flex flex-wrap gap-2 mt-4">
            {mySkills.map((skill) => (
              <span key={skill} className="px-3 py-1.5 bg-purple-50 text-purple-700 rounded-full text-sm font-medium border border-purple-100">
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard

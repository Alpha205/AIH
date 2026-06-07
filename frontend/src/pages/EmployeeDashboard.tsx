import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import api from '@/services/api'
import toast from 'react-hot-toast'
import {
  ArrowLeft, User, FileText, CheckCircle, Clock, XCircle,
  Award, Activity, Briefcase,
} from 'lucide-react'
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts'

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#22c55e', '#06b6d4', '#eab308', '#f43f5e', '#14b8a6', '#3b82f6']

interface EmployeeProfile {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  role: string
  manager_name?: string
  total_contributions: number
  approved_contributions: number
  pending_contributions: number
  rejected_contributions: number
  certifications: { name: string; issuing_organization: string; issue_date: string; is_verified: boolean }[]
  recent_contributions: { id: string; title: string; category: string; status: string; contribution_date: string; impact_score?: number }[]
  worklog_summary: {
    total_hours_30d: number
    tasks_completed_30d: number
    meetings_30d: number
    days_active_30d: number
    total_entries_30d: number
  }
  productivity_score: number
  appreciations_received: { from_name: string; message: string; tags: string[]; created_at: string }[]
  skills: string[]
}

function EmployeeDashboard() {
  const { employeeId } = useParams<{ employeeId: string }>()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<EmployeeProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (employeeId) loadProfile()
  }, [employeeId])

  const loadProfile = async () => {
    setLoading(true)
    try {
      const res = await api.get<EmployeeProfile>(`/employees/${employeeId}/dashboard`)
      setProfile(res.data)
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to load employee dashboard')
      navigate(-1)
    } finally {
      setLoading(false)
    }
  }

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-700',
      approved: 'bg-green-100 text-green-700',
      rejected: 'bg-red-100 text-red-700',
      needs_review: 'bg-orange-100 text-orange-700',
    }
    const labels: Record<string, string> = {
      pending: 'Pending', approved: 'Approved', rejected: 'Rejected', needs_review: 'Returned',
    }
    return <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${styles[status] || 'bg-gray-100'}`}>{labels[status] || status}</span>
  }

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'from-green-500 to-emerald-600'
    if (score >= 60) return 'from-yellow-500 to-amber-600'
    return 'from-gray-400 to-gray-500'
  }

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">Loading...</div>
  if (!profile) return null

  return (
    <div>
      {/* Back button + Header */}
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
      >
        <ArrowLeft size={16} /> Back
      </button>

      {/* Employee Profile Card */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary-100 flex items-center justify-center">
            <User size={28} className="text-primary-600" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-gray-900">{profile.full_name}</h1>
            <p className="text-sm text-gray-500">{profile.designation} · {profile.department}</p>
            <p className="text-xs text-gray-400 mt-0.5">{profile.email}</p>
          </div>
          <div className="text-right">
            <span className={`px-2 py-1 text-xs font-medium rounded-full capitalize ${
              profile.role === 'admin' ? 'bg-purple-100 text-purple-700' :
              profile.role === 'manager' ? 'bg-blue-100 text-blue-700' :
              profile.role === 'hr' ? 'bg-pink-100 text-pink-700' :
              'bg-gray-100 text-gray-700'
            }`}>{profile.role}</span>
            {profile.manager_name && (
              <p className="text-xs text-gray-400 mt-1">Reports to: {profile.manager_name}</p>
            )}
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <div className={`bg-gradient-to-br ${getScoreBg(profile.productivity_score)} rounded-xl p-4 text-white`}>
          <p className="text-white/80 text-xs">Productivity</p>
          <p className="text-2xl font-bold">{profile.productivity_score || '--'}</p>
          <p className="text-white/60 text-xs">/100</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-1 mb-1"><FileText size={14} className="text-blue-500" /><span className="text-xs text-gray-500">Total</span></div>
          <p className="text-xl font-bold">{profile.total_contributions}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-1 mb-1"><CheckCircle size={14} className="text-green-500" /><span className="text-xs text-gray-500">Approved</span></div>
          <p className="text-xl font-bold text-green-600">{profile.approved_contributions}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-1 mb-1"><Clock size={14} className="text-yellow-500" /><span className="text-xs text-gray-500">Pending</span></div>
          <p className="text-xl font-bold text-yellow-600">{profile.pending_contributions}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <div className="flex items-center gap-1 mb-1"><XCircle size={14} className="text-red-500" /><span className="text-xs text-gray-500">Rejected</span></div>
          <p className="text-xl font-bold text-red-600">{profile.rejected_contributions}</p>
        </div>
      </div>

      {/* Worklog Summary */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <Activity size={16} className="text-primary-600" /> Last 30 Days Activity
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div><p className="text-xs text-gray-500">Hours Logged</p><p className="text-lg font-bold">{profile.worklog_summary.total_hours_30d}h</p></div>
          <div><p className="text-xs text-gray-500">Tasks Done</p><p className="text-lg font-bold">{profile.worklog_summary.tasks_completed_30d}</p></div>
          <div><p className="text-xs text-gray-500">Meetings</p><p className="text-lg font-bold">{profile.worklog_summary.meetings_30d}</p></div>
          <div><p className="text-xs text-gray-500">Days Active</p><p className="text-lg font-bold">{profile.worklog_summary.days_active_30d}</p></div>
          <div><p className="text-xs text-gray-500">Total Entries</p><p className="text-lg font-bold">{profile.worklog_summary.total_entries_30d}</p></div>
        </div>
      </div>

      {/* Visual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Contribution Category Breakdown */}
        {profile.recent_contributions.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Contributions by Category</h3>
            {(() => {
              const catMap: Record<string, number> = {}
              profile.recent_contributions.forEach(c => {
                const cat = c.category.replace(/_/g, ' ')
                catMap[cat] = (catMap[cat] || 0) + 1
              })
              const chartData = Object.entries(catMap).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
              return (
                <>
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={chartData} cx="50%" cy="50%" innerRadius={40} outerRadius={75} dataKey="value" labelLine={false}>
                        {chartData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex flex-wrap gap-2 mt-2 justify-center">
                    {chartData.slice(0, 6).map((item, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs text-gray-600">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                        <span className="capitalize">{item.name} ({item.value})</span>
                      </div>
                    ))}
                  </div>
                </>
              )
            })()}
          </div>
        )}

        {/* Contribution Status Overview */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Contribution Status Overview</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={[
              { name: 'Approved', count: profile.approved_contributions, fill: '#22c55e' },
              { name: 'Pending', count: profile.pending_contributions, fill: '#eab308' },
              { name: 'Rejected', count: profile.rejected_contributions, fill: '#ef4444' },
            ]}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" name="Contributions" radius={[6, 6, 0, 0]}>
                <Cell fill="#22c55e" />
                <Cell fill="#eab308" />
                <Cell fill="#ef4444" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-3 gap-2 mt-4 text-center">
            <div className="p-2 bg-green-50 rounded-lg">
              <p className="text-lg font-bold text-green-600">{profile.total_contributions > 0 ? Math.round((profile.approved_contributions / profile.total_contributions) * 100) : 0}%</p>
              <p className="text-xs text-gray-500">Approval Rate</p>
            </div>
            <div className="p-2 bg-yellow-50 rounded-lg">
              <p className="text-lg font-bold text-yellow-600">{profile.pending_contributions}</p>
              <p className="text-xs text-gray-500">Awaiting</p>
            </div>
            <div className="p-2 bg-blue-50 rounded-lg">
              <p className="text-lg font-bold text-blue-600">{profile.total_contributions}</p>
              <p className="text-xs text-gray-500">Total</p>
            </div>
          </div>
        </div>
      </div>

      {/* Activity Heatmap - Worklog metrics */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Productivity Metrics</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-100 text-center">
            <p className="text-2xl font-bold text-blue-700">{profile.worklog_summary.total_hours_30d}h</p>
            <p className="text-xs text-gray-500 mt-1">Total Hours (30d)</p>
            <p className="text-xs text-blue-600 mt-0.5">{profile.worklog_summary.days_active_30d > 0 ? (profile.worklog_summary.total_hours_30d / profile.worklog_summary.days_active_30d).toFixed(1) : 0}h/day avg</p>
          </div>
          <div className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl border border-green-100 text-center">
            <p className="text-2xl font-bold text-green-700">{profile.worklog_summary.tasks_completed_30d}</p>
            <p className="text-xs text-gray-500 mt-1">Tasks Completed</p>
            <p className="text-xs text-green-600 mt-0.5">{profile.worklog_summary.days_active_30d > 0 ? (profile.worklog_summary.tasks_completed_30d / profile.worklog_summary.days_active_30d).toFixed(1) : 0}/day</p>
          </div>
          <div className="p-4 bg-gradient-to-br from-purple-50 to-violet-50 rounded-xl border border-purple-100 text-center">
            <p className="text-2xl font-bold text-purple-700">{profile.worklog_summary.meetings_30d}</p>
            <p className="text-xs text-gray-500 mt-1">Meetings</p>
            <p className="text-xs text-purple-600 mt-0.5">{profile.worklog_summary.days_active_30d > 0 ? (profile.worklog_summary.meetings_30d / profile.worklog_summary.days_active_30d).toFixed(1) : 0}/day</p>
          </div>
          <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl border border-amber-100 text-center">
            <p className="text-2xl font-bold text-amber-700">{profile.worklog_summary.days_active_30d}</p>
            <p className="text-xs text-gray-500 mt-1">Days Active</p>
            <p className="text-xs text-amber-600 mt-0.5">of 22 workdays</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Contributions */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Briefcase size={16} className="text-primary-600" /> Recent Contributions
          </h3>
          {profile.recent_contributions.length === 0 ? (
            <p className="text-sm text-gray-400">No contributions yet</p>
          ) : (
            <div className="space-y-3">
              {profile.recent_contributions.map((c) => (
                <div key={c.id} className="flex items-start justify-between py-2 border-b border-gray-100 last:border-0">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-900 truncate">{c.title}</p>
                    <p className="text-xs text-gray-500 capitalize mt-0.5">{c.category.replace(/_/g, ' ')} · {c.contribution_date}</p>
                  </div>
                  <div className="ml-3 flex items-center gap-2">
                    {c.impact_score && <span className="text-xs text-purple-600">{c.impact_score}/10</span>}
                    {statusBadge(c.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Certifications */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Award size={16} className="text-amber-500" /> Certifications
          </h3>
          {profile.certifications.length === 0 ? (
            <p className="text-sm text-gray-400">No certifications recorded</p>
          ) : (
            <div className="space-y-3">
              {profile.certifications.map((c, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
                  <div>
                    <p className="text-sm text-gray-900">{c.name}</p>
                    <p className="text-xs text-gray-500">{c.issuing_organization} · {c.issue_date}</p>
                  </div>
                  {c.is_verified ? (
                    <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle size={12} /> Verified</span>
                  ) : (
                    <span className="text-xs text-gray-400">Unverified</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Skills */}
      {profile.skills.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mt-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Skills & Technologies</h3>
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill, i) => (
              <span key={i} className="px-3 py-1 text-xs bg-primary-50 text-primary-700 rounded-full font-medium">{skill}</span>
            ))}
          </div>
        </div>
      )}

      {/* Appreciations Received */}
      {profile.appreciations_received.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mt-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            ❤️ Appreciations Received
          </h3>
          <div className="space-y-3">
            {profile.appreciations_received.map((a, i) => (
              <div key={i} className="p-3 bg-pink-50 rounded-lg border border-pink-100">
                <p className="text-sm text-gray-700">"{a.message}"</p>
                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs text-gray-500">— {a.from_name}</p>
                  <div className="flex gap-1">
                    {a.tags.map((t) => (
                      <span key={t} className="px-1.5 py-0.5 text-xs bg-pink-100 text-pink-600 rounded">{t}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default EmployeeDashboard

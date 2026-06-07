import { useEffect, useState } from 'react'
import api from '@/services/api'
import toast from 'react-hot-toast'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts'
import {
  Zap, Clock, Users, CheckSquare,
  Send, Search, Activity, Brain,
  Calendar, TrendingUp, Timer, Pencil, Trash2,
} from 'lucide-react'

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#22c55e', '#06b6d4', '#eab308', '#f43f5e', '#14b8a6', '#3b82f6']

interface DashboardData {
  productivity_score: number
  total_activities: number
  hours_today: number
  meetings_today: number
  tasks_completed_today: number
  reviews_today: number
  weekly_tasks: number
  weekly_meeting_hours: number
  weekly_focus_hours: number
  weekly_delivery_rate: number
  monthly_trend: { date: string; activities: number }[]
  category_breakdown: { category: string; count: number }[]
  daily_scores: { date: string; day: string; score: number; activities: number }[]
  recent_accomplishments: string[]
}

interface WorklogEntry {
  id: string
  title: string
  description?: string
  category: string
  activity_type: string
  source: string
  hours_spent?: number
  activity_date: string
  start_time?: string
  end_time?: string
  tags?: string[]
  is_auto_generated: boolean
}

interface HoursSummary {
  period: string
  total_hours: number
  breakdown: { date: string; hours: number; day_name: string }[]
}

interface HoursTrends {
  weekly_summary: {
    week_start: string
    total_hours: number
    total_entries: number
    avg_hours_per_day: number
    top_categories: [string, number][]
  }[]
  daily_hours: { date: string; hours: number }[]
  total_hours: number
  avg_daily_hours: number
}

function Worklogs() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [entries, setEntries] = useState<WorklogEntry[]>([])
  const [naturalInput, setNaturalInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'daily' | 'weekly' | 'monthly' | 'entries' | 'search'>('dashboard')
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [hoursSummary, setHoursSummary] = useState<HoursSummary | null>(null)
  const [hoursTrends, setHoursTrends] = useState<HoursTrends | null>(null)

  // Manual worklog form
  const [showManualForm, setShowManualForm] = useState(false)
  const [editingWorklogId, setEditingWorklogId] = useState<string | null>(null)
  const [manualForm, setManualForm] = useState({
    title: '',
    description: '',
    category: 'development',
    activity_type: 'task_completed',
    hours_spent: '',
    activity_date: new Date().toISOString().split('T')[0],
    start_time: '',
    end_time: '',
    project_name: '',
  })

  // Project filter
  const [projectFilter, setProjectFilter] = useState('')
  const [projects, setProjects] = useState<string[]>([])

  useEffect(() => {
    loadDashboard()
    loadEntries()
    loadProjects()
  }, [])

  // Reload entries when project filter changes
  useEffect(() => {
    if (activeTab === 'entries') loadEntries()
  }, [projectFilter])

  useEffect(() => {
    if (activeTab === 'daily') {
      loadHoursSummary('daily')
      loadEntries(selectedDate)
    }
    if (activeTab === 'weekly') {
      loadHoursSummary('weekly')
      loadEntriesForPeriod('weekly')
    }
    if (activeTab === 'monthly') {
      loadHoursSummary('monthly')
      loadEntriesForPeriod('monthly')
    }
  }, [activeTab, selectedDate])

  const loadDashboard = async () => {
    try {
      const res = await api.get<DashboardData>('/worklogs/dashboard')
      setDashboard(res.data)
    } catch {
      // Dashboard data not available
    }
  }

  const loadEntries = async (dateStr?: string) => {
    try {
      let params = dateStr ? `?activity_date=${dateStr}` : '?page_size=50'
      if (projectFilter) params += `&project_name=${encodeURIComponent(projectFilter)}`
      const res = await api.get<WorklogEntry[]>(`/worklogs/${params}`)
      setEntries(res.data)
    } catch {
      toast.error('Failed to load worklogs')
    }
  }

  const loadProjects = async () => {
    try {
      const res = await api.get<{ projects: string[] }>('/worklogs/projects')
      setProjects(res.data.projects)
    } catch { /* ignore */ }
  }

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await api.post<{ imported: number; errors: string[] }>('/worklogs/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(`Imported ${res.data.imported} worklogs`)
      if (res.data.errors.length > 0) {
        toast.error(`${res.data.errors.length} rows had errors`)
      }
      loadEntries()
      loadProjects()
    } catch {
      toast.error('CSV import failed')
    }
    e.target.value = ''
  }

  const downloadTemplate = () => {
    window.open('/api/v1/worklogs/csv-template', '_blank')
  }

  const handleEditWorklog = (entry: WorklogEntry) => {
    setManualForm({
      title: entry.title,
      description: entry.description || '',
      category: entry.category,
      activity_type: entry.activity_type,
      hours_spent: entry.hours_spent ? String(entry.hours_spent) : '',
      activity_date: entry.activity_date,
      start_time: entry.start_time || '',
      end_time: entry.end_time || '',
      project_name: (entry as any).project_name || '',
    })
    setEditingWorklogId(entry.id)
    setShowManualForm(true)
  }

  const handleDeleteWorklog = async (id: string) => {
    if (!confirm('Delete this worklog entry?')) return
    try {
      await api.delete(`/worklogs/${id}`)
      toast.success('Entry deleted')
      loadEntries()
      loadDashboard()
    } catch {
      toast.error('Failed to delete entry')
    }
  }

  const loadHoursSummary = async (period: string) => {
    try {
      const res = await api.get<HoursSummary>(`/worklogs/hours/summary?period=${period}&target_date=${selectedDate}`)
      setHoursSummary(res.data)
    } catch {
      // Hours data not available
    }
    if (period === 'weekly' || period === 'monthly') {
      try {
        const weeks = period === 'monthly' ? 8 : 4
        const res = await api.get<HoursTrends>(`/worklogs/hours/trends?weeks=${weeks}`)
        setHoursTrends(res.data)
      } catch {
        // Trends not available
      }
    }
  }

  const loadEntriesForPeriod = async (period: 'weekly' | 'monthly') => {
    try {
      const today = new Date(selectedDate)
      let dateFrom: string
      let dateTo: string

      if (period === 'weekly') {
        const day = today.getDay()
        const monday = new Date(today)
        monday.setDate(today.getDate() - (day === 0 ? 6 : day - 1))
        const sunday = new Date(monday)
        sunday.setDate(monday.getDate() + 6)
        dateFrom = monday.toISOString().split('T')[0]
        dateTo = sunday.toISOString().split('T')[0]
      } else {
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1)
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0)
        dateFrom = firstDay.toISOString().split('T')[0]
        dateTo = lastDay.toISOString().split('T')[0]
      }

      const res = await api.get<WorklogEntry[]>(`/worklogs/?date_from=${dateFrom}&date_to=${dateTo}&page_size=200`)
      setEntries(res.data)
    } catch {
      setEntries([])
    }
  }

  const handleNaturalSubmit = async () => {
    if (!naturalInput.trim()) return
    setIsSubmitting(true)
    try {
      await api.post('/worklogs/natural', {
        text: naturalInput,
        activity_date: selectedDate,
      })
      toast.success('Activities parsed and logged!')
      setNaturalInput('')
      loadDashboard()
      loadEntries(selectedDate)
      if (activeTab === 'daily' || activeTab === 'weekly' || activeTab === 'monthly') {
        loadHoursSummary(activeTab)
      }
    } catch {
      toast.error('Failed to parse activities. Check your OpenAI API key.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleManualSubmit = async () => {
    if (!manualForm.title.trim()) return
    setIsSubmitting(true)
    try {
      const payload = {
        ...manualForm,
        hours_spent: manualForm.hours_spent ? parseFloat(manualForm.hours_spent) : null,
        project_name: manualForm.project_name || null,
      }
      if (editingWorklogId) {
        await api.put(`/worklogs/${editingWorklogId}`, payload)
        toast.success('Entry updated!')
      } else {
        await api.post('/worklogs/', payload)
        toast.success('Worklog entry created!')
      }
      setShowManualForm(false)
      setEditingWorklogId(null)
      setManualForm({
        title: '', description: '', category: 'development',
        activity_type: 'task_completed', hours_spent: '',
        activity_date: new Date().toISOString().split('T')[0],
        start_time: '', end_time: '', project_name: '',
      })
      loadDashboard()
      loadEntries()
      loadProjects()
      if (activeTab === 'daily' || activeTab === 'weekly' || activeTab === 'monthly') {
        loadHoursSummary(activeTab)
      }
    } catch {
      toast.error(editingWorklogId ? 'Failed to update entry' : 'Failed to create worklog entry')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSearch = async () => {
    if (!searchQuery.trim()) return
    try {
      const res = await api.post<WorklogEntry[]>('/worklogs/search', {
        query: searchQuery,
      })
      setEntries(res.data)
      setActiveTab('entries')
    } catch {
      toast.error('Search failed')
    }
  }

  const getScoreBg = (score: number) => {
    if (score >= 80) return 'from-green-500 to-emerald-600'
    if (score >= 60) return 'from-yellow-500 to-amber-600'
    return 'from-red-500 to-rose-600'
  }

  const categoryIcon = (cat: string) => {
    const icons: Record<string, string> = {
      development: '💻', bug_fixing: '🐛', meeting: '👥', code_review: '🔍',
      documentation: '📝', testing: '🧪', deployment: '🚀', research: '🔬',
      integration: '🔗', support: '🛠️', devops: '⚙️', security: '🔒',
      planning: '📋', mentoring: '🎓', other: '📌',
    }
    return icons[cat] || '📌'
  }

  const workCategories = [
    'development', 'bug_fixing', 'support', 'production_issue', 'research',
    'architecture', 'documentation', 'testing', 'deployment', 'devops',
    'database', 'integration', 'security', 'performance_optimization',
    'code_review', 'meeting', 'planning', 'mentoring', 'other',
  ]

  const activityTypes = [
    'task_completed', 'task_in_progress', 'meeting', 'decision', 'risk',
    'blocker', 'action_item', 'follow_up', 'review', 'research',
    'production_support', 'documentation', 'deployment', 'communication',
  ]

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Brain size={24} className="text-primary-600" />
            Worklog Intelligence
          </h1>
          <p className="text-gray-500 mt-1 text-sm">AI-powered activity tracking and productivity insights</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={downloadTemplate}
            className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition text-sm"
          >
            📄 CSV Template
          </button>
          <label className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition text-sm cursor-pointer">
            📥 Import CSV
            <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
          </label>
          <button
            onClick={() => setShowManualForm(!showManualForm)}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition text-sm font-medium"
          >
            + Log Work
          </button>
        </div>
      </div>

      {/* Manual Form */}
      {showManualForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">{editingWorklogId ? 'Edit Entry' : 'Log Work Entry'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Title *</label>
              <input
                type="text"
                value={manualForm.title}
                onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                placeholder="What did you work on?"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Hours Spent</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={manualForm.hours_spent}
                onChange={(e) => setManualForm({ ...manualForm, hours_spent: e.target.value })}
                placeholder="e.g., 2.5"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
              <select
                value={manualForm.category}
                onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              >
                {workCategories.map(c => (
                  <option key={c} value={c}>{c.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Activity Type</label>
              <select
                value={manualForm.activity_type}
                onChange={(e) => setManualForm({ ...manualForm, activity_type: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              >
                {activityTypes.map(t => (
                  <option key={t} value={t}>{t.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
              <input
                type="date"
                value={manualForm.activity_date}
                onChange={(e) => setManualForm({ ...manualForm, activity_date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Start Time</label>
              <input
                type="time"
                value={manualForm.start_time}
                onChange={(e) => setManualForm({ ...manualForm, start_time: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">End Time</label>
              <input
                type="time"
                value={manualForm.end_time}
                onChange={(e) => setManualForm({ ...manualForm, end_time: e.target.value })}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Project Name</label>
              <input
                type="text"
                value={manualForm.project_name}
                onChange={(e) => setManualForm({ ...manualForm, project_name: e.target.value })}
                placeholder="e.g. Project Alpha"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
              <textarea
                value={manualForm.description}
                onChange={(e) => setManualForm({ ...manualForm, description: e.target.value })}
                placeholder="Additional details..."
                rows={2}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <button onClick={() => { setShowManualForm(false); setEditingWorklogId(null) }} className="px-4 py-2 text-gray-600 text-sm">Cancel</button>
            <button
              onClick={handleManualSubmit}
              disabled={isSubmitting || !manualForm.title.trim()}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition text-sm font-medium"
            >
              {isSubmitting ? 'Saving...' : editingWorklogId ? 'Update' : 'Save Entry'}
            </button>
          </div>
        </div>
      )}

      {/* Natural Language Input */}
      <div className="bg-gradient-to-r from-primary-50 to-indigo-50 rounded-xl border border-primary-100 p-5 mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          What did you work on? <span className="text-gray-400 font-normal">(AI will parse and categorize)</span>
        </label>
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <textarea
              value={naturalInput}
              onChange={(e) => setNaturalInput(e.target.value)}
              placeholder="e.g., Fixed production bug in payment service (2h). Attended sprint planning (1h). Reviewed 3 PRs (1.5h). Met with RMCS team about integration (45min)."
              rows={2}
              className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none resize-none text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
            <button
              onClick={handleNaturalSubmit}
              disabled={isSubmitting || !naturalInput.trim()}
              className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition text-sm font-medium"
            >
              <Send size={14} />
              {isSubmitting ? 'Parsing...' : 'Log Work'}
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1 w-fit flex-wrap">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: Activity },
          { id: 'daily', label: 'Daily', icon: Calendar },
          { id: 'weekly', label: 'Weekly', icon: TrendingUp },
          { id: 'monthly', label: 'Monthly', icon: Timer },
          { id: 'entries', label: 'All Entries', icon: CheckSquare },
          { id: 'search', label: 'Search', icon: Search },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as typeof activeTab)
              if (tab.id === 'entries') loadEntries()
            }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${
              activeTab === tab.id
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Dashboard Tab */}
      {activeTab === 'dashboard' && dashboard && (
        <div className="space-y-6">
          {/* Productivity Score + Quick Stats */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className={`col-span-1 bg-gradient-to-br ${getScoreBg(dashboard.productivity_score)} rounded-xl p-6 text-white`}>
              <p className="text-white/80 text-xs font-medium uppercase tracking-wide">Productivity Score</p>
              <p className="text-4xl font-bold mt-2">{dashboard.productivity_score}</p>
              <p className="text-white/70 text-xs mt-1">/100</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Activity size={16} className="text-blue-500" />
                <span className="text-xs text-gray-500">Today</span>
              </div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.total_activities}</p>
              <p className="text-xs text-gray-500">activities</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Clock size={16} className="text-purple-500" />
                <span className="text-xs text-gray-500">Hours</span>
              </div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.hours_today}</p>
              <p className="text-xs text-gray-500">logged today</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Users size={16} className="text-amber-500" />
                <span className="text-xs text-gray-500">Meetings</span>
              </div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.meetings_today}</p>
              <p className="text-xs text-gray-500">attended</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <CheckSquare size={16} className="text-green-500" />
                <span className="text-xs text-gray-500">Tasks</span>
              </div>
              <p className="text-2xl font-bold text-gray-900">{dashboard.tasks_completed_today}</p>
              <p className="text-xs text-gray-500">completed</p>
            </div>
          </div>

          {/* Weekly Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border p-4">
              <p className="text-xs text-gray-500 mb-1">Weekly Tasks</p>
              <p className="text-xl font-bold">{dashboard.weekly_tasks}</p>
            </div>
            <div className="bg-white rounded-xl border p-4">
              <p className="text-xs text-gray-500 mb-1">Meeting Hours</p>
              <p className="text-xl font-bold">{dashboard.weekly_meeting_hours}h</p>
            </div>
            <div className="bg-white rounded-xl border p-4">
              <p className="text-xs text-gray-500 mb-1">Focus Hours</p>
              <p className="text-xl font-bold">{dashboard.weekly_focus_hours}h</p>
            </div>
            <div className="bg-white rounded-xl border p-4">
              <p className="text-xs text-gray-500 mb-1">Delivery Rate</p>
              <p className="text-xl font-bold">{dashboard.weekly_delivery_rate}%</p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">30-Day Activity Trend</h3>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={dashboard.monthly_trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="activities" stroke="#6366f1" fill="#e0e7ff" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">Work Category Distribution</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={dashboard.category_breakdown} cx="50%" cy="50%" innerRadius={35} outerRadius={70} dataKey="count" labelLine={false}>
                    {dashboard.category_breakdown.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 justify-center">
                {dashboard.category_breakdown.slice(0, 8).map((item, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-xs text-gray-600">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                    {item.category} ({item.count})
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Daily Scores */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">This Week's Productivity</h3>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={dashboard.daily_scores}>
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="score" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Recent Accomplishments */}
          {dashboard.recent_accomplishments.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Zap size={16} className="text-amber-500" />
                Recent Accomplishments
              </h3>
              <ul className="space-y-2">
                {dashboard.recent_accomplishments.map((a, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <span className="text-green-500 mt-0.5">✓</span>
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Daily View Tab */}
      {activeTab === 'daily' && (
        <div className="space-y-6">
          <div className="flex items-center gap-3 mb-4">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => { setSelectedDate(e.target.value); loadEntries(e.target.value) }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
            <button
              onClick={() => {
                const d = new Date(selectedDate)
                d.setDate(d.getDate() - 1)
                const newDate = d.toISOString().split('T')[0]
                setSelectedDate(newDate)
                loadEntries(newDate)
              }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
            >
              ← Previous
            </button>
            <button
              onClick={() => {
                const d = new Date(selectedDate)
                d.setDate(d.getDate() + 1)
                const newDate = d.toISOString().split('T')[0]
                setSelectedDate(newDate)
                loadEntries(newDate)
              }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50"
            >
              Next →
            </button>
          </div>

          {/* Hours Summary Card */}
          {hoursSummary && (
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-100 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Total Hours Today</p>
                  <p className="text-3xl font-bold text-gray-900 mt-1">{hoursSummary.total_hours}h</p>
                </div>
                <Clock size={40} className="text-blue-300" />
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Day Timeline</h3>
            {entries.length === 0 ? (
              <p className="text-gray-400 text-center py-8">No activities for this date</p>
            ) : (
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
                <div className="space-y-4">
                  {entries.map((e) => (
                    <div key={e.id} className="flex items-start gap-4 relative">
                      <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-sm z-10 flex-shrink-0">
                        {categoryIcon(e.category)}
                      </div>
                      <div className="flex-1 pb-4">
                        <div className="flex items-center gap-2 mb-0.5">
                          {e.start_time && (
                            <span className="text-xs font-mono text-primary-600 font-medium">{e.start_time}</span>
                          )}
                          <h4 className="text-sm font-medium text-gray-900">{e.title}</h4>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded capitalize">
                            {e.category.replace(/_/g, ' ')}
                          </span>
                          {e.hours_spent && (
                            <span className="text-xs text-blue-600 font-medium">{e.hours_spent}h</span>
                          )}
                          {e.is_auto_generated && (
                            <span className="text-xs text-purple-500">AI</span>
                          )}
                          {e.tags && e.tags.map((t) => (
                            <span key={t} className="text-xs text-blue-600">#{t}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Weekly View Tab */}
      {activeTab === 'weekly' && (
        <div className="space-y-6">
          <div className="flex items-center gap-3 mb-4">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
            <span className="text-sm text-gray-500">Week containing this date</span>
          </div>

          {hoursSummary && (
            <>
              <div className="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-100 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wide">Total Hours This Week</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{hoursSummary.total_hours}h</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Avg {(hoursSummary.total_hours / Math.max(hoursSummary.breakdown.length, 1)).toFixed(1)}h/day
                    </p>
                  </div>
                  <TrendingUp size={40} className="text-purple-300" />
                </div>
              </div>

              {/* Daily breakdown chart */}
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-4">Hours by Day</h3>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={hoursSummary.breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="day_name" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(0, 3)} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value: number) => [`${value}h`, 'Hours']} />
                    <Bar dataKey="hours" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}

          {/* Weekly trend */}
          {hoursTrends && hoursTrends.weekly_summary.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">Weekly Trends (Last 4 Weeks)</h3>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={hoursTrends.weekly_summary}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="week_start" tick={{ fontSize: 10 }} tickFormatter={(v) => v.slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value: number) => [`${value}h`, 'Total Hours']} />
                  <Area type="monotone" dataKey="total_hours" stroke="#8b5cf6" fill="#ede9fe" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Weekly Entries Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">This Week's Entries ({entries.length})</h3>
            </div>
            {entries.length === 0 ? (
              <p className="text-gray-400 text-center py-8 text-sm">No entries this week</p>
            ) : (
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Activity</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {entries.map((e) => (
                    <tr key={e.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-xs text-gray-500">{e.activity_date}</td>
                      <td className="px-4 py-2 text-xs font-mono text-gray-500">{e.start_time || '--'}</td>
                      <td className="px-4 py-2 text-sm text-gray-900">{e.title}</td>
                      <td className="px-4 py-2"><span className="px-2 py-0.5 text-xs bg-gray-100 rounded capitalize">{e.category.replace(/_/g, ' ')}</span></td>
                      <td className="px-4 py-2 text-sm font-medium text-blue-600">{e.hours_spent ? `${e.hours_spent}h` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Monthly View Tab */}
      {activeTab === 'monthly' && (
        <div className="space-y-6">
          <div className="flex items-center gap-3 mb-4">
            <input
              type="month"
              value={selectedDate.slice(0, 7)}
              onChange={(e) => setSelectedDate(e.target.value + '-01')}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>

          {hoursSummary && (
            <>
              <div className="bg-gradient-to-r from-emerald-50 to-green-50 rounded-xl border border-emerald-100 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wide">Total Hours This Month</p>
                    <p className="text-3xl font-bold text-gray-900 mt-1">{hoursSummary.total_hours}h</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Across {hoursSummary.breakdown.length} working days
                    </p>
                  </div>
                  <Timer size={40} className="text-emerald-300" />
                </div>
              </div>

              {/* Monthly daily breakdown */}
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-4">Daily Hours This Month</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={hoursSummary.breakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 9 }} tickFormatter={(v) => v.slice(8)} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value: number) => [`${value}h`, 'Hours']} labelFormatter={(v) => `Date: ${v}`} />
                    <Bar dataKey="hours" fill="#22c55e" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}

          {/* Monthly trends */}
          {hoursTrends && hoursTrends.weekly_summary.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-4">8-Week Hour Trends</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {hoursTrends.weekly_summary.slice(-4).map((w, i) => (
                  <div key={i} className="border border-gray-100 rounded-lg p-4">
                    <p className="text-xs text-gray-500">Week of {w.week_start.slice(5)}</p>
                    <p className="text-lg font-bold text-gray-900">{w.total_hours}h</p>
                    <p className="text-xs text-gray-400">{w.total_entries} entries · {w.avg_hours_per_day}h/day</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Monthly Entries Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-3 border-b bg-gray-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">This Month's Entries ({entries.length})</h3>
            </div>
            {entries.length === 0 ? (
              <p className="text-gray-400 text-center py-8 text-sm">No entries this month</p>
            ) : (
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Activity</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {entries.map((e) => (
                    <tr key={e.id} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-xs text-gray-500">{e.activity_date}</td>
                      <td className="px-4 py-2 text-xs font-mono text-gray-500">{e.start_time || '--'}</td>
                      <td className="px-4 py-2 text-sm text-gray-900">{e.title}</td>
                      <td className="px-4 py-2"><span className="px-2 py-0.5 text-xs bg-gray-100 rounded capitalize">{e.category.replace(/_/g, ' ')}</span></td>
                      <td className="px-4 py-2 text-sm font-medium text-blue-600">{e.hours_spent ? `${e.hours_spent}h` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Entries Tab */}
      {activeTab === 'entries' && (
        <div>
          {/* Project Filter */}
          <div className="flex items-center gap-3 mb-4">
            <select
              value={projectFilter}
              onChange={(e) => { setProjectFilter(e.target.value) }}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            >
              <option value="">All Projects</option>
              {projects.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            {projectFilter && (
              <button
                onClick={() => { setProjectFilter('') }}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Clear
              </button>
            )}
          </div>
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Time</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Activity</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Project</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Hours</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Source</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map((e) => (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-xs text-gray-500">{e.activity_date}</td>
                  <td className="px-4 py-3 text-xs font-mono text-gray-500">{e.start_time || '--'}</td>
                  <td className="px-4 py-3 text-sm text-gray-900">{e.title}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 text-xs bg-gray-100 rounded capitalize">
                      {e.category.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">{(e as any).project_name || '-'}</td>
                  <td className="px-4 py-3 text-sm font-medium text-blue-600">{e.hours_spent ? `${e.hours_spent}h` : '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs capitalize ${e.is_auto_generated ? 'text-purple-600' : 'text-gray-500'}`}>
                      {e.source.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => handleEditWorklog(e)} className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded" title="Edit">
                        <Pencil size={13} />
                      </button>
                      <button onClick={() => handleDeleteWorklog(e.id)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded" title="Delete">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No entries found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        </div>
      )}

      {/* Search Tab */}
      {activeTab === 'search' && (
        <div>
          <div className="flex gap-3 mb-6">
            <div className="flex-1 relative">
              <Search size={16} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search worklogs... (e.g., 'invoice integration', 'production issues')"
                className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
              />
            </div>
            <button
              onClick={handleSearch}
              className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition text-sm"
            >
              Search
            </button>
          </div>
          {entries.length > 0 && (
            <div className="space-y-3">
              {entries.map((e) => (
                <div key={e.id} className="bg-white rounded-lg border border-gray-200 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <span>{categoryIcon(e.category)}</span>
                    <h4 className="text-sm font-medium text-gray-900">{e.title}</h4>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                    <span className="capitalize">{e.category.replace(/_/g, ' ')}</span>
                    <span>{e.activity_date}</span>
                    {e.hours_spent && <span className="text-blue-600 font-medium">{e.hours_spent}h</span>}
                    {e.tags?.map((t) => (
                      <span key={t} className="text-blue-600">#{t}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  )
}

export default Worklogs

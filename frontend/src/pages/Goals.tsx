import { useEffect, useState } from 'react'
import api from '@/services/api'
import toast from 'react-hot-toast'
import { Target, Plus, CheckCircle, Clock, PauseCircle, RefreshCw, Trash2 } from 'lucide-react'

interface GoalItem {
  id: string
  title: string
  description?: string
  key_results?: string[]
  status: string
  priority: string
  progress: number
  target_date?: string
  quarter?: string
  manager_comments?: string
  created_at: string
}

const QUARTERS = (() => {
  const now = new Date()
  const year = now.getFullYear()
  return [`Q1-${year}`, `Q2-${year}`, `Q3-${year}`, `Q4-${year}`, `Q1-${year + 1}`, `Q2-${year + 1}`]
})()

function Goals() {
  const [goals, setGoals] = useState<GoalItem[]>([])
  const [showForm, setShowForm] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const [form, setForm] = useState({
    title: '', description: '', priority: 'medium', quarter: QUARTERS[1],
    target_date: '', key_results: '' // comma-separated
  })

  useEffect(() => { loadGoals() }, [])

  const loadGoals = async () => {
    try {
      let url = '/goals/'
      if (statusFilter) url += `?status=${statusFilter}`
      const res = await api.get<GoalItem[]>(url)
      setGoals(res.data)
    } catch { /* ignore */ }
  }

  useEffect(() => { loadGoals() }, [statusFilter])

  const handleDeleteGoal = async (id: string) => {
    if (!confirm('Delete this goal?')) return
    try {
      await api.delete(`/goals/${id}`)
      toast.success('Goal deleted')
      loadGoals()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete goal')
    }
  }

  const handleSyncZoho = async () => {
    setSyncing(true)
    try {
      const res = await api.post<GoalItem[]>('/goals/sync/zoho')
      if (res.data.length > 0) {
        toast.success(`Synced ${res.data.length} goal${res.data.length > 1 ? 's' : ''} from Zoho`)
        loadGoals()
      } else {
        toast.success('All goals already synced — no new ones found')
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to sync from Zoho')
    } finally {
      setSyncing(false)
    }
  }

  const handleCreate = async () => {
    if (!form.title.trim()) { toast.error('Title required'); return }
    try {
      const kr = form.key_results.trim() ? form.key_results.split(',').map(s => s.trim()) : null
      await api.post('/goals/', {
        title: form.title,
        description: form.description || null,
        priority: form.priority,
        quarter: form.quarter,
        target_date: form.target_date || null,
        key_results: kr,
      })
      toast.success('Goal created')
      setShowForm(false)
      setForm({ title: '', description: '', priority: 'medium', quarter: 'Q2-2026', target_date: '', key_results: '' })
      loadGoals()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed')
    }
  }

  const handleUpdateProgress = async (goalId: string, progress: number) => {
    try {
      const status = progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'not_started'
      await api.put(`/goals/${goalId}`, { progress, status })
      loadGoals()
    } catch { /* ignore */ }
  }

  const handleUpdateStatus = async (goalId: string, status: string) => {
    try {
      await api.put(`/goals/${goalId}`, { status })
      loadGoals()
    } catch { /* ignore */ }
  }

  const statusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle size={16} className="text-green-500" />
      case 'in_progress': return <Clock size={16} className="text-blue-500" />
      case 'on_hold': return <PauseCircle size={16} className="text-yellow-500" />
      default: return <Target size={16} className="text-gray-400" />
    }
  }

  const priorityBadge = (p: string) => {
    const styles: Record<string, string> = {
      high: 'bg-red-100 text-red-700', medium: 'bg-yellow-100 text-yellow-700', low: 'bg-green-100 text-green-700'
    }
    return <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${styles[p] || 'bg-gray-100'}`}>{p}</span>
  }

  const completedCount = goals.filter(g => g.status === 'completed').length
  const inProgressCount = goals.filter(g => g.status === 'in_progress').length
  const overallProgress = goals.length > 0 ? Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length) : 0

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Target size={24} className="text-primary-600" /> Goals & OKRs
          </h1>
          <p className="text-gray-500 mt-1 text-sm">Set objectives and track key results</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={handleSyncZoho} disabled={syncing} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition text-sm">
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync from Zoho'}
          </button>
          <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium">
            <Plus size={14} /> New Goal
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-3 mb-4">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
          <option value="">All Statuses</option>
          <option value="not_started">Not Started</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="on_hold">On Hold</option>
        </select>
        {statusFilter && <button onClick={() => setStatusFilter('')} className="text-xs text-gray-500 hover:text-gray-700">Clear</button>}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500">Total Goals</p>
          <p className="text-2xl font-bold">{goals.length}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500">In Progress</p>
          <p className="text-2xl font-bold text-blue-600">{inProgressCount}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500">Completed</p>
          <p className="text-2xl font-bold text-green-600">{completedCount}</p>
        </div>
        <div className="bg-white rounded-xl border p-4">
          <p className="text-xs text-gray-500">Overall Progress</p>
          <p className="text-2xl font-bold text-primary-600">{overallProgress}%</p>
        </div>
      </div>

      {/* Create Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="font-semibold text-gray-900 mb-4">Create New Goal</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Goal Title</label>
              <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g., Improve test coverage to 80%" className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Quarter</label>
              <select value={form.quarter} onChange={(e) => setForm({ ...form, quarter: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
                {QUARTERS.map(q => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Target Date</label>
              <input type="date" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            </div>
          </div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} placeholder="What does success look like?" className="w-full px-3 py-2 border rounded-lg text-sm resize-none" />
          </div>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">Key Results (comma-separated)</label>
            <input type="text" value={form.key_results} onChange={(e) => setForm({ ...form, key_results: e.target.value })} placeholder="e.g., Deploy by March, 90% uptime, 5 PRs merged" className="w-full px-3 py-2 border rounded-lg text-sm" />
          </div>
          <div className="flex gap-2">
            <button onClick={handleCreate} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Create Goal</button>
            <button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
          </div>
        </div>
      )}

      {/* Goals List */}
      <div className="space-y-4">
        {goals.length === 0 ? (
          <div className="bg-white rounded-xl border p-12 text-center">
            <Target size={40} className="mx-auto text-gray-200 mb-3" />
            <p className="text-gray-500">No goals set yet. Create your first goal above.</p>
          </div>
        ) : (
          goals.map((goal) => (
            <div key={goal.id} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  {statusIcon(goal.status)}
                  <h3 className="text-sm font-semibold text-gray-900">{goal.title}</h3>
                </div>
                <div className="flex items-center gap-2">
                  {priorityBadge(goal.priority)}
                  {goal.quarter && <span className="text-xs text-gray-400">{goal.quarter}</span>}
                  <button onClick={() => handleDeleteGoal(goal.id)} className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition" title="Delete goal">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {goal.description && <p className="text-sm text-gray-600 mb-3">{goal.description}</p>}

              {/* Key Results */}
              {goal.key_results && goal.key_results.length > 0 && (
                <div className="mb-3">
                  <p className="text-xs font-medium text-gray-500 mb-1">Key Results:</p>
                  <ul className="space-y-1">
                    {goal.key_results.map((kr, i) => (
                      <li key={i} className="text-xs text-gray-600 flex items-center gap-1">
                        <span className="text-primary-500">•</span> {kr}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Progress Bar */}
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        goal.progress >= 100 ? 'bg-green-500' :
                        goal.progress >= 50 ? 'bg-blue-500' :
                        goal.progress > 0 ? 'bg-yellow-500' : 'bg-gray-300'
                      }`}
                      style={{ width: `${goal.progress}%` }}
                    />
                  </div>
                </div>
                <span className="text-sm font-medium text-gray-700 w-12 text-right">{goal.progress}%</span>
                {/* Quick progress buttons */}
                <div className="flex gap-1">
                  {[25, 50, 75, 100].map((p) => (
                    <button
                      key={p}
                      onClick={() => handleUpdateProgress(goal.id, p)}
                      className={`px-2 py-0.5 text-xs rounded ${goal.progress >= p ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Manager comments */}
              {goal.manager_comments && (
                <div className="mt-3 p-2 bg-amber-50 rounded text-xs text-amber-800">
                  💬 Manager: {goal.manager_comments}
                </div>
              )}

              {/* Status buttons */}
              {goal.status !== 'completed' && (
                <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                  <button onClick={() => handleUpdateStatus(goal.id, 'in_progress')} className="text-xs px-2 py-1 bg-blue-50 text-blue-600 rounded hover:bg-blue-100">In Progress</button>
                  <button onClick={() => handleUpdateStatus(goal.id, 'on_hold')} className="text-xs px-2 py-1 bg-yellow-50 text-yellow-600 rounded hover:bg-yellow-100">On Hold</button>
                  <button onClick={() => handleUpdateStatus(goal.id, 'completed')} className="text-xs px-2 py-1 bg-green-50 text-green-600 rounded hover:bg-green-100">Mark Complete</button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default Goals

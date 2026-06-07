import { useEffect, useState } from 'react'
import api from '@/services/api'
import type { Contribution, ContributionListResponse } from '@/types'
import toast from 'react-hot-toast'
import { Plus, MessageSquare, X, Pencil, Trash2, Download, Upload } from 'lucide-react'

interface ApprovalHistoryItem {
  id: string
  status: string
  comments?: string
  reviewed_at?: string
  reviewer?: {
    id: string
    full_name: string
    email: string
    department?: string
    designation?: string
  }
}

function Contributions() {
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [feedbackContribId, setFeedbackContribId] = useState<string | null>(null)
  const [feedbackHistory, setFeedbackHistory] = useState<ApprovalHistoryItem[]>([])
  const [loadingFeedback, setLoadingFeedback] = useState(false)
  const [sourceFilter, setSourceFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)

  // Form state
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'project_delivery',
    source: 'manual',
    contribution_date: new Date().toISOString().split('T')[0],
    project_name: '',
  })

  useEffect(() => {
    loadContributions()
  }, [page, sourceFilter, categoryFilter, statusFilter])

  const loadContributions = async () => {
    try {
      let url = `/contributions?page=${page}&page_size=20`
      if (sourceFilter) url += `&source=${sourceFilter}`
      if (categoryFilter) url += `&category=${categoryFilter}`
      if (statusFilter) url += `&status=${statusFilter}`
      const res = await api.get<ContributionListResponse>(url)
      setContributions(res.data.contributions)
      setTotal(res.data.total)
    } catch {
      toast.error('Failed to load contributions')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (editingId) {
        await api.put(`/contributions/${editingId}`, {
          title: form.title,
          description: form.description,
          category: form.category,
          contribution_date: new Date(form.contribution_date).toISOString(),
          project_name: form.project_name || null,
        })
        toast.success('Contribution updated')
      } else {
        await api.post('/contributions/', {
          ...form,
          source: 'manual',
          contribution_date: new Date(form.contribution_date).toISOString(),
          project_name: form.project_name || null,
        })
        toast.success('Contribution added')
      }
      setShowForm(false)
      setEditingId(null)
      setForm({
        title: '',
        description: '',
        category: 'project_delivery',
        source: 'manual',
        contribution_date: new Date().toISOString().split('T')[0],
        project_name: '',
      })
      loadContributions()
    } catch {
      toast.error(editingId ? 'Failed to update contribution' : 'Failed to add contribution')
    }
  }

  const handleEdit = (c: Contribution) => {
    setEditingId(c.id)
    setForm({
      title: c.title,
      description: c.description || '',
      category: c.category,
      source: c.source,
      contribution_date: c.contribution_date ? new Date(c.contribution_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      project_name: (c as any).project_name || '',
    })
    setShowForm(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this contribution?')) return
    try {
      await api.delete(`/contributions/${id}`)
      toast.success('Contribution deleted')
      loadContributions()
    } catch {
      toast.error('Failed to delete contribution')
    }
  }

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await api.post<{ imported: number; errors: string[] }>('/contributions/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(`Imported ${res.data.imported} contributions`)
      if (res.data.errors.length > 0) {
        toast.error(`${res.data.errors.length} rows had errors`)
      }
      loadContributions()
    } catch {
      toast.error('CSV import failed')
    }
    e.target.value = ''
  }

  const downloadTemplate = () => {
    window.open('/api/v1/contributions/csv-template', '_blank')
  }

  const viewFeedback = async (contributionId: string) => {
    setFeedbackContribId(contributionId)
    setLoadingFeedback(true)
    try {
      const res = await api.get<ApprovalHistoryItem[]>(`/approvals/history/${contributionId}`)
      setFeedbackHistory(res.data)
    } catch {
      setFeedbackHistory([])
    } finally {
      setLoadingFeedback(false)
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
      pending: 'Pending',
      approved: 'Approved',
      rejected: 'Rejected',
      needs_review: 'Needs Revision',
    }
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[status] || 'bg-gray-100'}`}>
        {labels[status] || status.replace(/_/g, ' ')}
      </span>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Contributions</h1>
          <p className="text-gray-600 mt-1">{total} total contributions tracked</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={downloadTemplate}
            className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            <Download size={14} />
            CSV Template
          </button>
          <label className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition cursor-pointer">
            <Upload size={14} />
            Import CSV
            <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
          </label>
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
          >
            <Plus size={16} />
            Add Manual
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
        >
          <option value="">All Categories</option>
          <option value="project_delivery">Project Delivery</option>
          <option value="bug_fix">Bug Fix</option>
          <option value="code_review">Code Review</option>
          <option value="mentoring">Mentoring</option>
          <option value="innovation">Innovation</option>
          <option value="process_improvement">Process Improvement</option>
          <option value="documentation">Documentation</option>
          <option value="leadership">Leadership</option>
          <option value="client_engagement">Client Engagement</option>
          <option value="certification">Certification</option>
          <option value="coe">Center of Excellence</option>
          <option value="hackathon">Hackathon</option>
          <option value="training_conducted">Training Conducted</option>
          <option value="volunteer_activity">Volunteer Activity</option>
          <option value="event">Event</option>
          <option value="award">Award</option>
          <option value="client_appreciation">Client Appreciation</option>
          <option value="peer_appreciation">Peer Appreciation</option>
          <option value="other">Other</option>
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => { setSourceFilter(e.target.value); setPage(1) }}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
        >
          <option value="">All Sources</option>
          <option value="jira">Jira</option>
          <option value="manual">Manual</option>
          <option value="email">Email</option>
          <option value="servicenow">ServiceNow</option>
          <option value="appreciation">Appreciation</option>
          <option value="certification">Certification</option>
          <option value="zoho">Zoho</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
        >
          <option value="">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="pending">Pending</option>
          <option value="rejected">Rejected</option>
          <option value="needs_review">Needs Revision</option>
        </select>

        {(categoryFilter || sourceFilter || statusFilter) && (
          <button
            onClick={() => { setCategoryFilter(''); setSourceFilter(''); setStatusFilter(''); setPage(1) }}
            className="px-3 py-2 text-xs text-gray-500 hover:text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
          >
            Clear Filters
          </button>
        )}

        <span className="text-sm text-gray-400 ml-auto">{total} results</span>
      </div>

      {/* Add Contribution Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="text-lg font-semibold mb-4">{editingId ? 'Edit Contribution' : 'Add Contribution'}</h3>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                >
                  <option value="project_delivery">Project Delivery</option>
                  <option value="bug_fix">Bug Fix</option>
                  <option value="code_review">Code Review</option>
                  <option value="mentoring">Mentoring</option>
                  <option value="innovation">Innovation</option>
                  <option value="process_improvement">Process Improvement</option>
                  <option value="documentation">Documentation</option>
                  <option value="leadership">Leadership</option>
                  <option value="client_engagement">Client Engagement</option>
                  <option value="certification">Certification</option>
                  <option value="coe">Center of Excellence (CoE)</option>
                  <option value="hackathon">Hackathon Participation</option>
                  <option value="training_conducted">Training Conducted</option>
                  <option value="volunteer_activity">Volunteer Activity</option>
                  <option value="event">Event</option>
                  <option value="award">Award</option>
                  <option value="client_appreciation">Client Appreciation</option>
                  <option value="peer_appreciation">Peer Appreciation</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div className="w-48">
              <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
              <input
                type="date"
                value={form.contribution_date}
                onChange={(e) => setForm({ ...form, contribution_date: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Project Name</label>
              <input
                type="text"
                value={form.project_name}
                onChange={(e) => setForm({ ...form, project_name: e.target.value })}
                placeholder="e.g. Project Alpha"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition"
              >
                {editingId ? 'Update' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditingId(null); setForm({ title: '', description: '', category: 'project_delivery', source: 'manual', contribution_date: new Date().toISOString().split('T')[0], project_name: '' }) }}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Feedback Modal */}
      {feedbackContribId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Manager Feedback</h3>
              <button
                onClick={() => setFeedbackContribId(null)}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>
            {loadingFeedback ? (
              <p className="text-gray-400 text-sm py-4">Loading...</p>
            ) : feedbackHistory.length === 0 ? (
              <p className="text-gray-400 text-sm py-4">No feedback yet. This contribution is still pending review.</p>
            ) : (
              <div className="space-y-4 max-h-80 overflow-y-auto">
                {feedbackHistory.map((item) => (
                  <div key={item.id} className="border border-gray-100 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${
                        item.status === 'approved' ? 'bg-green-100 text-green-700' :
                        item.status === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                        {item.status === 'returned' ? 'Returned for revision' : item.status}
                      </span>
                      {item.reviewed_at && (
                        <span className="text-xs text-gray-400">
                          {new Date(item.reviewed_at).toLocaleDateString('en-IN', {
                            day: 'numeric', month: 'short', year: 'numeric',
                          })}
                        </span>
                      )}
                    </div>
                    {item.reviewer && (
                      <p className="text-xs text-gray-500 mb-1">
                        By: <span className="font-medium text-gray-700">{item.reviewer.full_name}</span>
                        {item.reviewer.designation && ` (${item.reviewer.designation})`}
                      </p>
                    )}
                    {item.comments ? (
                      <p className="text-sm text-gray-700 mt-2 bg-gray-50 rounded p-2">
                        <MessageSquare size={12} className="inline mr-1 text-gray-400" />
                        {item.comments}
                      </p>
                    ) : (
                      <p className="text-xs text-gray-400 mt-1 italic">No comment provided</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Contributions Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Source</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Feedback</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {contributions.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-gray-400">
                  No contributions yet. Sync from Jira or add manually.
                </td>
              </tr>
            ) : (
              contributions.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm text-gray-900 max-w-xs truncate">
                    {c.title}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 capitalize">
                    {c.category.replace(/_/g, ' ')}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-600 capitalize">
                    {c.source}
                  </td>
                  <td className="px-6 py-4">{statusBadge(c.status)}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">
                    {new Date(c.contribution_date).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    {c.status !== 'pending' ? (
                      <button
                        onClick={() => viewFeedback(c.id)}
                        className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-700 font-medium"
                      >
                        <MessageSquare size={13} />
                        View
                      </button>
                    ) : (
                      <span className="text-xs text-gray-400">Awaiting</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {(c.status === 'pending' || c.status === 'needs_review') && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleEdit(c)}
                          className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                          title="Delete"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Pagination */}
        {total > 20 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1 text-sm border rounded disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-sm text-gray-600">
              Page {page} of {Math.ceil(total / 20)}
            </span>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= Math.ceil(total / 20)}
              className="px-3 py-1 text-sm border rounded disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default Contributions

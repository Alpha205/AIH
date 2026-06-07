import { useEffect, useState } from 'react'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import {
  CheckCircle,
  XCircle,
  CornerDownLeft,
  User,
  Calendar,
  Tag,
  Link2,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Filter,
} from 'lucide-react'

interface EmployeeBrief {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
}

interface ApprovalHistoryItem {
  id: string
  status: string
  comments?: string
  reviewed_at?: string
  reviewer?: EmployeeBrief
}

interface PendingContribution {
  id: string
  employee_id: string
  employee: EmployeeBrief
  title: string
  description?: string
  category: string
  source: string
  source_reference?: string
  status: string
  impact_score?: number
  contribution_date: string
  created_at: string
  approval_history: ApprovalHistoryItem[]
}

interface PendingResponse {
  items: PendingContribution[]
  total: number
  page: number
  page_size: number
}

function Approvals() {
  const { user } = useAuthStore()
  const [activeTab, setActiveTab] = useState<'pending' | 'past'>('pending')
  const [contributions, setContributions] = useState<PendingContribution[]>([])
  const [total, setTotal] = useState(0)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [commentingId, setCommentingId] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [pendingAction, setPendingAction] = useState<'approved' | 'rejected' | 'returned' | null>(null)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [reporteeFilter, setReporteeFilter] = useState<string>('')
  const [reportees, setReportees] = useState<{ id: string; full_name: string }[]>([])

  useEffect(() => {
    if (user?.role === 'manager' || user?.role === 'hr' || user?.role === 'admin') {
      loadReportees()
    }
  }, [user])

  useEffect(() => {
    if (user?.role === 'manager' || user?.role === 'hr' || user?.role === 'admin') {
      if (activeTab === 'pending') {
        loadPending()
      } else {
        loadPast()
      }
    }
  }, [user, activeTab, statusFilter, reporteeFilter])

  const loadReportees = async () => {
    try {
      const res = await api.get<{ direct_reports: { id: string; full_name: string }[] }>('/organization/my-reportees')
      setReportees(res.data.direct_reports || [])
    } catch {
      // silent fail
    }
  }

  const loadPending = async () => {
    try {
      let url = '/approvals/pending'
      if (reporteeFilter) url += `?employee_id=${reporteeFilter}`
      const res = await api.get<PendingResponse>(url)
      setContributions(res.data.items)
      setTotal(res.data.total)
    } catch {
      toast.error('Failed to load pending approvals')
    }
  }

  const loadPast = async () => {
    try {
      let url = `/approvals/past?status_filter=${statusFilter}`
      if (reporteeFilter) url += `&employee_id=${reporteeFilter}`
      const res = await api.get<PendingResponse>(url)
      setContributions(res.data.items)
      setTotal(res.data.total)
    } catch {
      toast.error('Failed to load past approvals')
    }
  }

  const openCommentDialog = (
    contributionId: string,
    action: 'approved' | 'rejected' | 'returned'
  ) => {
    setCommentingId(contributionId)
    setPendingAction(action)
    setComment('')
  }

  const handleSubmitAction = async () => {
    if (!commentingId || !pendingAction) return
    try {
      await api.post(`/approvals/${commentingId}`, {
        status: pendingAction,
        comments: comment.trim() || null,
      })
      const actionLabels = {
        approved: 'Approved',
        rejected: 'Rejected',
        returned: 'Returned for revision',
      }
      toast.success(`Contribution ${actionLabels[pendingAction]}`)
      setCommentingId(null)
      setPendingAction(null)
      setComment('')
      loadPending()
    } catch {
      toast.error('Action failed')
    }
  }

  const cancelAction = () => {
    setCommentingId(null)
    setPendingAction(null)
    setComment('')
  }

  const getActionConfig = (action: string) => {
    switch (action) {
      case 'approved':
        return { label: 'Approve', color: 'bg-green-600 hover:bg-green-700' }
      case 'rejected':
        return { label: 'Reject', color: 'bg-red-600 hover:bg-red-700' }
      case 'returned':
        return { label: 'Return for Revision', color: 'bg-amber-600 hover:bg-amber-700' }
      default:
        return { label: 'Submit', color: 'bg-gray-600' }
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
      needs_review: 'Returned',
    }
    return (
      <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${styles[status] || 'bg-gray-100'}`}>
        {labels[status] || status}
      </span>
    )
  }

  const sourceBadge = (source: string) => {
    const styles: Record<string, string> = {
      jira: 'bg-blue-100 text-blue-700',
      manual: 'bg-gray-100 text-gray-700',
      email: 'bg-purple-100 text-purple-700',
      appreciation: 'bg-pink-100 text-pink-700',
    }
    return (
      <span className={`px-2 py-0.5 text-xs font-medium rounded-full capitalize ${styles[source] || 'bg-gray-100 text-gray-600'}`}>
        {source}
      </span>
    )
  }

  if (user?.role === 'employee') {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Approval workflow is available for managers and HR.</p>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Approvals</h1>
        <p className="text-gray-600 mt-1">Review and manage team contributions</p>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setActiveTab('pending')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              activeTab === 'pending'
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Pending ({activeTab === 'pending' ? total : '...'})
          </button>
          <button
            onClick={() => setActiveTab('past')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              activeTab === 'past'
                ? 'bg-white text-primary-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            Past Approvals
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* Reportee filter - available on both tabs */}
          {reportees.length > 0 && (
            <div className="flex items-center gap-2">
              <User size={14} className="text-gray-400" />
              <select
                value={reporteeFilter}
                onChange={(e) => setReporteeFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              >
                <option value="">All Reportees</option>
                {reportees.map((r) => (
                  <option key={r.id} value={r.id}>{r.full_name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Status filter (only for Past tab) */}
          {activeTab === 'past' && (
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
              >
                <option value="all">All Reviewed</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="needs_review">Returned</option>
                <option value="pending">Still Pending</option>
              </select>
            </div>
          )}

          <span className="text-sm text-gray-500">{total} results</span>
        </div>
      </div>

      {/* Info box (only for Pending tab) */}
      {activeTab === 'pending' && (
        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6 text-sm text-blue-800">
          <p className="font-medium mb-1">Review Actions:</p>
          <ul className="space-y-1 text-blue-700">
            <li><span className="font-medium text-green-700">Approve</span> — Validates the contribution for appraisal.</li>
            <li><span className="font-medium text-amber-700">Return for Revision</span> — Sends back for more details.</li>
            <li><span className="font-medium text-red-700">Reject</span> — Marks as not relevant.</li>
          </ul>
        </div>
      )}

      {/* Comment/Action Modal */}
      {commentingId && pendingAction && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-1">
              {getActionConfig(pendingAction).label} Contribution
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Add a comment (visible to both you and the employee).
            </p>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                pendingAction === 'approved'
                  ? 'Great work! (optional)'
                  : pendingAction === 'returned'
                  ? 'Please provide more details about the impact...'
                  : 'Reason for rejection...'
              }
              rows={4}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none resize-none text-sm"
              autoFocus
            />
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={cancelAction} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={handleSubmitAction}
                className={`px-4 py-2 text-sm text-white rounded-lg transition ${getActionConfig(pendingAction).color}`}
              >
                {getActionConfig(pendingAction).label}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contribution Cards */}
      <div className="space-y-4">
        {contributions.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
            <CheckCircle size={48} className="mx-auto text-green-200 mb-3" />
            <p className="text-gray-500 font-medium">
              {activeTab === 'pending' ? 'All caught up!' : 'No results found'}
            </p>
            <p className="text-gray-400 text-sm mt-1">
              {activeTab === 'pending'
                ? 'No pending approvals at the moment.'
                : 'Try changing the filter to see more results.'}
            </p>
          </div>
        ) : (
          contributions.map((c) => {
            const isExpanded = expandedId === c.id
            return (
              <div key={c.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="p-5">
                  {/* Employee info + status */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                      <User size={16} className="text-primary-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{c.employee.full_name}</p>
                      <p className="text-xs text-gray-500">{c.employee.designation} · {c.employee.department}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {statusBadge(c.status)}
                      <div className="text-right text-xs text-gray-400">
                        <p>{new Date(c.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                      </div>
                    </div>
                  </div>

                  {/* Title and meta */}
                  <h3 className="font-medium text-gray-900 text-base mb-2">{c.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1 text-gray-600">
                      <Tag size={12} />
                      <span className="capitalize">{c.category.replace(/_/g, ' ')}</span>
                    </span>
                    {sourceBadge(c.source)}
                    {c.source_reference && (
                      <span className="inline-flex items-center gap-1 text-blue-600">
                        <Link2 size={12} />{c.source_reference}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-gray-500">
                      <Calendar size={12} />
                      {new Date(c.contribution_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                    {c.impact_score && (
                      <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full text-xs font-medium">
                        Impact: {c.impact_score}/10
                      </span>
                    )}
                  </div>

                  {/* Expand description */}
                  {c.description && (
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : c.id)}
                      className="flex items-center gap-1 text-xs text-primary-600 mt-3 hover:text-primary-700"
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {isExpanded ? 'Hide details' : 'Show details'}
                    </button>
                  )}
                  {isExpanded && c.description && (
                    <div className="mt-3 p-3 bg-gray-50 rounded-lg text-sm text-gray-700">{c.description}</div>
                  )}

                  {/* Approval comments (for Past tab) */}
                  {activeTab === 'past' && c.approval_history && c.approval_history.length > 0 && (
                    <div className="mt-3 p-3 bg-amber-50 border border-amber-100 rounded-lg">
                      <p className="text-xs font-medium text-amber-800 mb-1 flex items-center gap-1">
                        <MessageSquare size={12} /> Manager Comment
                      </p>
                      {c.approval_history.map((ah) => (
                        <div key={ah.id}>
                          {ah.comments ? (
                            <p className="text-sm text-gray-700">{ah.comments}</p>
                          ) : (
                            <p className="text-xs text-gray-400 italic">No comment provided</p>
                          )}
                          {ah.reviewed_at && (
                            <p className="text-xs text-gray-400 mt-1">
                              Reviewed on {new Date(ah.reviewed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Action buttons (only for Pending tab) */}
                {activeTab === 'pending' && (
                  <div className="flex items-center gap-2 px-5 py-3 bg-gray-50 border-t border-gray-100">
                    <button
                      onClick={() => openCommentDialog(c.id, 'approved')}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                    >
                      <CheckCircle size={15} /> Approve
                    </button>
                    <button
                      onClick={() => openCommentDialog(c.id, 'returned')}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition"
                    >
                      <CornerDownLeft size={15} /> Return for Revision
                    </button>
                    <button
                      onClick={() => openCommentDialog(c.id, 'rejected')}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-white text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition"
                    >
                      <XCircle size={15} /> Reject
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

export default Approvals

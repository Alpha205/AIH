import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import { Users, Search, Heart, RefreshCw, CloudDownload, Trash2, Key } from 'lucide-react'

interface DirectoryEmployee {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  role: string
  manager_id?: string
  manager_name?: string
}

interface DirectoryResponse {
  total: number
  departments: string[]
  employees: DirectoryEmployee[]
}

interface AppreciationItem {
  id: string
  from_employee: { id: string; full_name: string; designation: string }
  to_employee: { id: string; full_name: string; designation: string }
  message: string
  tags?: string[]
  reactions: { emoji: string; count: number }[]
  created_at: string
}

const EMOJIS = ['👏', '🎉', '❤️', '🔥', '⭐']
const APPRECIATION_TAGS = ['Teamwork', 'Leadership', 'Innovation', 'Helpfulness', 'Technical Excellence', 'Client Focus', 'Mentoring']

function Organization() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const [activeTab, setActiveTab] = useState<'directory' | 'appreciations' | 'roles'>('directory')
  const [directory, setDirectory] = useState<DirectoryResponse>({ total: 0, departments: [], employees: [] })
  const [appreciations, setAppreciations] = useState<AppreciationItem[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [managerFilter, setManagerFilter] = useState('')
  const [syncing, setSyncing] = useState(false)

  // Appreciation form
  const [showAppForm, setShowAppForm] = useState(false)
  const [appTo, setAppTo] = useState('')
  const [appMessage, setAppMessage] = useState('')
  const [appTags, setAppTags] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadDirectory()
    loadAppreciations()
  }, [])

  useEffect(() => {
    loadDirectory()
  }, [deptFilter, managerFilter, searchQuery])

  const loadDirectory = async () => {
    try {
      const params = new URLSearchParams()
      if (deptFilter) params.set('department', deptFilter)
      if (managerFilter) params.set('manager_id', managerFilter)
      if (searchQuery) params.set('search', searchQuery)
      const res = await api.get<DirectoryResponse>(`/organization/directory?${params.toString()}`)
      setDirectory(res.data)
    } catch { /* ignore */ }
  }

  const loadAppreciations = async () => {
    try {
      const res = await api.get<AppreciationItem[]>('/organization/appreciations')
      setAppreciations(res.data)
    } catch { /* ignore */ }
  }

  const handleAppreciate = async () => {
    if (!appTo || !appMessage.trim()) return
    setSubmitting(true)
    try {
      await api.post('/organization/appreciations', {
        to_employee_id: appTo,
        message: appMessage,
        tags: appTags.length > 0 ? appTags : null,
      })
      toast.success('Appreciation posted! 🎉')
      setShowAppForm(false)
      setAppTo('')
      setAppMessage('')
      setAppTags([])
      loadAppreciations()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to post appreciation')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReact = async (appreciationId: string, emoji: string) => {
    try {
      await api.post(`/organization/appreciations/${appreciationId}/react`, { emoji })
      loadAppreciations()
    } catch { /* ignore */ }
  }

  const handleSyncAzureAD = async () => {
    setSyncing(true)
    try {
      const res = await api.post<{ status: string; employees_imported: number; employees_updated: number; employees_deactivated: number; errors: string[] }>('/extensions/azure-ad/sync')
      const data = res.data
      toast.success(
        `Azure AD Sync complete!\nImported: ${data.employees_imported}\nUpdated: ${data.employees_updated}\nDeactivated: ${data.employees_deactivated}`,
        { duration: 5000 }
      )
      loadDirectory()
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Azure AD sync failed. Make sure the Azure AD extension is configured in Extensions page.'
      toast.error(detail, { duration: 5000 })
    } finally {
      setSyncing(false)
    }
  }

  const handleSyncZoho = async () => {
    setSyncing(true)
    try {
      const res = await api.post<{ status: string; employees_imported: number; employees_updated: number; hierarchy_set: number; errors: string[] }>('/extensions/zoho-people/sync')
      const data = res.data
      toast.success(
        `Zoho Sync complete!\nImported: ${data.employees_imported}\nUpdated: ${data.employees_updated}\nHierarchy set: ${data.hierarchy_set}`,
        { duration: 5000 }
      )
      loadDirectory()
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Zoho sync failed. Check configuration.'
      toast.error(detail, { duration: 5000 })
    } finally {
      setSyncing(false)
    }
  }

  const managers = directory.employees.filter((e) => e.role === 'manager' || e.role === 'admin')

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users size={24} className="text-primary-600" />
            Organization
          </h1>
          <p className="text-gray-500 mt-1 text-sm">People directory, skills, and appreciations</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <>
              <button
                onClick={handleSyncZoho}
                disabled={syncing}
                className="flex items-center gap-2 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition text-xs font-medium"
              >
                {syncing ? <RefreshCw size={13} className="animate-spin" /> : <CloudDownload size={13} />}
                Sync Zoho
              </button>
              <button
                onClick={handleSyncAzureAD}
                disabled={syncing}
                className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition text-xs font-medium"
              >
                {syncing ? <RefreshCw size={13} className="animate-spin" /> : <CloudDownload size={13} />}
                Sync Azure AD
              </button>
            </>
          )}
          <button
            onClick={() => setShowAppForm(true)}
            className="flex items-center gap-2 px-3 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition text-xs font-medium"
          >
            <Heart size={13} /> Appreciate
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        <button onClick={() => setActiveTab('directory')} className={`px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'directory' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
          Directory ({directory.total})
        </button>
        <button onClick={() => setActiveTab('appreciations')} className={`px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'appreciations' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
          Appreciations Wall
        </button>
        {isAdmin && (
          <button onClick={() => setActiveTab('roles')} className={`px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'roles' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
            Manage Roles
          </button>
        )}
      </div>

      {/* Appreciation Form Modal */}
      {showAppForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Heart size={18} className="text-pink-500" /> Write an Appreciation
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
                <select value={appTo} onChange={(e) => setAppTo(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
                  <option value="">Select a colleague...</option>
                  {directory.employees.filter((e) => e.id !== user?.id).map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name} ({e.designation})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Message</label>
                <textarea value={appMessage} onChange={(e) => setAppMessage(e.target.value)} rows={3} placeholder="Thank you for your help with..." className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tags</label>
                <div className="flex flex-wrap gap-2">
                  {APPRECIATION_TAGS.map((tag) => (
                    <button key={tag} onClick={() => setAppTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag])} className={`px-2 py-1 text-xs rounded-full transition ${appTags.includes(tag) ? 'bg-pink-100 text-pink-700 border border-pink-300' : 'bg-gray-100 text-gray-600 border border-gray-200'}`}>
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowAppForm(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleAppreciate} disabled={submitting || !appTo || !appMessage.trim()} className="px-4 py-2 text-sm bg-pink-600 text-white rounded-lg hover:bg-pink-700 disabled:opacity-50 transition">
                {submitting ? 'Posting...' : 'Post Appreciation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Directory Tab ─── */}
      {activeTab === 'directory' && (
        <div>
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by name, email, or role..." className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
              <option value="">All Departments</option>
              {directory.departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={managerFilter} onChange={(e) => setManagerFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none">
              <option value="">All Managers</option>
              {managers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
            </select>
          </div>

          {/* Employee Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {directory.employees.map((emp) => (
              <Link key={emp.id} to={`/employee/${emp.id}`} className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md hover:border-primary-200 transition">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm">
                    {emp.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{emp.full_name}</p>
                    <p className="text-xs text-gray-500">{emp.designation}</p>
                  </div>
                  <span className={`px-2 py-0.5 text-xs rounded-full capitalize ${
                    emp.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                    emp.role === 'manager' ? 'bg-blue-100 text-blue-700' :
                    emp.role === 'hr' ? 'bg-pink-100 text-pink-700' :
                    'bg-gray-100 text-gray-600'
                  }`}>{emp.role}</span>
                </div>
                <div className="mt-3 flex items-center gap-3 text-xs text-gray-500">
                  <span>{emp.department}</span>
                  {emp.manager_name && <span>· Reports to {emp.manager_name}</span>}
                </div>
                <p className="text-xs text-gray-400 mt-1">{emp.email}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ─── Appreciations Tab ─── */}
      {activeTab === 'appreciations' && (
        <div className="space-y-4">
          {appreciations.length === 0 ? (
            <div className="bg-white rounded-xl border p-12 text-center">
              <Heart size={40} className="mx-auto text-pink-200 mb-3" />
              <p className="text-gray-500">No appreciations yet. Be the first to appreciate a colleague!</p>
            </div>
          ) : (
            appreciations.map((a) => (
              <div key={a.id} className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-pink-100 flex items-center justify-center text-pink-600 font-semibold text-xs">
                    {a.from_employee.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-gray-700">
                      <Link to={`/employee/${a.from_employee.id}`} className="font-semibold text-gray-900 hover:text-primary-700">{a.from_employee.full_name}</Link>
                      {' '}appreciated{' '}
                      <Link to={`/employee/${a.to_employee.id}`} className="font-semibold text-gray-900 hover:text-primary-700">{a.to_employee.full_name}</Link>
                    </p>
                    <p className="text-sm text-gray-600 mt-2 bg-gray-50 rounded-lg p-3">"{a.message}"</p>
                    {a.tags && a.tags.length > 0 && (
                      <div className="flex gap-1 mt-2">
                        {a.tags.map((tag) => (
                          <span key={tag} className="px-2 py-0.5 text-xs bg-pink-50 text-pink-600 rounded-full">{tag}</span>
                        ))}
                      </div>
                    )}
                    {/* Reactions */}
                    <div className="flex items-center gap-2 mt-3">
                      {a.reactions.map((r) => (
                        <button key={r.emoji} onClick={() => handleReact(a.id, r.emoji)} className="flex items-center gap-1 px-2 py-1 bg-gray-100 hover:bg-gray-200 rounded-full text-xs transition">
                          {r.emoji} {r.count}
                        </button>
                      ))}
                      {/* Add reaction buttons */}
                      <div className="flex gap-1 ml-2">
                        {EMOJIS.filter((e) => !a.reactions.find((r) => r.emoji === e)).map((emoji) => (
                          <button key={emoji} onClick={() => handleReact(a.id, emoji)} className="px-1.5 py-0.5 hover:bg-gray-100 rounded text-sm transition opacity-40 hover:opacity-100">
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">{new Date(a.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ─── Manage Roles Tab (Admin only) ─── */}
      {activeTab === 'roles' && isAdmin && (
        <RoleManagement employees={directory.employees} onUpdate={loadDirectory} />
      )}
    </div>
  )
}


function RoleManagement({ employees, onUpdate }: { employees: DirectoryEmployee[]; onUpdate: () => void }) {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [resettingId, setResettingId] = useState<string | null>(null)
  const [roleSearch, setRoleSearch] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [addForm, setAddForm] = useState({ email: '', full_name: '', department: '', designation: '', role: 'employee', password: 'Welcome@123' })
  const [adding, setAdding] = useState(false)

  const DEFAULT_ROLES = [
    { value: 'employee', label: 'Employee', color: 'bg-gray-100 text-gray-700' },
    { value: 'manager', label: 'Manager', color: 'bg-blue-100 text-blue-700' },
    { value: 'project_manager', label: 'Project Manager', color: 'bg-amber-100 text-amber-700' },
    { value: 'hr', label: 'HR', color: 'bg-pink-100 text-pink-700' },
    { value: 'admin', label: 'Admin', color: 'bg-purple-100 text-purple-700' },
  ]

  const roleOptions = Array.from(
    new Set([
      ...DEFAULT_ROLES.map((role) => role.value),
      ...employees.map((e) => e.role),
      ...employees.map((e) => e.designation || ''),
    ].filter(Boolean))
  ).map((roleValue) => {
    const existing = DEFAULT_ROLES.find((role) => role.value === roleValue)
    if (existing) return existing
    return {
      value: roleValue,
      label: roleValue
        .split(/[_\s]+/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' '),
      color: 'bg-gray-100 text-gray-700',
    }
  })

  // Managers list for assignment dropdown
  const managerOptions = employees.filter(e => e.role === 'manager' || e.role === 'admin' || e.role === 'hr')

  const handleRoleChange = async (employeeId: string, newRole: string) => {
    setUpdatingId(employeeId)
    try {
      await api.put(`/organization/employees/${employeeId}/role`, { role: newRole })
      toast.success('Role updated')
      onUpdate()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update role')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleManagerChange = async (employeeId: string, managerId: string) => {
    setUpdatingId(employeeId)
    try {
      await api.put(`/organization/employees/${employeeId}/manager`, { manager_id: managerId || null })
      toast.success('Manager updated')
      onUpdate()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update manager')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addForm.email || !addForm.full_name) return
    setAdding(true)
    try {
      await api.post('/organization/employees', addForm)
      toast.success('Employee added')
      setShowAddForm(false)
      setAddForm({ email: '', full_name: '', department: '', designation: '', role: 'employee', password: 'Welcome@123' })
      onUpdate()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to add employee')
    } finally {
      setAdding(false)
    }
  }

  const handleDeleteEmployee = async (employeeId: string, name: string) => {
    if (!confirm(`Delete "${name}"? This will remove all their data from this tool. Does NOT affect Zoho or Azure AD.`)) return
    try {
      await api.delete(`/organization/employees/${employeeId}`)
      toast.success('Employee deleted')
      onUpdate()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete employee')
    }
  }

  const handleResetPassword = async (employeeId: string, employeeName: string, employeeEmail: string) => {
    if (!confirm(`Reset password for ${employeeName} (${employeeEmail})? You will be redirected to the password reset page.`)) return
    setResettingId(employeeId)
    try {
      const res = await api.post(`/organization/employees/${employeeId}/reset-password`, {})
      const token = res.data.token
      // Redirect to reset password page with token
      navigate(`/reset-password?token=${token}`)
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Failed to generate password reset token'
      toast.error(detail)
      setResettingId(null)
    }
  }

  const filtered = employees.filter(e => {
    if (e.id === user?.id) return false
    if (!roleSearch) return true
    return e.full_name.toLowerCase().includes(roleSearch.toLowerCase()) ||
      e.email.toLowerCase().includes(roleSearch.toLowerCase()) ||
      e.role.toLowerCase().includes(roleSearch.toLowerCase())
  })

  return (
    <div>
      <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-4 text-sm text-blue-800">
        <p className="font-medium mb-1">Admin Controls (local to this tool only — does NOT affect Zoho or Azure AD):</p>
        <ul className="space-y-0.5 text-blue-700 text-xs">
          <li>• <span className="font-medium">Change Role</span> — Assign admin, HR, manager, project manager, or employee roles.</li>
          <li>• <span className="font-medium">Assign Manager</span> — Set reporting hierarchy for approvals and team views.</li>
          <li>• <span className="font-medium">Reset Password</span> — Redirect to password reset form to set a new password for an employee.</li>
          <li>• <span className="font-medium">Add/Delete</span> — Manage employees in this tool independently of external directories.</li>
        </ul>
      </div>

      {/* Add Employee Button + Search */}
      <div className="flex items-center justify-between mb-4">
        <div className="relative max-w-sm flex-1">
          <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            type="text"
            value={roleSearch}
            onChange={(e) => setRoleSearch(e.target.value)}
            placeholder="Search by name, email, or role..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium ml-3"
        >
          + Add Employee
        </button>
      </div>

      {/* Add Employee Form */}
      {showAddForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Add New Employee <span className="text-xs text-gray-400 font-normal">(local only)</span></h3>
          <form onSubmit={handleAddEmployee} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Email *</label>
              <input type="email" value={addForm.email} onChange={e => setAddForm({ ...addForm, email: e.target.value })} required placeholder="name@company.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
              <input type="text" value={addForm.full_name} onChange={e => setAddForm({ ...addForm, full_name: e.target.value })} required placeholder="John Doe" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Department</label>
              <input type="text" value={addForm.department} onChange={e => setAddForm({ ...addForm, department: e.target.value })} placeholder="Engineering" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Designation</label>
              <input type="text" value={addForm.designation} onChange={e => setAddForm({ ...addForm, designation: e.target.value })} placeholder="Software Engineer" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Role</label>
              <select value={addForm.role} onChange={e => setAddForm({ ...addForm, role: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                {roleOptions.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Password</label>
              <input type="text" value={addForm.password} onChange={e => setAddForm({ ...addForm, password: e.target.value })} placeholder="Welcome@123" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div className="lg:col-span-3 flex gap-3 pt-1">
              <button type="submit" disabled={adding} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">{adding ? 'Adding...' : 'Add Employee'}</button>
              <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Manager</th>
              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map(emp => (
              <tr key={emp.id} className="hover:bg-gray-50">
                <td className="px-3 py-3">
                  <p className="text-sm font-medium text-gray-900">{emp.full_name}</p>
                  <p className="text-xs text-gray-500">{emp.email}</p>
                </td>
                <td className="px-3 py-3 text-xs text-gray-600">{emp.department}</td>
                <td className="px-3 py-3">
                  <select
                    value={emp.designation?.trim() ? emp.designation : emp.role}
                    onChange={(e) => handleRoleChange(emp.id, e.target.value)}
                    disabled={updatingId === emp.id}
                    className="px-2 py-1.5 border border-gray-300 rounded text-xs disabled:opacity-50"
                  >
                    {roleOptions.map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-3">
                  <select
                    value={(emp as any).manager_id || ''}
                    onChange={(e) => handleManagerChange(emp.id, e.target.value)}
                    disabled={updatingId === emp.id}
                    className="px-2 py-1.5 border border-gray-300 rounded text-xs disabled:opacity-50 max-w-[140px]"
                  >
                    <option value="">No Manager</option>
                    {managerOptions.filter(m => m.id !== emp.id).map(m => (
                      <option key={m.id} value={m.id}>{m.full_name}</option>
                    ))}
                  </select>
                  {emp.manager_name && <p className="text-xs text-gray-400 mt-0.5">Current: {emp.manager_name}</p>}
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleResetPassword(emp.id, emp.full_name, emp.email)}
                      disabled={resettingId === emp.id}
                      className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition disabled:opacity-50"
                      title="Reset password"
                    >
                      <Key size={14} />
                    </button>
                    <button
                      onClick={() => handleDeleteEmployee(emp.id, emp.full_name)}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                      title="Delete employee"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No employees found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default Organization

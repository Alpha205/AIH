import { useEffect, useState } from 'react'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import { Plus, Trash2, Users, FolderKanban, UserPlus, X, Clock, ChevronDown, ChevronUp, Send, Filter } from 'lucide-react'

interface TaskUpdateItem {
  id: string
  update_text: string
  status?: string
  hours_spent?: number
  created_at: string
}

interface ProjectMember {
  id: string
  employee_id: string
  employee: { id: string; full_name: string; email: string; department?: string; designation?: string; role: string }
  is_project_manager: boolean
  added_at: string
}

interface Project {
  id: string
  name: string
  description?: string
  is_active: boolean
  created_by: string
  created_at: string
  members_count: number
  project_managers: string[]
}

interface ProjectDetail {
  id: string
  name: string
  description?: string
  is_active: boolean
  members: ProjectMember[]
}

interface WorklogItem {
  id: string
  employee_id: string
  employee_name: string
  title: string
  description?: string
  category: string
  hours_spent?: number
  activity_date: string
  updates: TaskUpdateItem[]
  updates_count: number
}

interface OrgEmployee {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  role: string
}

function Projects() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProject, setSelectedProject] = useState<ProjectDetail | null>(null)
  const [worklogs, setWorklogs] = useState<WorklogItem[]>([])
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)
  const [newProject, setNewProject] = useState({ name: '', description: '' })
  const [employees, setEmployees] = useState<OrgEmployee[]>([])
  const [addMemberForm, setAddMemberForm] = useState({ employee_id: '', is_project_manager: false })

  // View state
  const [view, setView] = useState<'members' | 'worklogs'>('members')
  const [selectedMemberId, setSelectedMemberId] = useState<string>('')
  const [projectStats, setProjectStats] = useState<{ total_tasks: number; total_hours: number; week_tasks: number; week_hours: number; members_count: number; status: { in_progress: number; completed: number; blocked: number } } | null>(null)

  // Worklog filters
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [employeeFilter, setEmployeeFilter] = useState('')

  // Task update
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null)
  const [updateText, setUpdateText] = useState('')
  const [updateStatus, setUpdateStatus] = useState('')
  const [updateHours, setUpdateHours] = useState('')

  // Log new task
  const [showLogTask, setShowLogTask] = useState(false)
  const [newTask, setNewTask] = useState({ title: '', description: '', category: 'development', hours_spent: '', activity_date: new Date().toISOString().split('T')[0] })

  useEffect(() => { loadProjects() }, [])

  const loadProjects = async () => {
    try {
      const res = await api.get<Project[]>('/projects/')
      setProjects(res.data)
    } catch { toast.error('Failed to load projects') }
  }

  const loadProjectDetail = async (id: string) => {
    try {
      const res = await api.get<ProjectDetail>(`/projects/${id}`)
      setSelectedProject(res.data)
      // Load stats
      try {
        const statsRes = await api.get<typeof projectStats>(`/projects/${id}/stats`)
        setProjectStats(statsRes.data)
      } catch { setProjectStats(null) }
      // If user is a member, show worklogs tab directly
      const isMember = res.data.members.some(m => m.employee_id === user?.id)
      if (isMember) {
        setView('worklogs')
        setTimeout(() => loadWorklogsForProject(id, res.data), 0)
      } else {
        setView('members')
      }
      setWorklogs([])
      setSelectedMemberId('')
    } catch { toast.error('Failed to load project details') }
  }

  const loadWorklogsForProject = async (projectId: string, project?: ProjectDetail) => {
    const proj = project || selectedProject
    if (!proj) return
    const isPM = proj.members.some(m => m.employee_id === user?.id && m.is_project_manager)
    const isMember = proj.members.some(m => m.employee_id === user?.id)
    if (!isAdmin && !isPM && !isMember) return

    try {
      let url = `/projects/${projectId}/worklogs?`
      const filterEmpId = selectedMemberId || employeeFilter
      if (filterEmpId) url += `&employee_id=${filterEmpId}`
      if (dateFrom) url += `&date_from=${dateFrom}`
      if (dateTo) url += `&date_to=${dateTo}`
      const res = await api.get<{ worklogs: WorklogItem[] }>(url)
      setWorklogs(res.data.worklogs)
      setView('worklogs')
    } catch {
      setWorklogs([])
    }
  }

  const loadWorklogs = async (memberId?: string) => {
    if (!selectedProject) return
    const isPM = selectedProject.members.some(m => m.employee_id === user?.id && m.is_project_manager)
    const isMember = selectedProject.members.some(m => m.employee_id === user?.id)
    if (!isAdmin && !isPM && !isMember) return

    try {
      let url = `/projects/${selectedProject.id}/worklogs?`
      const filterEmpId = memberId || employeeFilter
      if (filterEmpId) url += `&employee_id=${filterEmpId}`
      if (dateFrom) url += `&date_from=${dateFrom}`
      if (dateTo) url += `&date_to=${dateTo}`
      const res = await api.get<{ worklogs: WorklogItem[] }>(url)
      setWorklogs(res.data.worklogs)
      setView('worklogs')
    } catch {
      setWorklogs([])
    }
  }

  const handleMemberClick = (memberId: string) => {
    setSelectedMemberId(memberId)
    setEmployeeFilter(memberId)
    loadWorklogs(memberId)
  }

  const handleShowAllWorklogs = () => {
    setSelectedMemberId('')
    setEmployeeFilter('')
    loadWorklogs('')
  }

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.post('/projects/', newProject)
      toast.success('Project created')
      setShowCreateForm(false)
      setNewProject({ name: '', description: '' })
      loadProjects()
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to create project') }
  }

  const handleDeleteProject = async (id: string) => {
    if (!confirm('Delete this project?')) return
    try {
      await api.delete(`/projects/${id}`)
      toast.success('Project deleted')
      setSelectedProject(null)
      loadProjects()
    } catch { toast.error('Failed to delete project') }
  }

  const openAddMember = async () => {
    setShowAddMember(true)
    try {
      const res = await api.get<{ employees: OrgEmployee[] }>('/organization/directory')
      setEmployees(res.data.employees || [])
    } catch {}
  }

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProject || !addMemberForm.employee_id) return
    try {
      await api.post(`/projects/${selectedProject.id}/members`, addMemberForm)
      toast.success('Member added')
      setShowAddMember(false)
      setAddMemberForm({ employee_id: '', is_project_manager: false })
      loadProjectDetail(selectedProject.id)
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to add member') }
  }

  const handleRemoveMember = async (employeeId: string) => {
    if (!selectedProject) return
    if (!confirm('Remove this member?')) return
    try {
      await api.delete(`/projects/${selectedProject.id}/members/${employeeId}`)
      toast.success('Member removed')
      loadProjectDetail(selectedProject.id)
    } catch { toast.error('Failed to remove member') }
  }

  const handleAddUpdate = async (worklogId: string) => {
    if (!updateText.trim()) return
    try {
      await api.post(`/worklogs/${worklogId}/updates`, {
        update_text: updateText,
        status: updateStatus || null,
        hours_spent: updateHours ? parseFloat(updateHours) : null,
      })
      toast.success('Update added')
      setUpdateText('')
      setUpdateStatus('')
      setUpdateHours('')
      // Reload worklogs
      loadWorklogs(selectedMemberId || undefined)
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to add update')
    }
  }

  const handleLogTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProject || !newTask.title.trim()) return
    try {
      await api.post('/worklogs/', {
        title: newTask.title,
        description: newTask.description || null,
        category: newTask.category,
        hours_spent: newTask.hours_spent ? parseFloat(newTask.hours_spent) : null,
        activity_date: newTask.activity_date,
        project_name: selectedProject.name,
      })
      toast.success('Task logged to project')
      setShowLogTask(false)
      setNewTask({ title: '', description: '', category: 'development', hours_spent: '', activity_date: new Date().toISOString().split('T')[0] })
      loadWorklogs(selectedMemberId || undefined)
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to log task')
    }
  }

  const canManageMembers = () => {
    if (isAdmin) return true
    if (!selectedProject) return false
    return selectedProject.members.some(m => m.employee_id === user?.id && m.is_project_manager)
  }

  const canViewWorklogs = () => {
    if (isAdmin) return true
    if (!selectedProject) return false
    return selectedProject.members.some(m => m.employee_id === user?.id)
  }

  const statusBadge = (status?: string) => {
    if (!status) return null
    const colors: Record<string, string> = {
      in_progress: 'bg-blue-100 text-blue-700',
      completed: 'bg-green-100 text-green-700',
      blocked: 'bg-red-100 text-red-700',
      on_hold: 'bg-yellow-100 text-yellow-700',
    }
    return <span className={`px-2 py-0.5 text-xs rounded-full ${colors[status] || 'bg-gray-100 text-gray-600'}`}>{status.replace(/_/g, ' ')}</span>
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FolderKanban size={24} className="text-primary-600" /> Projects
          </h1>
          <p className="text-gray-500 mt-1 text-sm">Manage projects, members, and view project worklogs</p>
        </div>
        {isAdmin && (
          <button onClick={() => setShowCreateForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition text-sm font-medium">
            <Plus size={16} /> New Project
          </button>
        )}
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="text-sm font-semibold mb-4">Create Project</h3>
          <form onSubmit={handleCreateProject} className="space-y-4">
            <input type="text" value={newProject.name} onChange={e => setNewProject({ ...newProject, name: e.target.value })} placeholder="Project Name" required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <textarea value={newProject.description} onChange={e => setNewProject({ ...newProject, description: e.target.value })} placeholder="Description (optional)" rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <div className="flex gap-3">
              <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Create</button>
              <button type="button" onClick={() => setShowCreateForm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Projects List */}
        <div className="lg:col-span-1 space-y-3">
          {projects.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              <FolderKanban size={32} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm text-gray-500">No projects yet</p>
            </div>
          ) : projects.map(p => (
            <div
              key={p.id}
              onClick={() => loadProjectDetail(p.id)}
              className={`bg-white rounded-xl border p-4 cursor-pointer transition hover:shadow-sm ${selectedProject?.id === p.id ? 'border-primary-300 bg-primary-50' : 'border-gray-200'}`}
            >
              <h3 className="font-medium text-gray-900 text-sm">{p.name}</h3>
              <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                <span className="flex items-center gap-1"><Users size={12} /> {p.members_count}</span>
              </div>
              {p.project_managers.length > 0 && <p className="text-xs text-gray-500 mt-1">PM: {p.project_managers.join(', ')}</p>}
            </div>
          ))}
        </div>

        {/* Project Detail */}
        <div className="lg:col-span-3">
          {!selectedProject ? (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
              <p className="text-gray-400">Select a project to view details</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Header */}
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900">{selectedProject.name}</h2>
                    {selectedProject.description && <p className="text-sm text-gray-500 mt-1">{selectedProject.description}</p>}
                  </div>
                  <div className="flex gap-2">
                    {canManageMembers() && (
                      <button onClick={openAddMember} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-primary-50 text-primary-700 rounded-lg hover:bg-primary-100">
                        <UserPlus size={13} /> Add Member
                      </button>
                    )}
                    {isAdmin && (
                      <button onClick={() => handleDeleteProject(selectedProject.id)} className="flex items-center gap-1 px-3 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
                        <Trash2 size={13} /> Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Stats */}
                {projectStats && (
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4 pt-4 border-t border-gray-100">
                    <div className="text-center">
                      <p className="text-lg font-bold text-gray-900">{projectStats.total_tasks}</p>
                      <p className="text-xs text-gray-500">Total Tasks</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-blue-600">{projectStats.total_hours}h</p>
                      <p className="text-xs text-gray-500">Total Hours</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-green-600">{projectStats.week_tasks}</p>
                      <p className="text-xs text-gray-500">This Week</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-amber-600">{projectStats.status.in_progress}</p>
                      <p className="text-xs text-gray-500">In Progress</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-red-500">{projectStats.status.blocked}</p>
                      <p className="text-xs text-gray-500">Blocked</p>
                    </div>
                  </div>
                )}

                {/* View toggle */}
                <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mt-4">
                  <button onClick={() => setView('members')} className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${view === 'members' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
                    <Users size={12} className="inline mr-1" /> Members ({selectedProject.members.length})
                  </button>
                  {canViewWorklogs() && (
                    <button onClick={() => handleShowAllWorklogs()} className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${view === 'worklogs' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
                      <Clock size={12} className="inline mr-1" /> Worklogs
                    </button>
                  )}
                </div>
              </div>

              {/* Members View */}
              {view === 'members' && (
                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <div className="space-y-2">
                    {selectedProject.members.map(m => (
                      <div key={m.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 border border-gray-100">
                        <div className={`flex items-center gap-3 flex-1 ${canManageMembers() ? 'cursor-pointer' : ''}`} onClick={() => canManageMembers() && handleMemberClick(m.employee_id)}>
                          <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-xs font-medium text-primary-700">
                            {m.employee.full_name.split(' ').map(n => n[0]).join('')}
                          </div>
                          <div>
                            <p className={`text-sm font-medium text-gray-900 ${canManageMembers() ? 'hover:text-primary-600' : ''}`}>{m.employee.full_name}</p>
                            <p className="text-xs text-gray-500">{m.employee.designation || m.employee.department} · {m.employee.email}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {m.is_project_manager && (
                            <span className="px-2 py-0.5 text-xs bg-amber-100 text-amber-700 rounded-full">PM</span>
                          )}
                          {canManageMembers() && (
                            <button onClick={() => handleMemberClick(m.employee_id)} className="px-2 py-1 text-xs text-primary-600 hover:bg-primary-50 rounded">View Tasks</button>
                          )}
                          {canManageMembers() && (
                            <button onClick={() => handleRemoveMember(m.employee_id)} className="p-1 text-gray-400 hover:text-red-500"><Trash2 size={13} /></button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Worklogs View */}
              {view === 'worklogs' && (
                <div className="space-y-4">
                  {/* Log Task Button + Filters */}
                  <div className="bg-white rounded-xl border border-gray-200 p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      {/* Log task button for members */}
                      {selectedProject.members.some(m => m.employee_id === user?.id) && (
                        <button
                          onClick={() => setShowLogTask(!showLogTask)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs hover:bg-green-700"
                        >
                          <Plus size={13} /> Log Task
                        </button>
                      )}
                      <div className="h-5 w-px bg-gray-200" />
                      {/* Filters (PM/Admin only) */}
                      {canManageMembers() && (
                        <>
                          <Filter size={14} className="text-gray-400" />
                          <select
                            value={employeeFilter}
                            onChange={(e) => { setEmployeeFilter(e.target.value); setSelectedMemberId(e.target.value) }}
                            className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs"
                          >
                            <option value="">All Members</option>
                            {selectedProject.members.map(m => (
                              <option key={m.employee_id} value={m.employee_id}>{m.employee.full_name}</option>
                            ))}
                          </select>
                        </>
                      )}
                      <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs" />
                      <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs" />
                      <button onClick={() => loadWorklogs(selectedMemberId || undefined)} className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs hover:bg-primary-700">Apply</button>
                      {(employeeFilter || dateFrom || dateTo) && (
                        <button onClick={() => { setEmployeeFilter(''); setSelectedMemberId(''); setDateFrom(''); setDateTo(''); loadWorklogs('') }} className="text-xs text-gray-500 hover:text-gray-700">Clear</button>
                      )}
                      <span className="text-xs text-gray-400 ml-auto">{worklogs.length} tasks</span>
                    </div>
                  </div>

                  {/* Log Task Form */}
                  {showLogTask && (
                    <div className="bg-green-50 rounded-xl border border-green-200 p-4">
                      <h4 className="text-sm font-semibold text-gray-900 mb-3">Log a Task for "{selectedProject.name}"</h4>
                      <form onSubmit={handleLogTask} className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="md:col-span-2">
                            <input type="text" value={newTask.title} onChange={e => setNewTask({ ...newTask, title: e.target.value })} required placeholder="What did you work on?" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                          </div>
                          <div className="md:col-span-2">
                            <textarea value={newTask.description} onChange={e => setNewTask({ ...newTask, description: e.target.value })} placeholder="Details (optional)" rows={2} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm resize-none" />
                          </div>
                          <select value={newTask.category} onChange={e => setNewTask({ ...newTask, category: e.target.value })} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
                            <option value="development">Development</option>
                            <option value="bug_fixing">Bug Fixing</option>
                            <option value="code_review">Code Review</option>
                            <option value="testing">Testing</option>
                            <option value="documentation">Documentation</option>
                            <option value="meeting">Meeting</option>
                            <option value="deployment">Deployment</option>
                            <option value="research">Research</option>
                            <option value="planning">Planning</option>
                            <option value="other">Other</option>
                          </select>
                          <div className="flex gap-3">
                            <input type="number" value={newTask.hours_spent} onChange={e => setNewTask({ ...newTask, hours_spent: e.target.value })} placeholder="Hours" step="0.5" className="w-24 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                            <input type="date" value={newTask.activity_date} onChange={e => setNewTask({ ...newTask, activity_date: e.target.value })} className="px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                          </div>
                        </div>
                        <div className="flex gap-3">
                          <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">Log Task</button>
                          <button type="button" onClick={() => setShowLogTask(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* Worklog Tasks */}
                  {worklogs.length === 0 ? (
                    <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
                      <p className="text-gray-400 text-sm">No tasks logged for this project yet. Click "Log Task" to add one.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {worklogs.map(w => (
                        <div key={w.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                          <div className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs text-gray-400">{w.activity_date}</span>
                                  {canManageMembers() && <span className="text-xs font-medium text-primary-600">{w.employee_name}</span>}
                                  <span className="px-2 py-0.5 text-xs bg-gray-100 rounded capitalize">{w.category.replace(/_/g, ' ')}</span>
                                </div>
                                <h4 className="text-sm font-medium text-gray-900">{w.title}</h4>
                                {w.description && <p className="text-xs text-gray-500 mt-1">{w.description}</p>}
                              </div>
                              <div className="flex items-center gap-2">
                                {w.hours_spent && <span className="text-xs font-medium text-blue-600">{w.hours_spent}h</span>}
                                {w.updates.length > 0 && w.updates[w.updates.length - 1].status && statusBadge(w.updates[w.updates.length - 1].status)}
                                <button
                                  onClick={() => setExpandedTaskId(expandedTaskId === w.id ? null : w.id)}
                                  className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
                                >
                                  {w.updates_count > 0 && <span className="px-1.5 py-0.5 bg-primary-100 text-primary-700 rounded-full text-xs">{w.updates_count}</span>}
                                  {expandedTaskId === w.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Expanded: Updates */}
                          {expandedTaskId === w.id && (
                            <div className="border-t border-gray-100 bg-gray-50 p-4">
                              {w.updates.length > 0 && (
                                <div className="space-y-2 mb-4">
                                  <p className="text-xs font-medium text-gray-600 mb-2">Updates:</p>
                                  {w.updates.map(u => (
                                    <div key={u.id} className="bg-white rounded-lg p-3 border border-gray-100">
                                      <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xs text-gray-400">{new Date(u.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                                        {statusBadge(u.status)}
                                        {u.hours_spent && <span className="text-xs text-blue-600">+{u.hours_spent}h</span>}
                                      </div>
                                      <p className="text-sm text-gray-700">{u.update_text}</p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Add update (only for own tasks) */}
                              {w.employee_id === user?.id && (
                                <div className="border-t border-gray-200 pt-3">
                                  <p className="text-xs font-medium text-gray-600 mb-2">Add Update:</p>
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={updateText}
                                      onChange={e => setUpdateText(e.target.value)}
                                      placeholder="What's the progress?"
                                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                    />
                                    <select value={updateStatus} onChange={e => setUpdateStatus(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-xs">
                                      <option value="">Status</option>
                                      <option value="in_progress">In Progress</option>
                                      <option value="completed">Completed</option>
                                      <option value="blocked">Blocked</option>
                                      <option value="on_hold">On Hold</option>
                                    </select>
                                    <input type="number" value={updateHours} onChange={e => setUpdateHours(e.target.value)} placeholder="Hrs" step="0.5" className="w-16 px-2 py-2 border border-gray-300 rounded-lg text-xs" />
                                    <button onClick={() => handleAddUpdate(w.id)} disabled={!updateText.trim()} className="px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">
                                      <Send size={14} />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add Member Modal */}
      {showAddMember && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add Member</h3>
              <button onClick={() => setShowAddMember(false)} className="p-1 hover:bg-gray-100 rounded"><X size={20} /></button>
            </div>
            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
                <select value={addMemberForm.employee_id} onChange={e => setAddMemberForm({ ...addMemberForm, employee_id: e.target.value })} required className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                  <option value="">Select employee...</option>
                  {employees.filter(e => !selectedProject?.members.some(m => m.employee_id === e.id)).map(e => (
                    <option key={e.id} value={e.id}>{e.full_name} ({e.email})</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={addMemberForm.is_project_manager} onChange={e => setAddMemberForm({ ...addMemberForm, is_project_manager: e.target.checked })} className="rounded" />
                Assign as Project Manager
              </label>
              <div className="flex gap-3">
                <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Add</button>
                <button type="button" onClick={() => setShowAddMember(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Projects

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import {
  Plug, CheckCircle, Circle, Settings, RefreshCw, Lock, Users, Building2,
} from 'lucide-react'

interface SavedExtension {
  id: string
  extension_id: string
  name: string
  status: string
  config_keys: string[]
  connected_by?: string
  last_sync_at?: string
  is_active: boolean
  created_at: string
}

interface TeamMember {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  total_contributions: number
  approved_contributions: number
  pending_contributions: number
  recent_activity?: string
}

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
    manager_name?: string
    total_contributions: number
    approved_contributions: number
    pending_contributions: number
    is_active: boolean
  }[]
}

interface ExtensionDef {
  id: string
  name: string
  description: string
  icon: string
  category: string
  adminOnly: boolean
  features: string[]
  configFields: { key: string; label: string; placeholder: string; type?: string }[]
}

const EXTENSIONS: ExtensionDef[] = [
  {
    id: 'azure_ad',
    name: 'Azure Active Directory',
    description: 'Sync employees from Microsoft Azure AD using Graph API. Imports employee details, hierarchy, and department info. Click Sync to fetch all employees.',
    icon: '🔑',
    category: 'identity',
    adminOnly: true,
    features: ['Auto-import all employees', 'Sync manager hierarchy', 'Department & designation sync', 'Profile photo import', 'Periodic sync support'],
    configFields: [
      { key: 'tenant_id', label: 'Tenant ID', placeholder: 'Azure AD Tenant ID (Directory ID)' },
      { key: 'client_id', label: 'Application (Client) ID', placeholder: 'App Registration Client ID' },
      { key: 'client_secret', label: 'Client Secret', placeholder: 'App Registration Secret', type: 'password' },
    ],
  },
  {
    id: 'servicenow',
    name: 'ServiceNow',
    description: 'Track incidents worked by employees. Auto-generates contribution records from resolved incidents for scoring and analytics.',
    icon: '🎫',
    category: 'itsm',
    adminOnly: true,
    features: ['Incident tracking', 'Auto-contribution mapping', 'Priority-based categorization', 'Resolution time tracking', 'Work notes capture'],
    configFields: [
      { key: 'instance_url', label: 'Instance URL', placeholder: 'https://your-instance.service-now.com' },
      { key: 'username', label: 'API Username', placeholder: 'ServiceNow API user' },
      { key: 'password', label: 'API Password', placeholder: 'Password', type: 'password' },
    ],
  },
  {
    id: 'zoho_people',
    name: 'Zoho People',
    description: 'HR platform for SSO, employee data, attendance, and org hierarchy. Auto-fetches all employee details once connected.',
    icon: '👥',
    category: 'hr',
    adminOnly: true,
    features: ['SSO with @pravaltech.com', 'Auto-fetch employees & managers', 'Attendance sync', 'Department hierarchy'],
    configFields: [
      { key: 'client_id', label: 'Client ID', placeholder: 'Zoho OAuth Client ID' },
      { key: 'client_secret', label: 'Client Secret', placeholder: 'Client Secret', type: 'password' },
      { key: 'org_id', label: 'Organization ID', placeholder: 'Zoho Org ID' },
      { key: 'refresh_token', label: 'Refresh Token', placeholder: 'OAuth Refresh Token', type: 'password' },
    ],
  },
  {
    id: 'jira',
    name: 'Jira',
    description: 'Project tracking. Syncs stories, tasks, bugs, sprint data, and completion metrics.',
    icon: '📋',
    category: 'project',
    adminOnly: true,
    features: ['Task & story sync', 'Bug tracking', 'Sprint velocity', 'Story points'],
    configFields: [
      { key: 'base_url', label: 'Jira URL', placeholder: 'https://your-org.atlassian.net' },
      { key: 'email', label: 'Email', placeholder: 'admin@pravaltech.com' },
      { key: 'api_token', label: 'API Token', placeholder: 'Jira API token', type: 'password' },
    ],
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Source code. Captures commits, PRs, reviews, and branch activity.',
    icon: '🐙',
    category: 'devops',
    adminOnly: false,
    features: ['Commit tracking', 'PR & review count', 'Merge activity', 'Branch stats'],
    configFields: [
      { key: 'token', label: 'Access Token', placeholder: 'ghp_...', type: 'password' },
      { key: 'org', label: 'Organization', placeholder: 'your-org' },
    ],
  },
  {
    id: 'azure_devops',
    name: 'Azure DevOps',
    description: 'Work items, builds, releases, and pipelines.',
    icon: '☁️',
    category: 'devops',
    adminOnly: true,
    features: ['Work items sync', 'Build status', 'Release tracking', 'PR activity'],
    configFields: [
      { key: 'org_url', label: 'Org URL', placeholder: 'https://dev.azure.com/your-org' },
      { key: 'pat', label: 'PAT', placeholder: 'Personal Access Token', type: 'password' },
      { key: 'project', label: 'Project', placeholder: 'Project name' },
    ],
  },
  {
    id: 'ms_teams',
    name: 'Microsoft Teams',
    description: 'Meetings, duration, participants, and collaboration metrics.',
    icon: '💬',
    category: 'communication',
    adminOnly: true,
    features: ['Meeting tracking', 'Duration & participants', 'Channel activity'],
    configFields: [
      { key: 'tenant_id', label: 'Tenant ID', placeholder: 'Azure AD Tenant ID' },
      { key: 'client_id', label: 'Client ID', placeholder: 'App Client ID' },
      { key: 'client_secret', label: 'Client Secret', placeholder: 'Secret', type: 'password' },
    ],
  },
  {
    id: 'outlook',
    name: 'Outlook',
    description: 'Email tracking, follow-ups, and customer communications.',
    icon: '📧',
    category: 'communication',
    adminOnly: true,
    features: ['Important emails', 'Follow-up detection', 'Customer comms'],
    configFields: [
      { key: 'client_id', label: 'Client ID', placeholder: 'Azure AD App ID' },
      { key: 'client_secret', label: 'Secret', placeholder: 'App secret', type: 'password' },
    ],
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Discussions, action items, and team decisions.',
    icon: '💡',
    category: 'communication',
    adminOnly: false,
    features: ['Discussion tracking', 'Action items', 'Team decisions'],
    configFields: [
      { key: 'bot_token', label: 'Bot Token', placeholder: 'xoxb-...', type: 'password' },
      { key: 'workspace', label: 'Workspace', placeholder: 'workspace-name' },
    ],
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar',
    description: 'Meeting time tracking and time allocation analysis.',
    icon: '📅',
    category: 'calendar',
    adminOnly: false,
    features: ['Meeting tracking', 'Time allocation', 'Focus time detection'],
    configFields: [
      { key: 'client_id', label: 'OAuth Client ID', placeholder: 'Google Client ID' },
      { key: 'client_secret', label: 'Secret', placeholder: 'OAuth secret', type: 'password' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI / Gemini / Claude',
    description: 'AI engine for summaries, parsing, achievement detection, and insights. Supports OpenAI, Google Gemini, and Anthropic Claude.',
    icon: '🤖',
    category: 'ai',
    adminOnly: true,
    features: ['NL worklog parsing', 'AI summaries', 'Achievement detection', 'Skill analysis', 'Supports OpenAI, Gemini & Claude'],
    configFields: [
      { key: 'provider', label: 'Provider', placeholder: 'openai, gemini, or claude' },
      { key: 'api_key', label: 'API Key', placeholder: 'Provider API key', type: 'password' },
      { key: 'model', label: 'Model', placeholder: 'gpt-4o-mini / gemini-2.0-flash / claude-sonnet-4-20250514' },
    ],
  },
  {
    id: 'power_bi',
    name: 'Power BI',
    description: 'Executive dashboards and advanced analytics.',
    icon: '📊',
    category: 'ai',
    adminOnly: true,
    features: ['Executive dashboards', 'Custom KPIs', 'Data export'],
    configFields: [
      { key: 'workspace_id', label: 'Workspace ID', placeholder: 'Power BI Workspace' },
      { key: 'client_id', label: 'Client ID', placeholder: 'App ID' },
      { key: 'client_secret', label: 'Secret', placeholder: 'App secret', type: 'password' },
    ],
  },
]

function Extensions() {
  const { user } = useAuthStore()
  const [savedExtensions, setSavedExtensions] = useState<SavedExtension[]>([])
  const [selectedExt, setSelectedExt] = useState<ExtensionDef | null>(null)
  const [configValues, setConfigValues] = useState<Record<string, string>>({})
  const [connecting, setConnecting] = useState(false)
  const [syncing, setSyncing] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'extensions' | 'team' | 'org'>('extensions')
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [orgData, setOrgData] = useState<OrgOverview | null>(null)

  const isAdmin = user?.role === 'admin'
  const isManager = user?.role === 'manager' || user?.role === 'hr' || isAdmin

  useEffect(() => {
    loadSavedExtensions()
  }, [])

  useEffect(() => {
    if (activeTab === 'team' && isManager) loadTeamMembers()
    if (activeTab === 'org' && isAdmin) loadOrgOverview()
  }, [activeTab])

  const loadSavedExtensions = async () => {
    try {
      const res = await api.get<SavedExtension[]>('/extensions/')
      setSavedExtensions(res.data)
    } catch { /* ignore */ }
  }

  const loadTeamMembers = async () => {
    try {
      const res = await api.get<TeamMember[]>('/extensions/team/members')
      setTeamMembers(res.data)
    } catch { toast.error('Failed to load team') }
  }

  const loadOrgOverview = async () => {
    try {
      const res = await api.get<OrgOverview>('/extensions/org/overview')
      setOrgData(res.data)
    } catch { toast.error('Failed to load org data') }
  }

  const getExtStatus = (extId: string): SavedExtension | undefined => {
    return savedExtensions.find((s) => s.extension_id === extId)
  }

  const handleConfigure = async () => {
    if (!selectedExt) return
    setConnecting(true)
    try {
      await api.post('/extensions/configure', {
        extension_id: selectedExt.id,
        name: selectedExt.name,
        config: configValues,
      })
      toast.success(`${selectedExt.name} configured successfully!`)
      // Now connect it
      await api.post(`/extensions/${selectedExt.id}/connect`)
      toast.success(`${selectedExt.name} connected!`)
      loadSavedExtensions()
      setSelectedExt(null)
      setConfigValues({})
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Configuration failed')
    } finally {
      setConnecting(false)
    }
  }

  const handleSync = async (extId: string) => {
    setSyncing(extId)
    try {
      if (extId === 'azure_ad') {
        const res = await api.post('/extensions/azure-ad/sync')
        const data = res.data
        toast.success(
          `Azure AD Sync complete! Imported: ${data.employees_imported}, Updated: ${data.employees_updated}, Deactivated: ${data.employees_deactivated}`
        )
      } else if (extId === 'servicenow') {
        const res = await api.post('/extensions/servicenow/sync')
        const data = res.data
        toast.success(
          `ServiceNow Sync complete! Incidents: ${data.incidents_fetched}, Contributions created: ${data.contributions_created}`
        )
      }
      loadSavedExtensions()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || `Sync failed for ${extId}`)
    } finally {
      setSyncing(null)
    }
  }

  const statusBadge = (extId: string) => {
    const saved = getExtStatus(extId)
    if (!saved) {
      return <span className="flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded-full"><Circle size={10} /> Not Connected</span>
    }
    if (saved.status === 'connected') {
      return <span className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 px-2 py-1 rounded-full"><CheckCircle size={10} /> Connected</span>
    }
    return <span className="flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-1 rounded-full"><Settings size={10} /> Configured</span>
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Plug size={24} className="text-primary-600" />
            Extensions & Organization
          </h1>
          <p className="text-gray-500 mt-1 text-sm">Manage integrations, view team and organization data</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        <button onClick={() => setActiveTab('extensions')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'extensions' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
          <Plug size={14} /> Extensions
        </button>
        {isManager && (
          <button onClick={() => setActiveTab('team')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'team' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
            <Users size={14} /> My Team
          </button>
        )}
        {isAdmin && (
          <button onClick={() => setActiveTab('org')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'org' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
            <Building2 size={14} /> Organization
          </button>
        )}
      </div>

      {/* ─── Extensions Tab ─── */}
      {activeTab === 'extensions' && (
        <>
          <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6 text-sm text-blue-800">
            <p><span className="font-semibold">SSO via Zoho People:</span> Employees authenticate with <code className="bg-blue-100 px-1 rounded">@pravaltech.com</code> email. Employee hierarchy is auto-synced from Zoho once connected.</p>
            <p className="mt-1 text-blue-600 flex items-center gap-1"><Lock size={12} /> Only GitHub can be configured by non-admin users. All other extensions require admin access.</p>
          </div>

          {/* Config Modal */}
          {selectedExt && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6">
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-2xl">{selectedExt.icon}</span>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{selectedExt.name}</h3>
                    <p className="text-sm text-gray-500">Configure & connect</p>
                  </div>
                </div>

                {/* Show existing keys if saved */}
                {(() => {
                  const saved = getExtStatus(selectedExt.id)
                  if (saved && saved.config_keys.length > 0) {
                    return (
                      <div className="mt-3 mb-4 p-3 bg-green-50 border border-green-100 rounded-lg">
                        <p className="text-xs font-medium text-green-700 mb-1">Currently configured keys:</p>
                        <div className="flex flex-wrap gap-1">
                          {saved.config_keys.map((k) => (
                            <span key={k} className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded">{k} ✓</span>
                          ))}
                        </div>
                        {saved.last_sync_at && (
                          <p className="text-xs text-green-600 mt-1">Last synced: {new Date(saved.last_sync_at).toLocaleString()}</p>
                        )}
                      </div>
                    )
                  }
                  return null
                })()}

                <div className="space-y-3 my-4">
                  {selectedExt.configFields.map((field) => (
                    <div key={field.key}>
                      <label className="block text-sm font-medium text-gray-700 mb-1">{field.label}</label>
                      <input
                        type={field.type || 'text'}
                        placeholder={field.placeholder}
                        value={configValues[field.key] || ''}
                        onChange={(e) => setConfigValues({ ...configValues, [field.key]: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-sm"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end gap-3">
                  <button onClick={() => { setSelectedExt(null); setConfigValues({}) }} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                  <button onClick={handleConfigure} disabled={connecting} className="flex items-center gap-2 px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition">
                    {connecting ? <><RefreshCw size={14} className="animate-spin" /> Connecting...</> : <><Plug size={14} /> Save & Connect</>}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Extension Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {EXTENSIONS.map((ext) => {
              const saved = getExtStatus(ext.id)
              return (
                <div key={ext.id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{ext.icon}</span>
                      <div>
                        <h3 className="font-semibold text-gray-900">{ext.name}</h3>
                        <p className="text-xs text-gray-500 capitalize">{ext.category}</p>
                      </div>
                    </div>
                    {statusBadge(ext.id)}
                  </div>

                  <p className="text-sm text-gray-600 mb-3 line-clamp-2">{ext.description}</p>

                  {/* Show configured keys */}
                  {saved && saved.config_keys.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-1">
                      {saved.config_keys.map((k) => (
                        <span key={k} className="px-1.5 py-0.5 bg-gray-100 text-gray-600 text-xs rounded">
                          {k}: •••••
                        </span>
                      ))}
                    </div>
                  )}

                  <ul className="space-y-1 mb-4">
                    {ext.features.slice(0, 3).map((f, i) => (
                      <li key={i} className="text-xs text-gray-600 flex items-start gap-1">
                        <span className="text-green-500">•</span>{f}
                      </li>
                    ))}
                  </ul>

                  {isAdmin || !ext.adminOnly ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedExt(ext)}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-primary-700 bg-primary-50 rounded-lg hover:bg-primary-100 transition"
                      >
                        <Settings size={14} />
                        {saved ? 'Reconfigure' : 'Configure'}
                      </button>
                      {saved && saved.status === 'connected' && (ext.id === 'azure_ad' || ext.id === 'servicenow') && (
                        <button
                          onClick={() => handleSync(ext.id)}
                          disabled={syncing === ext.id}
                          className="flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-green-700 bg-green-50 rounded-lg hover:bg-green-100 transition disabled:opacity-50"
                        >
                          <RefreshCw size={14} className={syncing === ext.id ? 'animate-spin' : ''} />
                          {syncing === ext.id ? 'Syncing...' : 'Sync'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-sm text-gray-400 bg-gray-50 rounded-lg">
                      <Lock size={14} /> Admin only
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* ─── Team Tab (Manager view) ─── */}
      {activeTab === 'team' && isManager && (
        <div>
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Team Members</h2>
          {teamMembers.length === 0 ? (
            <p className="text-gray-400 text-center py-8">No direct reports found.</p>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                    <th className="px-5 py-3 text-center text-xs font-medium text-gray-500 uppercase">Total</th>
                    <th className="px-5 py-3 text-center text-xs font-medium text-gray-500 uppercase">Approved</th>
                    <th className="px-5 py-3 text-center text-xs font-medium text-gray-500 uppercase">Pending</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Recent Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {teamMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <Link to={`/employee/${m.id}/dashboard`} className="text-sm font-medium text-primary-700 hover:text-primary-900 hover:underline">{m.full_name}</Link>
                        <p className="text-xs text-gray-500">{m.email}</p>
                      </td>
                      <td className="px-5 py-3 text-sm text-gray-600">{m.designation}</td>
                      <td className="px-5 py-3 text-center text-sm font-medium">{m.total_contributions}</td>
                      <td className="px-5 py-3 text-center text-sm text-green-600 font-medium">{m.approved_contributions}</td>
                      <td className="px-5 py-3 text-center text-sm text-yellow-600 font-medium">{m.pending_contributions}</td>
                      <td className="px-5 py-3 text-xs text-gray-500 max-w-[200px] truncate">{m.recent_activity || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Org Tab (Admin only) ─── */}
      {activeTab === 'org' && isAdmin && orgData && (
        <div className="space-y-6">
          {/* Org Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs text-gray-500">Total Employees</p>
              <p className="text-2xl font-bold text-gray-900">{orgData.total_employees}</p>
            </div>
            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs text-gray-500">Total Contributions</p>
              <p className="text-2xl font-bold text-gray-900">{orgData.total_contributions}</p>
            </div>
            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs text-gray-500">Approved</p>
              <p className="text-2xl font-bold text-green-600">{orgData.approved_contributions}</p>
            </div>
            <div className="bg-white rounded-xl border p-5">
              <p className="text-xs text-gray-500">Pending</p>
              <p className="text-2xl font-bold text-yellow-600">{orgData.pending_contributions}</p>
            </div>
          </div>

          {/* Departments */}
          <div className="bg-white rounded-xl border p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Departments</h3>
            <div className="flex flex-wrap gap-3">
              {orgData.departments.map((d) => (
                <div key={d.name} className="px-4 py-2 bg-gray-50 rounded-lg border">
                  <p className="text-sm font-medium text-gray-900">{d.name}</p>
                  <p className="text-xs text-gray-500">{d.count} employees</p>
                </div>
              ))}
            </div>
          </div>

          {/* All Employees Table */}
          <div className="bg-white rounded-xl border overflow-hidden">
            <div className="px-5 py-3 border-b bg-gray-50">
              <h3 className="text-sm font-semibold text-gray-900">All Employees</h3>
            </div>
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Manager</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Contributions</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Approved</th>
                  <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orgData.employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link to={`/employee/${emp.id}/dashboard`} className="text-sm font-medium text-primary-700 hover:text-primary-900 hover:underline">{emp.full_name}</Link>
                      <p className="text-xs text-gray-400">{emp.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs rounded-full capitalize ${
                        emp.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                        emp.role === 'manager' ? 'bg-blue-100 text-blue-700' :
                        emp.role === 'hr' ? 'bg-pink-100 text-pink-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>{emp.role}</span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{emp.department || '-'}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{emp.manager_name || '-'}</td>
                    <td className="px-4 py-3 text-center text-sm font-medium">{emp.total_contributions}</td>
                    <td className="px-4 py-3 text-center text-sm text-green-600">{emp.approved_contributions}</td>
                    <td className="px-4 py-3 text-center text-sm text-yellow-600">{emp.pending_contributions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default Extensions

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import { Trophy, Settings, Plus, Trash2, TrendingUp, Search, Users } from 'lucide-react'

interface Criteria {
  id: string
  name: string
  description?: string
  weightage: number
  category_key: string
  category_keys?: string[]
  designation?: string
  sort_order: number
  is_active: boolean
}

interface KRA {
  id: string
  designation: string
  kra_name: string
  weightage: number
  category_keys?: string[]
  description?: string
  sort_order: number
  is_active: boolean
}

interface EmployeeScore {
  employee_id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  total_score: number
  performance_band: string
  breakdown: { criteria: string; category_key: string; weightage: number; raw_count: number; score: number; categories?: string[] }[]
  peer_rank?: number
  peer_total?: number
  contribution_percentage?: number
}

interface OrgScores {
  criteria: Criteria[]
  scores: EmployeeScore[]
  high_performers: number
  mid_performers: number
  low_performers: number
}

interface DesignationsData {
  configured: string[]
  all_employee_designations: string[]
}

const CATEGORY_OPTIONS = [
  { key: 'project_contribution', label: 'Project Contributions' },
  { key: 'org_contribution', label: 'Organization Contributions (CoE, Hackathon, Events)' },
  { key: 'certification', label: 'Certifications' },
  { key: 'peer_appreciation', label: 'Peer Appreciations Received' },
  { key: 'client_appreciation', label: 'Client Appreciation' },
  { key: 'innovation', label: 'Innovation' },
  { key: 'leadership', label: 'Leadership & Mentoring' },
  { key: 'hackathon', label: 'Hackathon Participation' },
  { key: 'training', label: 'Training Conducted' },
  { key: 'volunteer', label: 'Volunteer Activities' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'process_improvement', label: 'Process Improvement' },
  { key: 'award', label: 'Awards' },
]

const CONTRIBUTION_CATEGORIES = [
  'project_delivery', 'bug_fix', 'code_review', 'mentoring', 'innovation',
  'process_improvement', 'documentation', 'leadership', 'client_engagement',
  'certification', 'coe', 'hackathon', 'training_conducted', 'volunteer_activity',
  'event', 'award', 'client_appreciation', 'peer_appreciation', 'other',
]

function Scoring() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const isManager = user?.role === 'manager' || user?.role === 'hr'

  const [activeTab, setActiveTab] = useState<'scores' | 'criteria' | 'kras' | 'logic'>('scores')
  const [criteria, setCriteria] = useState<Criteria[]>([])
  const [scores, setScores] = useState<EmployeeScore[]>([])
  const [orgData, setOrgData] = useState<OrgScores | null>(null)
  const [myScore, setMyScore] = useState<EmployeeScore | null>(null)
  const [loadingScores, setLoadingScores] = useState(true)

  // KRA state
  const [kras, setKras] = useState<KRA[]>([])
  const [designations, setDesignations] = useState<DesignationsData | null>(null)
  const [selectedDesignation, setSelectedDesignation] = useState<string>('')
  const [showKraForm, setShowKraForm] = useState(false)
  const [kraForm, setKraForm] = useState({ designation: '', kra_name: '', weightage: 0, category_keys: [] as string[], description: '' })

  // Filters
  const [nameFilter, setNameFilter] = useState('')
  const [deptFilter, setDeptFilter] = useState('')

  // Add criteria form
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', weightage: 0, category_key: '', sort_order: 0 })

  useEffect(() => {
    loadCriteria()
    loadScores()
    if (isAdmin) {
      loadKras()
      loadDesignations()
    }
  }, [])

  useEffect(() => {
    if (selectedDesignation) {
      loadKras(selectedDesignation)
    } else {
      loadKras()
    }
  }, [selectedDesignation])

  const loadCriteria = async () => {
    try {
      const res = await api.get<Criteria[]>('/scoring/criteria')
      setCriteria(res.data)
    } catch { /* ignore */ }
  }

  const loadKras = async (designation?: string) => {
    try {
      const params = designation ? `?designation=${encodeURIComponent(designation)}` : ''
      const res = await api.get<KRA[]>(`/scoring/kras${params}`)
      setKras(res.data)
    } catch { /* ignore */ }
  }

  const loadDesignations = async () => {
    try {
      const res = await api.get<DesignationsData>('/scoring/kras/designations')
      setDesignations(res.data)
    } catch { /* ignore */ }
  }

  const loadScores = async () => {
    setLoadingScores(true)
    try {
      if (isAdmin) {
        const res = await api.get<OrgScores>('/scoring/org')
        setOrgData(res.data)
        setScores(res.data.scores)
      } else if (isManager) {
        const res = await api.get<EmployeeScore[]>('/scoring/team')
        setScores(res.data)
      }
      if (!isAdmin && user?.id) {
        const res = await api.get<EmployeeScore>(`/scoring/employee/${user.id}`)
        setMyScore(res.data)
      }
    } catch { /* ignore */ }
    finally { setLoadingScores(false) }
  }

  const handleAddCriteria = async () => {
    if (!form.name || !form.category_key || form.weightage <= 0) {
      toast.error('Fill all fields')
      return
    }
    try {
      await api.post('/scoring/criteria', form)
      toast.success('Criteria added')
      setShowForm(false)
      setForm({ name: '', description: '', weightage: 0, category_key: '', sort_order: 0 })
      loadCriteria()
      loadScores()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed')
    }
  }

  const handleDeleteCriteria = async (id: string) => {
    try {
      await api.delete(`/scoring/criteria/${id}`)
      toast.success('Removed')
      loadCriteria()
      loadScores()
    } catch { toast.error('Failed') }
  }

  const handleAddKra = async () => {
    if (!kraForm.designation || !kraForm.kra_name || kraForm.weightage <= 0) {
      toast.error('Fill designation, KRA name, and weightage')
      return
    }
    try {
      await api.post('/scoring/kras', kraForm)
      toast.success('KRA added')
      setShowKraForm(false)
      setKraForm({ designation: '', kra_name: '', weightage: 0, category_keys: [], description: '' })
      loadKras(selectedDesignation)
      loadDesignations()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed')
    }
  }

  const handleDeleteKra = async (id: string) => {
    try {
      await api.delete(`/scoring/kras/${id}`)
      toast.success('KRA removed')
      loadKras(selectedDesignation)
    } catch { toast.error('Failed') }
  }

  const handleSeedDefaults = async () => {
    try {
      const res = await api.post('/scoring/kras/seed-defaults')
      toast.success(`Seeded ${res.data.created} KRA entries`)
      loadKras(selectedDesignation)
      loadDesignations()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to seed')
    }
  }

  const bandBadge = (band: string) => {
    const styles: Record<string, string> = {
      high: 'bg-green-100 text-green-700',
      mid: 'bg-yellow-100 text-yellow-700',
      low: 'bg-red-100 text-red-700',
    }
    const labels: Record<string, string> = { high: 'High Performer', mid: 'Mid Performer', low: 'Needs Improvement' }
    return <span className={`px-2 py-1 text-xs font-medium rounded-full ${styles[band] || 'bg-gray-100'}`}>{labels[band] || band}</span>
  }

  const scoreBg = (score: number) => {
    if (score >= 70) return 'from-green-500 to-emerald-600'
    if (score >= 40) return 'from-yellow-500 to-amber-600'
    return 'from-red-400 to-red-500'
  }

  const totalWeightage = criteria.reduce((sum, c) => sum + c.weightage, 0)

  const filteredScores = scores.filter((s) => {
    const nameMatch = !nameFilter || s.full_name.toLowerCase().includes(nameFilter.toLowerCase())
    const deptMatch = !deptFilter || s.department === deptFilter
    return nameMatch && deptMatch
  })

  const filteredHigh = filteredScores.filter((s) => s.performance_band === 'high').length
  const filteredMid = filteredScores.filter((s) => s.performance_band === 'mid').length
  const filteredLow = filteredScores.filter((s) => s.performance_band === 'low').length
  const filteredAvg = filteredScores.length > 0
    ? Math.round(filteredScores.reduce((sum, s) => sum + s.total_score, 0) / filteredScores.length * 10) / 10
    : 0

  const departments = [...new Set(scores.map((s) => s.department).filter(Boolean))] as string[]

  // Group KRAs by designation for display
  const krasByDesignation: Record<string, KRA[]> = {}
  kras.forEach((k) => {
    if (!krasByDesignation[k.designation]) krasByDesignation[k.designation] = []
    krasByDesignation[k.designation].push(k)
  })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Trophy size={24} className="text-amber-500" /> Appraisal Scoring
          </h1>
          <p className="text-gray-500 mt-1 text-sm">AI-powered performance scoring based on configured criteria</p>
        </div>
      </div>

      {/* Admin: Org Score Overview */}
      {isAdmin && orgData && (
        <div className="bg-gradient-to-r from-indigo-600 to-purple-700 rounded-xl p-6 mb-6 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-white/80 text-sm">Organization Average Score</p>
              <p className="text-4xl font-bold mt-1">{filteredAvg}</p>
              <p className="text-white/70 text-sm mt-1">/100 · {filteredScores.length} employees</p>
            </div>
            <div className="grid grid-cols-3 gap-6 text-center">
              <div>
                <p className="text-2xl font-bold">{filteredHigh}</p>
                <p className="text-xs text-white/70">High</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{filteredMid}</p>
                <p className="text-xs text-white/70">Mid</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{filteredLow}</p>
                <p className="text-xs text-white/70">Low</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Non-admin: My Score */}
      {!isAdmin && myScore && (
        <>
          <div className={`bg-gradient-to-r ${scoreBg(myScore.total_score)} rounded-xl p-6 mb-4 text-white`}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-white/80 text-sm">Your Appraisal Score</p>
                <p className="text-4xl font-bold mt-1">{myScore.total_score}</p>
                <p className="text-white/70 text-sm mt-1">/100 · {myScore.performance_band === 'high' ? 'High Performer' : myScore.performance_band === 'mid' ? 'Mid Performer' : 'Needs Improvement'}</p>
              </div>
              <div className="text-right">
                {myScore.breakdown.slice(0, 3).map((b, i) => (
                  <p key={i} className="text-xs text-white/70">{b.criteria}: {b.score}</p>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Score Breakdown</h3>
            <div className="space-y-3">
              {myScore.breakdown.map((b, i) => (
                <div key={i}>
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-medium text-gray-700">{b.criteria}</p>
                    <span className="text-sm font-bold text-gray-900">{b.score} <span className="text-xs text-gray-400 font-normal">/ {b.weightage}</span></span>
                  </div>
                  <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.weightage > 0 && (b.score / b.weightage) >= 0.7 ? 'bg-green-500' :
                        b.weightage > 0 && (b.score / b.weightage) >= 0.4 ? 'bg-yellow-500' : 'bg-red-400'
                      }`}
                      style={{ width: `${b.weightage > 0 ? Math.min((b.score / b.weightage) * 100, 100) : 0}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {b.raw_count} contribution{b.raw_count !== 1 ? 's' : ''} · Weightage: {b.weightage}%
                  </p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        <button onClick={() => setActiveTab('scores')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'scores' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
          <TrendingUp size={14} /> {isAdmin ? 'Org Scores' : 'Team Scores'}
        </button>
        {isAdmin && (
          <>
            <button onClick={() => setActiveTab('kras')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'kras' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
              <Users size={14} /> Designation KRAs
            </button>
            <button onClick={() => setActiveTab('criteria')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'criteria' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
              <Settings size={14} /> Generic Criteria
            </button>
            <button onClick={() => setActiveTab('logic')} className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition ${activeTab === 'logic' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-500'}`}>
              <Settings size={14} /> Scoring Logic
            </button>
          </>
        )}
      </div>

      {/* ─── Scores Tab ─── */}
      {activeTab === 'scores' && loadingScores && (
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-gray-500">Calculating scores...</p>
          </div>
        </div>
      )}
      {activeTab === 'scores' && !loadingScores && (
        <div>
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="relative flex-1 max-w-xs">
              <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
              <input type="text" value={nameFilter} onChange={(e) => setNameFilter(e.target.value)} placeholder="Search by name..." className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none" />
            </div>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
              <option value="">All Departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <span className="text-sm text-gray-500">{filteredScores.length} results</span>
          </div>

          {filteredScores.length === 0 ? (
            <div className="bg-white rounded-xl border p-12 text-center">
              <p className="text-gray-400">{scores.length === 0 ? 'Configure KRAs or criteria first.' : 'No results match the filters.'}</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Rank</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                    <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase">Department</th>
                    <th className="px-5 py-3 text-center text-xs font-medium text-gray-500 uppercase">Score</th>
                    <th className="px-5 py-3 text-center text-xs font-medium text-gray-500 uppercase">Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredScores.map((s, i) => (
                    <tr key={s.employee_id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm font-medium text-gray-400">#{i + 1}</td>
                      <td className="px-5 py-3">
                        <Link to={`/employee/${s.employee_id}/dashboard`} className="text-sm font-medium text-primary-700 hover:underline">{s.full_name}</Link>
                        <p className="text-xs text-gray-400">{s.designation}</p>
                      </td>
                      <td className="px-5 py-3 text-sm text-gray-600">{s.department}</td>
                      <td className="px-5 py-3 text-center">
                        <span className="text-lg font-bold text-gray-900">{s.total_score}</span>
                        <span className="text-xs text-gray-400">/100</span>
                      </td>
                      <td className="px-5 py-3 text-center">{bandBadge(s.performance_band)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ─── Designation KRAs Tab (Admin) ─── */}
      {activeTab === 'kras' && isAdmin && (
        <div>
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <select
                value={selectedDesignation}
                onChange={(e) => setSelectedDesignation(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="">All Designations</option>
                {designations?.configured.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <span className="text-sm text-gray-500">{kras.length} KRAs configured</span>
            </div>
            <div className="flex gap-2">
              <button onClick={handleSeedDefaults} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">
                Seed Defaults
              </button>
              <button onClick={() => setShowKraForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium">
                <Plus size={14} /> Add KRA
              </button>
            </div>
          </div>

          {/* Add KRA Form */}
          {showKraForm && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
              <h3 className="font-semibold text-gray-900 mb-4">Add KRA for Designation</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Designation *</label>
                  <input type="text" value={kraForm.designation} onChange={(e) => setKraForm({ ...kraForm, designation: e.target.value })} placeholder="e.g., Senior Software Engineer" className="w-full px-3 py-2 border rounded-lg text-sm" list="designation-list" />
                  <datalist id="designation-list">
                    {designations?.all_employee_designations.map((d) => <option key={d} value={d} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">KRA Name *</label>
                  <input type="text" value={kraForm.kra_name} onChange={(e) => setKraForm({ ...kraForm, kra_name: e.target.value })} placeholder="e.g., Project Contribution / Primary Responsibilities" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Weightage (%) *</label>
                  <input type="number" min={1} max={100} value={kraForm.weightage || ''} onChange={(e) => setKraForm({ ...kraForm, weightage: Number(e.target.value) })} placeholder="e.g., 60" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <input type="text" value={kraForm.description} onChange={(e) => setKraForm({ ...kraForm, description: e.target.value })} placeholder="Optional" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mapped Categories</label>
                  <div className="flex flex-wrap gap-2">
                    {CONTRIBUTION_CATEGORIES.map((cat) => (
                      <label key={cat} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={kraForm.category_keys.includes(cat)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setKraForm({ ...kraForm, category_keys: [...kraForm.category_keys, cat] })
                            } else {
                              setKraForm({ ...kraForm, category_keys: kraForm.category_keys.filter(c => c !== cat) })
                            }
                          }}
                          className="rounded border-gray-300"
                        />
                        <span className="capitalize">{cat.replace(/_/g, ' ')}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={handleAddKra} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Save KRA</button>
                <button onClick={() => setShowKraForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
              </div>
            </div>
          )}

          {/* KRA List grouped by designation */}
          {Object.keys(krasByDesignation).length === 0 ? (
            <div className="bg-white rounded-xl border p-8 text-center text-gray-400">
              No KRAs configured. Click "Seed Defaults" to load the standard weightage table, or add manually.
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(krasByDesignation).map(([designation, designationKras]) => {
                const totalWeight = designationKras.reduce((sum, k) => sum + k.weightage, 0)
                return (
                  <div key={designation} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="px-5 py-3 bg-gray-50 border-b flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900">{designation}</h3>
                        <p className="text-xs text-gray-500">
                          Total Weightage: <span className={`font-bold ${totalWeight === 100 ? 'text-green-600' : 'text-red-600'}`}>{totalWeight}%</span>
                        </p>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-100">
                      {designationKras.map((kra) => (
                        <div key={kra.id} className="px-5 py-3 flex items-center justify-between">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900">{kra.kra_name}</p>
                            {kra.category_keys && kra.category_keys.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {kra.category_keys.map((cat) => (
                                  <span key={cat} className="px-1.5 py-0.5 text-xs bg-blue-50 text-blue-700 rounded capitalize">
                                    {cat.replace(/_/g, ' ')}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-lg font-bold text-primary-700">{kra.weightage}%</span>
                            <button onClick={() => handleDeleteKra(kra.id)} className="p-1 text-gray-400 hover:text-red-500 transition">
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── Generic Criteria Config Tab (Admin) ─── */}
      {activeTab === 'criteria' && isAdmin && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm text-gray-600">
                Generic criteria (used when no designation-specific KRAs exist).
                Total weightage: <span className={`font-bold ${totalWeightage === 100 ? 'text-green-600' : 'text-red-600'}`}>{totalWeightage}%</span> / 100%
              </p>
            </div>
            <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm font-medium">
              <Plus size={14} /> Add Criteria
            </button>
          </div>

          {showForm && (
            <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
              <h3 className="font-semibold text-gray-900 mb-4">Add Appraisal Criteria</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Project Contributions" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select value={form.category_key} onChange={(e) => setForm({ ...form, category_key: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm">
                    <option value="">Select...</option>
                    {CATEGORY_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Weightage (%)</label>
                  <input type="number" min={1} max={100} value={form.weightage || ''} onChange={(e) => setForm({ ...form, weightage: Number(e.target.value) })} placeholder="e.g., 30" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional" className="w-full px-3 py-2 border rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={handleAddCriteria} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm">Save</button>
                <button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {criteria.length === 0 ? (
              <div className="bg-white rounded-xl border p-8 text-center text-gray-400">
                No generic criteria configured. Designation-based KRAs take priority when available.
              </div>
            ) : (
              criteria.map((c) => (
                <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{c.name}</p>
                    <p className="text-xs text-gray-500">{c.description || c.category_key}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-lg font-bold text-primary-700">{c.weightage}%</span>
                    <button onClick={() => handleDeleteCriteria(c.id)} className="p-1 text-gray-400 hover:text-red-500 transition">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ─── Scoring Logic Tab (Admin) ─── */}
      {activeTab === 'logic' && isAdmin && (
        <ScoringLogicPanel onSave={() => { loadScores(); setActiveTab('scores') }} />
      )}
    </div>
  )
}


function ScoringLogicPanel({ onSave }: { onSave: () => void }) {
  const [config, setConfig] = useState<any>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadConfig() }, [])

  const loadConfig = async () => {
    try {
      const res = await api.get('/scoring/config')
      setConfig(res.data)
    } catch {
      // Use defaults if endpoint doesn't exist yet
      setConfig({
        scoring_method: 'kra_multi_factor',
        time_decay: { recent_90d: 1.0, mid_180d: 0.7, old_365d: 0.4 },
        performance_bands: { high: 70, mid: 40 },
        normalization: 'sigmoid',
        max_score: 100,
        factors: {
          impact_weighted_contributions: true,
          time_decay: true,
          category_diversity_bonus: true,
          consistency_factor: true,
        },
      })
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.put('/scoring/config', config)
      toast.success('Configuration saved! Switching to Scores to show updated results...')
      onSave() // Reload scores and switch tab
    } catch {
      toast.error('Failed to save config')
    } finally {
      setSaving(false)
    }
  }

  if (!config) return <div className="text-center py-8 text-gray-400">Loading...</div>

  return (
    <div className="space-y-6">
      {/* Scoring Method Explanation */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Current Scoring Algorithm</h3>
        <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 text-sm text-blue-800 mb-4">
          <p className="font-medium mb-2">Multi-Factor KRA Scoring (Active)</p>
          <p className="text-blue-700 text-xs leading-relaxed">
            Each employee's score is calculated per designation-specific KRA (Key Result Area). 
            Within each KRA, the system evaluates: impact-weighted contributions, time decay on recency, 
            category diversity bonus, and monthly consistency. Final score is normalized using a sigmoid curve to 0-100.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-gray-200 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">Performance Bands</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">High Performer (≥)</span>
                <input type="number" value={config.performance_bands.high} onChange={e => setConfig({ ...config, performance_bands: { ...config.performance_bands, high: Number(e.target.value) } })} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Mid Performer (≥)</span>
                <input type="number" value={config.performance_bands.mid} onChange={e => setConfig({ ...config, performance_bands: { ...config.performance_bands, mid: Number(e.target.value) } })} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
              </div>
              <p className="text-xs text-gray-400 mt-1">Below mid threshold = Needs Improvement</p>
            </div>
          </div>

          <div className="border border-gray-200 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-gray-700 mb-2 uppercase tracking-wide">Time Decay Multipliers</h4>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Recent (0-90 days)</span>
                <input type="number" step="0.1" value={config.time_decay.recent_90d} onChange={e => setConfig({ ...config, time_decay: { ...config.time_decay, recent_90d: Number(e.target.value) } })} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Mid (91-180 days)</span>
                <input type="number" step="0.1" value={config.time_decay.mid_180d} onChange={e => setConfig({ ...config, time_decay: { ...config.time_decay, mid_180d: Number(e.target.value) } })} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">Old (181-365 days)</span>
                <input type="number" step="0.1" value={config.time_decay.old_365d} onChange={e => setConfig({ ...config, time_decay: { ...config.time_decay, old_365d: Number(e.target.value) } })} className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scoring Factors Toggle */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Scoring Factors</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(config.factors).map(([key, enabled]) => (
            <label key={key} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50">
              <div>
                <p className="text-sm font-medium text-gray-900 capitalize">{key.replace(/_/g, ' ')}</p>
                <p className="text-xs text-gray-500">
                  {key === 'impact_weighted_contributions' && 'Uses impact_score (1-10) instead of just counting items'}
                  {key === 'time_decay' && 'Recent contributions score higher than older ones'}
                  {key === 'category_diversity_bonus' && 'Bonus for breadth across multiple categories within a KRA'}
                  {key === 'consistency_factor' && 'Rewards steady monthly contributions over bursts'}
                </p>
              </div>
              <input type="checkbox" checked={enabled as boolean} onChange={e => setConfig({ ...config, factors: { ...config.factors, [key]: e.target.checked } })} className="w-4 h-4 text-primary-600 rounded" />
            </label>
          ))}
        </div>
      </div>

      {/* How Scores are Calculated - Step by Step */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Score Calculation Steps</h3>
        <ol className="space-y-3 text-sm text-gray-700">
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">1</span>
            <div><span className="font-medium">Fetch approved contributions</span> — Last 12 months, grouped by KRA category.</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">2</span>
            <div><span className="font-medium">Apply impact weighting</span> — Each contribution multiplied by its impact_score (default 5/10 if not set).</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">3</span>
            <div><span className="font-medium">Time decay</span> — Recent ({config.time_decay.recent_90d}x), Mid ({config.time_decay.mid_180d}x), Old ({config.time_decay.old_365d}x).</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">4</span>
            <div><span className="font-medium">Category diversity</span> — Bonus points for covering multiple categories within a KRA.</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">5</span>
            <div><span className="font-medium">Consistency factor</span> — Higher score for steady monthly contributions vs bursts.</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">6</span>
            <div><span className="font-medium">Normalize</span> — Sigmoid curve maps raw score to 0-{config.max_score} per KRA, weighted by KRA weightage.</div>
          </li>
          <li className="flex gap-3">
            <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-xs font-bold">7</span>
            <div><span className="font-medium">Band assignment</span> — ≥{config.performance_bands.high} = High, ≥{config.performance_bands.mid} = Mid, below = Needs Improvement.</div>
          </li>
        </ol>
      </div>

      {/* Data Sources */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-3">Data Sources for Scoring</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 bg-green-50 border border-green-100 rounded-lg">
            <p className="text-xs font-medium text-green-800">Contributions (Approved)</p>
            <p className="text-xs text-green-600 mt-1">Project delivery, bug fixes, code reviews, mentoring, innovations, certifications, events</p>
          </div>
          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg">
            <p className="text-xs font-medium text-blue-800">Project Worklogs</p>
            <p className="text-xs text-blue-600 mt-1">Task hours, project updates, task completions, categories of work logged</p>
          </div>
          <div className="p-3 bg-purple-50 border border-purple-100 rounded-lg">
            <p className="text-xs font-medium text-purple-800">Appreciations & Goals</p>
            <p className="text-xs text-purple-600 mt-1">Peer appreciations received, goal completion rate, certifications earned</p>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} disabled={saving} className="px-6 py-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 text-sm font-medium">
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>
    </div>
  )
}

export default Scoring

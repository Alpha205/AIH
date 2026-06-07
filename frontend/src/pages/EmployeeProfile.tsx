import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import api from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import {
  ArrowLeft, Mail, Building2, Briefcase, Heart, BarChart3,
  Edit2, Save, X, Phone, MapPin, Calendar, Droplet, Link as LinkIcon,
  Github, AlertCircle, Sparkles,
} from 'lucide-react'

interface FullProfile {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  role: string
  manager_name?: string
  phone?: string
  birthday?: string
  blood_group?: string
  bio?: string
  location?: string
  linkedin_url?: string
  github_url?: string
  profile_pic_url?: string
  emergency_contact?: string
  joining_date?: string
  skills: string[]
  created_at: string
}

interface PublicProfile {
  id: string
  full_name: string
  email: string
  department?: string
  designation?: string
  role: string
  manager_name?: string
  appreciations_received: { from_name: string; message: string; tags: string[]; created_at: string }[]
  skills: string[]
  can_view_dashboard: boolean
}

const APPRECIATION_TAGS = ['Teamwork', 'Leadership', 'Innovation', 'Helpfulness', 'Technical Excellence', 'Client Focus', 'Mentoring']
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

function EmployeeProfile() {
  const { employeeId } = useParams<{ employeeId: string }>()
  const { user } = useAuthStore()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<FullProfile | null>(null)
  const [publicProfile, setPublicProfile] = useState<PublicProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editForm, setEditForm] = useState<Partial<FullProfile>>({})
  const [saving, setSaving] = useState(false)
  const [newSkill, setNewSkill] = useState('')

  // Appreciation form
  const [showAppForm, setShowAppForm] = useState(false)
  const [appMessage, setAppMessage] = useState('')
  const [appTags, setAppTags] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  const isSelf = user?.id === employeeId || (!employeeId && true)

  useEffect(() => {
    if (employeeId) {
      loadProfile()
    }
  }, [employeeId])

  const loadProfile = async () => {
    setLoading(true)
    try {
      // Load full profile
      const res = await api.get<FullProfile>(`/employees/${employeeId}/full-profile`)
      setProfile(res.data)
      setEditForm(res.data)

      // Also load public profile for appreciations
      const pubRes = await api.get<PublicProfile>(`/employees/${employeeId}/profile`)
      setPublicProfile(pubRes.data)
    } catch {
      toast.error('Failed to load profile')
      navigate(-1)
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await api.put<FullProfile>('/employees/me/profile', {
        full_name: editForm.full_name,
        phone: editForm.phone,
        birthday: editForm.birthday,
        blood_group: editForm.blood_group,
        bio: editForm.bio,
        location: editForm.location,
        linkedin_url: editForm.linkedin_url,
        github_url: editForm.github_url,
        profile_pic_url: editForm.profile_pic_url,
        emergency_contact: editForm.emergency_contact,
        joining_date: editForm.joining_date,
      })
      setProfile(res.data)
      setEditing(false)
      toast.success('Profile updated!')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  const addSkill = async () => {
    if (!newSkill.trim()) return
    try {
      const res = await api.post<{ skills: string[] }>(`/employees/me/skills/add?skill=${encodeURIComponent(newSkill.trim())}`)
      setProfile(prev => prev ? { ...prev, skills: res.data.skills } : prev)
      setNewSkill('')
    } catch { /* ignore */ }
  }

  const removeSkill = async (skill: string) => {
    try {
      const res = await api.delete<{ skills: string[] }>(`/employees/me/skills/remove?skill=${encodeURIComponent(skill)}`)
      setProfile(prev => prev ? { ...prev, skills: res.data.skills } : prev)
    } catch { /* ignore */ }
  }

  const handleAppreciate = async () => {
    if (!appMessage.trim() || !employeeId) return
    setSubmitting(true)
    try {
      await api.post('/organization/appreciations', {
        to_employee_id: employeeId,
        message: appMessage,
        tags: appTags.length > 0 ? appTags : null,
      })
      toast.success('Appreciation posted! 🎉')
      setShowAppForm(false)
      setAppMessage('')
      setAppTags([])
      loadProfile()
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to post')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <div className="flex items-center justify-center h-64 text-gray-400">Loading...</div>
  if (!profile) return null

  const initials = profile.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="max-w-4xl mx-auto">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4">
        <ArrowLeft size={16} /> Back
      </button>

      {/* Profile Header Card */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6">
        {/* Banner */}
        <div className="h-24 bg-gradient-to-r from-primary-500 to-indigo-600" />

        <div className="px-8 pb-6 -mt-12">
          <div className="flex items-end gap-5">
            {/* Avatar */}
            {profile.profile_pic_url ? (
              <img src={profile.profile_pic_url} alt={profile.full_name} className="w-24 h-24 rounded-full border-4 border-white shadow-lg object-cover" />
            ) : (
              <div className="w-24 h-24 rounded-full border-4 border-white shadow-lg bg-primary-100 flex items-center justify-center">
                <span className="text-2xl font-bold text-primary-600">{initials}</span>
              </div>
            )}
            <div className="flex-1 pt-14">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-bold text-gray-900">{profile.full_name}</h1>
                  <p className="text-sm text-gray-500">{profile.designation} · {profile.department}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 text-xs font-medium rounded-full capitalize ${
                    profile.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                    profile.role === 'manager' ? 'bg-blue-100 text-blue-700' :
                    profile.role === 'hr' ? 'bg-pink-100 text-pink-700' :
                    'bg-gray-100 text-gray-700'
                  }`}>{profile.role}</span>
                  {isSelf && !editing && (
                    <button onClick={() => setEditing(true)} className="flex items-center gap-1 px-3 py-1.5 text-sm text-primary-600 border border-primary-200 rounded-lg hover:bg-primary-50 transition">
                      <Edit2 size={13} /> Edit Profile
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bio */}
          {!editing && profile.bio && (
            <p className="text-sm text-gray-600 mt-4 leading-relaxed">{profile.bio}</p>
          )}
        </div>
      </div>

      {/* Edit Form */}
      {editing && isSelf && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Edit Profile</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Full Name</label>
              <input type="text" value={editForm.full_name || ''} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
              <input type="tel" value={editForm.phone || ''} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} placeholder="+91 98765 43210" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Birthday</label>
              <input type="date" value={editForm.birthday || ''} onChange={(e) => setEditForm({ ...editForm, birthday: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Blood Group</label>
              <select value={editForm.blood_group || ''} onChange={(e) => setEditForm({ ...editForm, blood_group: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="">Select...</option>
                {BLOOD_GROUPS.map(bg => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Location</label>
              <input type="text" value={editForm.location || ''} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} placeholder="City, Country" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Joining Date</label>
              <input type="date" value={editForm.joining_date || ''} onChange={(e) => setEditForm({ ...editForm, joining_date: e.target.value })} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">LinkedIn URL</label>
              <input type="url" value={editForm.linkedin_url || ''} onChange={(e) => setEditForm({ ...editForm, linkedin_url: e.target.value })} placeholder="https://linkedin.com/in/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">GitHub URL</label>
              <input type="url" value={editForm.github_url || ''} onChange={(e) => setEditForm({ ...editForm, github_url: e.target.value })} placeholder="https://github.com/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Profile Picture URL</label>
              <input type="url" value={editForm.profile_pic_url || ''} onChange={(e) => setEditForm({ ...editForm, profile_pic_url: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Emergency Contact</label>
              <input type="text" value={editForm.emergency_contact || ''} onChange={(e) => setEditForm({ ...editForm, emergency_contact: e.target.value })} placeholder="Name - Phone" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bio</label>
              <textarea value={editForm.bio || ''} onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })} rows={3} placeholder="A short intro about yourself..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <button onClick={() => { setEditing(false); setEditForm(profile) }} className="flex items-center gap-1 px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
              <X size={14} /> Cancel
            </button>
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-1 px-4 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition">
              <Save size={14} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      {/* Profile Details Grid */}
      {!editing && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {/* Contact & Personal Info */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Contact Information</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm">
                <Mail size={15} className="text-gray-400" />
                <span className="text-gray-700">{profile.email}</span>
              </div>
              {profile.phone && (
                <div className="flex items-center gap-3 text-sm">
                  <Phone size={15} className="text-gray-400" />
                  <span className="text-gray-700">{profile.phone}</span>
                </div>
              )}
              {profile.location && (
                <div className="flex items-center gap-3 text-sm">
                  <MapPin size={15} className="text-gray-400" />
                  <span className="text-gray-700">{profile.location}</span>
                </div>
              )}
              {profile.linkedin_url && (
                <div className="flex items-center gap-3 text-sm">
                  <LinkIcon size={15} className="text-gray-400" />
                  <a href={profile.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate">LinkedIn Profile</a>
                </div>
              )}
              {profile.github_url && (
                <div className="flex items-center gap-3 text-sm">
                  <Github size={15} className="text-gray-400" />
                  <a href={profile.github_url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate">GitHub Profile</a>
                </div>
              )}
            </div>
          </div>

          {/* Personal Details */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Personal Details</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm">
                <Building2 size={15} className="text-gray-400" />
                <span className="text-gray-600">Department:</span>
                <span className="text-gray-900 font-medium">{profile.department || 'N/A'}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Briefcase size={15} className="text-gray-400" />
                <span className="text-gray-600">Reports to:</span>
                <span className="text-gray-900 font-medium">{profile.manager_name || 'N/A'}</span>
              </div>
              {profile.birthday && (
                <div className="flex items-center gap-3 text-sm">
                  <Calendar size={15} className="text-gray-400" />
                  <span className="text-gray-600">Birthday:</span>
                  <span className="text-gray-900 font-medium">{new Date(profile.birthday).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}</span>
                </div>
              )}
              {profile.blood_group && (
                <div className="flex items-center gap-3 text-sm">
                  <Droplet size={15} className="text-red-400" />
                  <span className="text-gray-600">Blood Group:</span>
                  <span className="text-gray-900 font-medium">{profile.blood_group}</span>
                </div>
              )}
              {profile.joining_date && (
                <div className="flex items-center gap-3 text-sm">
                  <Calendar size={15} className="text-gray-400" />
                  <span className="text-gray-600">Joined:</span>
                  <span className="text-gray-900 font-medium">{new Date(profile.joining_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                </div>
              )}
              {isSelf && profile.emergency_contact && (
                <div className="flex items-center gap-3 text-sm">
                  <AlertCircle size={15} className="text-orange-400" />
                  <span className="text-gray-600">Emergency:</span>
                  <span className="text-gray-900 font-medium">{profile.emergency_contact}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Skills */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
            <Sparkles size={16} className="text-purple-500" /> Skills & Technologies
          </h3>
          {isSelf && <span className="text-xs text-gray-400">{profile.skills.length}/30</span>}
        </div>

        {/* Add skill input (only for self) */}
        {isSelf && (
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addSkill()}
              placeholder="Add a skill (e.g., React, Python, AWS)..."
              className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
            <button
              onClick={addSkill}
              disabled={!newSkill.trim()}
              className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition text-sm font-medium"
            >
              Add
            </button>
          </div>
        )}

        {profile.skills.length === 0 ? (
          <p className="text-sm text-gray-400">{isSelf ? 'Add your skills to showcase your expertise.' : 'No skills added yet.'}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-purple-50 text-purple-700 rounded-full font-medium border border-purple-100">
                {skill}
                {isSelf && (
                  <button onClick={() => removeSkill(skill)} className="text-purple-400 hover:text-purple-700 transition">
                    <X size={11} />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      {!editing && (
        <div className="flex items-center gap-3 mb-6">
          {!isSelf && (
            <button onClick={() => setShowAppForm(true)} className="flex items-center gap-2 px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition text-sm font-medium">
              <Heart size={14} /> Appreciate
            </button>
          )}
          {publicProfile?.can_view_dashboard && (
            <Link to={`/employee/${profile.id}/dashboard`} className="flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition text-sm font-medium">
              <BarChart3 size={14} /> View Full Dashboard
            </Link>
          )}
        </div>
      )}

      {/* Appreciation Form */}
      {showAppForm && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Heart size={16} className="text-pink-500" /> Write appreciation for {profile.full_name}
          </h3>
          <textarea value={appMessage} onChange={(e) => setAppMessage(e.target.value)} rows={3} placeholder="Thank you for..." className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none mb-3" />
          <div className="flex flex-wrap gap-2 mb-4">
            {APPRECIATION_TAGS.map((tag) => (
              <button key={tag} onClick={() => setAppTags((prev) => prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag])} className={`px-2 py-1 text-xs rounded-full transition ${appTags.includes(tag) ? 'bg-pink-100 text-pink-700 border border-pink-300' : 'bg-gray-100 text-gray-600 border border-gray-200'}`}>
                {tag}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={handleAppreciate} disabled={submitting || !appMessage.trim()} className="px-4 py-2 text-sm bg-pink-600 text-white rounded-lg hover:bg-pink-700 disabled:opacity-50 transition">{submitting ? 'Posting...' : 'Post'}</button>
            <button onClick={() => setShowAppForm(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          </div>
        </div>
      )}

      {/* Appreciations */}
      {publicProfile && publicProfile.appreciations_received.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            ❤️ Appreciations ({publicProfile.appreciations_received.length})
          </h3>
          <div className="space-y-3">
            {publicProfile.appreciations_received.map((a, i) => (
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

      {/* Change Password Section (only for own profile) */}
      {isSelf && <ChangePasswordSection />}
    </div>
  )
}


function ChangePasswordSection() {
  const [showForm, setShowForm] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match')
      return
    }
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }
    setSaving(true)
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword || null,
        new_password: newPassword,
      })
      toast.success('Password updated successfully')
      setShowForm(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update password')
    } finally {
      setSaving(false)
    }
  }

  if (!showForm) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-5 mt-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Password</h3>
            <p className="text-xs text-gray-500 mt-0.5">Set or change your password for email login</p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            Change Password
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 mt-6">
      <h3 className="text-sm font-semibold text-gray-900 mb-4">Change Password</h3>
      <form onSubmit={handleSubmit} className="space-y-3 max-w-sm">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Current Password <span className="text-gray-400">(skip if SSO-only)</span></label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Leave blank if you logged in via SSO only"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">New Password</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            placeholder="At least 6 characters"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Confirm New Password</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            placeholder="Repeat new password"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm hover:bg-primary-700 disabled:opacity-50">
            {saving ? 'Saving...' : 'Update Password'}
          </button>
          <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}

export default EmployeeProfile

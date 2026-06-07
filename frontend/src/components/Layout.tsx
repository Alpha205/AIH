import { useEffect, useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore, ACCENT_OPTIONS } from '@/store/themeStore'
import api from '@/services/api'
import {
  LayoutDashboard,
  FileText,
  CheckSquare,
  Brain,
  LogOut,
  User,
  Activity,
  Plug,
  Users,
  Trophy,
  Download,
  Target,
  FolderKanban,
  Sun,
  Moon,
  Palette,
} from 'lucide-react'
import PravalLogo from '@/components/PravalLogo'

interface BadgeCounts {
  pending_approvals: number
  my_pending: number
  my_needs_review: number
}

function Layout() {
  const { user, logout } = useAuthStore()
  const { mode, accent, setMode, setAccent } = useThemeStore()
  const navigate = useNavigate()
  const [showThemePanel, setShowThemePanel] = useState(false)
  const [badges, setBadges] = useState<BadgeCounts>({ pending_approvals: 0, my_pending: 0, my_needs_review: 0 })
  const [hasReportees, setHasReportees] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    loadBadges()
    checkReportees()
    // Refresh badges every 60s
    const interval = setInterval(loadBadges, 60000)
    return () => clearInterval(interval)
  }, [])

  const loadBadges = async () => {
    try {
      const res = await api.get<BadgeCounts>('/notifications/badges')
      setBadges(res.data)
    } catch { /* ignore */ }
  }

  const checkReportees = async () => {
    if (user?.role === 'manager' || user?.role === 'hr' || user?.role === 'admin' || user?.role === 'project_manager') {
      setHasReportees(true)
      return
    }
    // For regular employees, check if they have any reportees
    try {
      const res = await api.get('/organization/directory?manager_id=' + user?.id)
      if (res.data && res.data.total > 0) {
        setHasReportees(true)
      }
    } catch { /* ignore */ }
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleExport = async (type: 'contributions' | 'worklogs' | 'appraisal-summary') => {
    try {
      const res = await api.get(`/export/${type}`, { responseType: 'blob' })
      const blob = new Blob([res.data])
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const ext = type === 'appraisal-summary' ? 'md' : 'csv'
      a.download = `${type}.${ext}`
      a.click()
      URL.revokeObjectURL(url)
    } catch { /* ignore */ }
  }

  // Role-based menu visibility
  const isAdmin = user?.role === 'admin'
  // Only the original super admin (email: admin@pravaltech.com) can access extensions
  const isSuperAdmin = isAdmin && user?.email === 'admin@pravaltech.com'
console.log(isSuperAdmin);
  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard', badge: 0, visible: true },
    { to: '/worklogs', icon: Activity, label: 'Worklogs', badge: 0, visible: !isAdmin },
    { to: '/contributions', icon: FileText, label: 'Contributions', badge: badges.my_needs_review, visible: !isAdmin },
    { to: '/approvals', icon: CheckSquare, label: 'Approvals', badge: badges.pending_approvals, visible: !isAdmin && hasReportees },
    { to: '/projects', icon: FolderKanban, label: 'Projects', badge: 0, visible: true },
    { to: '/scoring', icon: Trophy, label: 'Scoring', badge: 0, visible: true },
    { to: '/goals', icon: Target, label: 'Goals', badge: 0, visible: !isAdmin },
    { to: '/appraisal', icon: Brain, label: 'AI Summary', badge: 0, visible: !isAdmin },
    { to: '/organization', icon: Users, label: 'Organization', badge: 0, visible: true },
    { to: '/extensions', icon: Plug, label: 'Extensions', badge: 0, visible: true },
  ].filter(item => item.visible)

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className={`${collapsed ? 'w-16' : 'w-64'} bg-white border-r border-gray-200 flex flex-col transition-all duration-200 flex-shrink-0`}>
        <div className="px-3 py-3 border-b border-gray-200">
          {!collapsed ? (
            <div className="text-center">
              <PravalLogo size="md" />
              <p className="text-xs text-gray-500 mt-1">Appraisal Intelligence Hub</p>
            </div>
          ) : null}
          <button onClick={() => setCollapsed(!collapsed)} className={`p-1.5 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition block ${collapsed ? 'mx-auto mt-0' : 'mx-auto mt-2'}`}>
            {collapsed ? '▶' : '◀'}
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 ${collapsed ? 'justify-center px-2' : 'px-4'} py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary-50 text-primary-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`
              }
            >
              <item.icon size={18} />
              {!collapsed && <span className="flex-1">{item.label}</span>}
              {!collapsed && item.badge > 0 && (
                <span className="bg-red-500 text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
              {collapsed && item.badge > 0 && (
                <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full" />
              )}
            </NavLink>
          ))}

          {/* Export section */}
          {!collapsed && (
          <div className="pt-4 mt-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 px-4 mb-2 uppercase tracking-wide">Export</p>
            <button
              onClick={() => handleExport('contributions')}
              className="flex items-center gap-3 px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 w-full transition"
            >
              <Download size={16} />
              Contributions CSV
            </button>
            <button
              onClick={() => handleExport('worklogs')}
              className="flex items-center gap-3 px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 w-full transition"
            >
              <Download size={16} />
              Worklogs CSV
            </button>
            <button
              onClick={() => handleExport('appraisal-summary')}
              className="flex items-center gap-3 px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 w-full transition"
            >
              <Download size={16} />
              Appraisal Summary
            </button>
          </div>
          )}
        </nav>

        {/* User section */}
        <div className={`p-4 border-t border-gray-200 ${collapsed ? 'flex justify-center' : ''}`}>
          {collapsed ? (
            <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center cursor-pointer" title={user?.full_name} onClick={() => navigate(`/employee/${user?.id}`)}>
              <User size={16} className="text-primary-600" />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center">
                  <User size={16} className="text-primary-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <NavLink to={`/employee/${user?.id}`} className="text-sm font-medium text-gray-900 truncate hover:text-primary-600 block">
                    {user?.full_name}
                  </NavLink>
                  <p className="text-xs text-gray-500 capitalize">{user?.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowThemePanel(!showThemePanel)}
                  className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                  title="Theme settings"
                >
                  <Palette size={14} />
                </button>
                <button
                  onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}
                  className="p-1.5 text-gray-400 hover:text-amber-500 hover:bg-amber-50 rounded transition"
                  title={mode === 'dark' ? 'Light mode' : 'Dark mode'}
                >
                  {mode === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                  title="Sign out"
                >
                  <LogOut size={14} />
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Theme Panel */}
      {showThemePanel && (
        <div className="fixed bottom-4 left-20 z-50 bg-white border border-gray-200 rounded-xl shadow-xl p-4 w-64">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-gray-900">Theme Settings</h4>
            <button onClick={() => setShowThemePanel(false)} className="text-gray-400 hover:text-gray-600 text-xs">✕</button>
          </div>

          {/* Mode */}
          <div className="mb-4">
            <p className="text-xs text-gray-500 mb-2">Mode</p>
            <div className="flex gap-2">
              <button onClick={() => setMode('light')} className={`flex-1 px-3 py-2 text-xs rounded-lg border transition ${mode === 'light' ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                <Sun size={14} className="mx-auto mb-1" /> Light
              </button>
              <button onClick={() => setMode('dark')} className={`flex-1 px-3 py-2 text-xs rounded-lg border transition ${mode === 'dark' ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                <Moon size={14} className="mx-auto mb-1" /> Dark
              </button>
            </div>
          </div>

          {/* Accent Color */}
          <div>
            <p className="text-xs text-gray-500 mb-2">Accent Color</p>
            <div className="grid grid-cols-4 gap-2">
              {ACCENT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setAccent(opt.value)}
                  className={`w-full aspect-square rounded-lg border-2 transition ${accent === opt.value ? 'border-gray-900 scale-110' : 'border-transparent hover:scale-105'}`}
                  style={{ backgroundColor: opt.color }}
                  title={opt.label}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-auto p-8">
        <Outlet />
      </main>
    </div>
  )
}

export default Layout

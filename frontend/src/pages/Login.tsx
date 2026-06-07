import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import toast from 'react-hot-toast'
import PravalLogo from '@/components/PravalLogo'
import { Mail, Lock, ArrowRight, ChevronDown } from 'lucide-react'
import api from '@/services/api'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [ssoProcessing, setSsoProcessing] = useState(false)
  const [showEmailLogin, setShowEmailLogin] = useState(false)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const { login, isAuthenticated } = useAuthStore()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const ssoHandled = useRef(false)

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true })
    }
  }, [isAuthenticated])

  // Handle SSO callback — only once
  useEffect(() => {
    const code = searchParams.get('code')
    if (code && !ssoHandled.current && !isAuthenticated) {
      ssoHandled.current = true
      handleSSOCallback(code)
    }
  }, [searchParams])

  const handleSSOCallback = async (code: string) => {
    setSsoProcessing(true)
    try {
      // Use the exact redirect_uri without query params
      const redirectUri = window.location.origin + '/login'
      const res = await api.post('/auth/sso/callback', {
        code,
        redirect_uri: redirectUri,
      })
      const { access_token, employee } = res.data
      localStorage.setItem('access_token', access_token)
      localStorage.setItem('user', JSON.stringify(employee))
      useAuthStore.setState({ user: employee, token: access_token, isAuthenticated: true })
      toast.success(`Welcome, ${employee.full_name}!`)
      // Clean URL and navigate
      window.history.replaceState({}, '', '/login')
      navigate('/', { replace: true })
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'SSO login failed. Please try again.'
      toast.error(detail)
      // Clear URL params so user can retry
      window.history.replaceState({}, '', '/login')
    } finally {
      setSsoProcessing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await login({ email, password })
      toast.success('Welcome back!')
      navigate('/', { replace: true })
    } catch {
      toast.error('Invalid email or password')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordResetRequest = async () => {
    if (!email) {
      toast.error('Please enter your email address')
      return
    }

    setLoading(true)
    try {
      await api.post('/auth/password-reset/request', { email })
      setResetSent(true)
      toast.success('If that email exists, reset instructions have been sent.')
    } catch {
      toast.error('Unable to send password reset instructions. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleMicrosoftSSO = async () => {
    // Fetch Azure AD config from backend to get the correct client_id and tenant_id
    let clientId = ''
    let tenantId = 'common'

    try {
      const res = await api.get('/auth/sso/config')
      clientId = res.data.client_id
      tenantId = res.data.tenant_id || 'common'
    } catch {
      // Fallback: if backend config endpoint not available, show error
      toast.error('SSO not configured. Ask admin to set up Azure AD in Extensions.')
      return
    }

    if (!clientId) {
      toast.error('SSO not configured. Ask admin to set up Azure AD in Extensions.')
      return
    }

    const redirectUri = encodeURIComponent(window.location.origin + '/login')
    const scope = encodeURIComponent('openid profile email User.Read')
    const nonce = Math.random().toString(36).substring(7)

    const msLoginUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&scope=${scope}&response_mode=query&prompt=select_account&nonce=${nonce}`

    window.location.href = msLoginUrl
  }

  // Show spinner while processing SSO callback
  if (ssoProcessing || searchParams.get('code')) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Signing you in via Microsoft...</p>
          <p className="text-gray-400 text-sm mt-2">Please wait while we verify your account</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-[#0a1628] via-[#0f2042] to-[#1a3565] flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-10 w-72 h-72 bg-blue-500 rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-purple-500 rounded-full blur-3xl" />
          <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-red-500 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10">
          <img
            src={localStorage.getItem('praval_custom_logo') || '/praval-logo.png'}
            alt="Praval"
            className="w-full max-h-48 object-contain"
          />
        </div>

        <div className="relative z-10 space-y-6">
          <h1 className="text-4xl font-bold text-white leading-tight">
            Appraisal<br />Intelligence Hub
          </h1>
          <p className="text-lg text-blue-200 max-w-md">
            AI-powered workforce intelligence system that automates contribution tracking, generates performance summaries, and drives data-backed appraisals.
          </p>
          <div className="flex gap-6 pt-4">
            <div className="text-center">
              <p className="text-2xl font-bold text-white">60%</p>
              <p className="text-xs text-blue-300">Less Manual Effort</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-white">95%</p>
              <p className="text-xs text-blue-300">Accuracy</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-white">&lt;10s</p>
              <p className="text-xs text-blue-300">AI Summary</p>
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-sm text-blue-400">© 2026 Praval Technologies · Center of Excellence</p>
        </div>
      </div>

      {/* Right Panel - Login */}
      <div className="flex-1 flex items-center justify-center p-8 bg-gray-50">
        <div className="w-full max-w-md">
          <div className="lg:hidden text-center mb-8">
            <PravalLogo size="lg" />
            <p className="text-gray-500 mt-2 text-sm">Appraisal Intelligence Hub</p>
          </div>

          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-1">Welcome</h2>
            <p className="text-sm text-gray-500 mb-6">Sign in to your account to continue</p>

            {/* Primary: Microsoft SSO */}
            <button
              onClick={handleMicrosoftSSO}
              disabled={loading}
              className="w-full flex items-center gap-3 px-4 py-3.5 bg-[#2F2F2F] text-white rounded-lg hover:bg-[#1a1a1a] transition group mb-4"
            >
              <svg width="20" height="20" viewBox="0 0 21 21" fill="none">
                <rect x="0" y="0" width="10" height="10" fill="#F25022"/>
                <rect x="11" y="0" width="10" height="10" fill="#7FBA00"/>
                <rect x="0" y="11" width="10" height="10" fill="#00A4EF"/>
                <rect x="11" y="11" width="10" height="10" fill="#FFB900"/>
              </svg>
              <span className="flex-1 text-left font-medium text-sm">Sign in with Microsoft</span>
              <ArrowRight size={16} className="text-gray-400 group-hover:text-white" />
            </button>

            {/* Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200" /></div>
              <div className="relative flex justify-center text-xs"><span className="bg-white px-3 text-gray-400">or</span></div>
            </div>

            {/* Secondary: Email/Password (collapsible) */}
            {!showEmailLogin ? (
              <button
                onClick={() => {
                  setShowEmailLogin(true)
                  setShowForgotPassword(false)
                  setResetSent(false)
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
              >
                <Mail size={14} />
                Sign in with email & password
                <ChevronDown size={14} />
              </button>
            ) : showForgotPassword ? (
              <div className="space-y-4">
                <p className="text-sm text-gray-600">Enter your email and we’ll send a password reset link to your inbox.</p>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3 top-3 text-gray-400" />
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="yourname@pravaltech.com"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePasswordResetRequest}
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 transition text-sm"
                >
                  {loading ? 'Sending...' : 'Send reset link'}
                </button>

                {resetSent && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                    Password reset instructions have been requested. Check your inbox for a message from Praval.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPassword(false)
                    setResetSent(false)
                  }}
                  className="w-full text-xs text-gray-400 hover:text-gray-600"
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3 top-3 text-gray-400" />
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="yourname@pravaltech.com"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3 top-3 text-gray-400" />
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none transition"
                      placeholder="Enter your password"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(true)
                      setResetSent(false)
                    }}
                    className="text-sm text-primary-600 hover:underline"
                  >
                    Forgot password?
                  </button>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 py-2.5 px-4 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700 disabled:opacity-50 transition text-sm"
                  >
                    {loading ? 'Signing in...' : <>Sign In <ArrowRight size={16} /></>}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowEmailLogin(false)}
                  className="w-full text-xs text-gray-400 hover:text-gray-600"
                >
                  Hide
                </button>
              </form>
            )}

            <p className="text-xs text-center text-gray-400 mt-6">
              Authenticated via Praval SSO · @pravaltech.com
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login

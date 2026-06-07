import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useAuthStore } from '@/store/authStore'
import { useThemeStore } from '@/store/themeStore'
import Login from '@/pages/Login'
import ResetPassword from '@/pages/ResetPassword'
import Dashboard from '@/pages/Dashboard'
import Contributions from '@/pages/Contributions'
import Approvals from '@/pages/Approvals'
import AppraisalSummaryPage from '@/pages/AppraisalSummary'
import Worklogs from '@/pages/Worklogs'
import Extensions from '@/pages/Extensions'
import EmployeeDashboard from '@/pages/EmployeeDashboard'
import EmployeeProfile from '@/pages/EmployeeProfile'
import Organization from '@/pages/Organization'
import Scoring from '@/pages/Scoring'
import Goals from '@/pages/Goals'
import Projects from '@/pages/Projects'
import Layout from '@/components/Layout'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuthStore()
  if (isLoading) return <div className="flex items-center justify-center h-screen">Loading...</div>
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

function App() {
  const { initialize } = useAuthStore()
  const { initialize: initTheme } = useThemeStore()

  useEffect(() => {
    initialize()
    initTheme()
  }, [initialize, initTheme])

  return (
    <>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="contributions" element={<Contributions />} />
          <Route path="approvals" element={<Approvals />} />
          <Route path="appraisal" element={<AppraisalSummaryPage />} />
          <Route path="worklogs" element={<Worklogs />} />
          <Route path="extensions" element={<Extensions />} />
          <Route path="organization" element={<Organization />} />
          <Route path="scoring" element={<Scoring />} />
          <Route path="goals" element={<Goals />} />
          <Route path="projects" element={<Projects />} />
          <Route path="employee/:employeeId" element={<EmployeeProfile />} />
          <Route path="employee/:employeeId/dashboard" element={<EmployeeDashboard />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

export default App

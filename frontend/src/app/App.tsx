import { useEffect, useState } from 'react'
import HomePage, { type LandingView } from '@/pages/home-page'
import AuthFlowPage from '@/features/auth/auth-flow-page'
import { getAuthFlowTitle, isAuthFlowPage } from '@/features/auth/auth-flow-routes'
import AdminWorkspacePage from '@/features/admin/admin-workspace-page'
import {
  getAdminWorkspaceTitle,
  isAdminWorkspacePath,
} from '@/features/admin/admin-workspace-routes'
import FacultyWorkspacePage from '@/features/faculty/faculty-workspace-page'
import {
  getFacultyWorkspaceRoute,
  isFacultyWorkspacePath,
} from '@/features/faculty/faculty-workspace-routes'
import TechnicianWorkspacePage from '@/features/technician/technician-workspace-page'
import { getTechnicianSection, isTechnicianWorkspacePath, technicianSections } from '@/features/technician/technician-workspace-routes'
import StudentWorkspacePage from '@/features/student/student-workspace-page'
import { getStudentWorkspaceRoute, isStudentWorkspacePath } from '@/features/student/student-workspace-routes'

function getViewFromLocation(): LandingView {
  if (window.location.pathname === '/login') return 'login'
  if (window.location.pathname === '/register') return 'register'
  return 'home'
}

function App() {
  const [view, setView] = useState<LandingView>(getViewFromLocation)
  const [pathname, setPathname] = useState(() => window.location.pathname)
  const isAdminWorkspace = isAdminWorkspacePath(pathname)
  const isFacultyWorkspace = isFacultyWorkspacePath(pathname)
  const isTechnicianWorkspace = isTechnicianWorkspacePath(pathname)
  const isStudentWorkspace = isStudentWorkspacePath(pathname)
  const authFlowTitle = getAuthFlowTitle(pathname)

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname)
      const nextView = getViewFromLocation()
      setView(nextView)
      window.requestAnimationFrame(() => {
        if (nextView !== 'home') {
          window.scrollTo({ top: 0, behavior: 'smooth' })
          return
        }
        const target = window.location.hash
          ? document.getElementById(window.location.hash.slice(1))
          : null
        if (target) target.scrollIntoView({ behavior: 'smooth' })
        else window.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    const facultyTitle = getFacultyWorkspaceRoute(pathname, window.location.search)?.browserTitle
    const technicianTitle = technicianSections.find((section) => section.id === getTechnicianSection(window.location.hash))?.title
    const studentTitle = getStudentWorkspaceRoute(pathname, window.location.hash, window.location.search)?.browserTitle
    document.title = authFlowTitle
      ? `${authFlowTitle} | ComLab`
      : isAdminWorkspace
      ? `${getAdminWorkspaceTitle(pathname) || 'Admin'} | ComLab`
      : isFacultyWorkspace
        ? `${facultyTitle || 'Faculty'} | ComLab`
        : isTechnicianWorkspace
          ? `${technicianTitle || 'Dashboard'} | ComLab`
          : isStudentWorkspace
            ? `${studentTitle || 'Student'} | ComLab`
          : view === 'login'
          ? 'Login | ComLab'
          : view === 'register'
            ? 'Register | ComLab'
            : 'ComLab | Computer Laboratory Facilities Management System'
  }, [authFlowTitle, isAdminWorkspace, isFacultyWorkspace, isTechnicianWorkspace, isStudentWorkspace, pathname, view])

  useEffect(() => {
    if (getViewFromLocation() !== 'home' || !window.location.hash) return
    window.requestAnimationFrame(() => {
      document
        .getElementById(window.location.hash.slice(1))
        ?.scrollIntoView({ behavior: 'smooth' })
    })
  }, [])

  const changeView = (nextView: LandingView, hash = '') => {
    const nextPath =
      nextView === 'home' ? (hash ? `/${hash}` : '/') : `/${nextView}`
    if (
      window.location.pathname === (nextView === 'home' ? '/' : nextPath) &&
      window.location.hash === (nextView === 'home' ? hash : '')
    ) {
      setView(nextView)
      setPathname(window.location.pathname)
      if (nextView === 'home' && !hash) {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
      return
    }

    window.history.pushState({ publicAuthView: nextView }, '', nextPath)
    setView(nextView)
    setPathname(window.location.pathname)
    window.requestAnimationFrame(() => {
      if (nextView === 'home' && hash) {
        document
          .getElementById(hash.slice(1))
          ?.scrollIntoView({ behavior: 'smooth' })
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    })
  }

  if (isAuthFlowPage(pathname)) return <AuthFlowPage />
  if (isAdminWorkspace) return <AdminWorkspacePage />
  if (isFacultyWorkspace) return <FacultyWorkspacePage />
  if (isTechnicianWorkspace) return <TechnicianWorkspacePage />
  if (isStudentWorkspace) return <StudentWorkspacePage />
  return <HomePage view={view} onViewChange={changeView} />
}

export default App

import { lazy, Suspense, useEffect, useState, type MouseEvent } from 'react'
import PortalShell, { type PortalUser } from '@/features/admin/portal-shell'
import {
  facultyRoutes,
  getFacultyWorkspaceRoute,
  normalizeFacultyPath,
  type FacultyPage,
} from './faculty-workspace-routes'
import './faculty-portal.css'

const FacultyDashboardPage = lazy(() => import('./faculty-dashboard-page'))
const FacultySchedulesPage = lazy(() => import('./faculty-schedules-page'))
const FacultyMrItemsPage = lazy(() => import('./faculty-mr-items-page'))
const FacultyBorrowEquipmentPage = lazy(() => import('./faculty-borrow-equipment-page'))
const FacultyReportEquipmentPage = lazy(() => import('./faculty-report-equipment-page'))
const FacultyAuditHistoryPage = lazy(() => import('./faculty-audit-history-page'))
const FacultyProfilePage = lazy(() => import('./faculty-profile-page'))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseFacultyUser(payload: unknown): PortalUser | null {
  if (!isRecord(payload) || typeof payload.name !== 'string' || typeof payload.email !== 'string' || typeof payload.role !== 'string') {
    return null
  }
  if (!['faculty', 'instructor'].includes(payload.role.trim().toLowerCase())) return null
  return {
    name: payload.name,
    email: payload.email,
    role: payload.role,
    photo: typeof payload.photo === 'string' ? payload.photo : null,
  }
}

async function loadFacultyUser() {
  const response = await fetch('/api/profile', {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    if (response.status === 401 || response.redirected) window.location.replace('/login')
    throw new Error(`The server returned an unexpected response (HTTP ${response.status}).`)
  }
  const payload: unknown = await response.json()
  if (response.status === 401) {
    window.location.replace('/login')
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    const message = isRecord(payload) && 'error' in payload ? String(payload.error) : 'Unable to verify Faculty access.'
    throw new Error(message)
  }
  const user = parseFacultyUser(payload)
  if (!user) throw new Error('Faculty access is required to open this workspace.')
  return user
}

function FacultyPageContent({ page }: { page: FacultyPage }) {
  switch (page) {
    case 'dashboard':
      return <FacultyDashboardPage />
    case 'schedules':
      return <FacultySchedulesPage />
    case 'items':
      return <FacultyMrItemsPage />
    case 'borrow':
      return <FacultyBorrowEquipmentPage mode="equipment" />
    case 'availability':
      return <FacultyBorrowEquipmentPage mode="availability" />
    case 'requests':
      return <FacultyBorrowEquipmentPage mode="requests" />
    case 'report':
      return <FacultyReportEquipmentPage />
    case 'history':
      return <FacultyAuditHistoryPage />
    case 'profile':
      return <FacultyProfilePage />
    default:
      return null
  }
}

function FacultyWorkspacePage() {
  const [pathname, setPathname] = useState(() => normalizeFacultyPath(window.location.pathname))
  const [search, setSearch] = useState(() => window.location.search)
  const [user, setUser] = useState<PortalUser | null>(null)
  const [authError, setAuthError] = useState('')
  const route = getFacultyWorkspaceRoute(pathname, search) || facultyRoutes['/faculty-dashboard']

  useEffect(() => {
    let active = true
    void loadFacultyUser()
      .then((facultyUser) => {
        if (active) setUser(facultyUser)
      })
      .catch((error: unknown) => {
        if (active) setAuthError(error instanceof Error ? error.message : 'Unable to verify Faculty access.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const refreshUser = () => {
      void loadFacultyUser()
        .then(setUser)
        .catch((error: unknown) => setAuthError(error instanceof Error ? error.message : 'Unable to refresh your profile.'))
    }
    window.addEventListener('comlab:faculty-profile-updated', refreshUser)
    return () => window.removeEventListener('comlab:faculty-profile-updated', refreshUser)
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizeFacultyPath(window.location.pathname))
      setSearch(window.location.search)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    document.title = `${route.browserTitle} | ComLab`
  }, [route.browserTitle])

  const handleNavigation = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented
      || event.button !== 0
      || event.metaKey
      || event.ctrlKey
      || event.shiftKey
      || event.altKey
    ) return
    if (!(event.target instanceof Element)) return
    const anchor = event.target.closest('a[href]')
    if (!(anchor instanceof HTMLAnchorElement)) return
    if (anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
    const url = new URL(anchor.href, window.location.href)
    if (url.origin !== window.location.origin) return
    const requestedPath = normalizeFacultyPath(url.pathname)
    if (!getFacultyWorkspaceRoute(requestedPath, url.search)) return
    if (requestedPath === pathname && url.search === search && url.hash === window.location.hash) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    window.history.pushState({ facultyWorkspace: true }, '', `${requestedPath}${url.search}${url.hash}`)
    setPathname(requestedPath)
    setSearch(url.search)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  if (!user) {
    return (
      <div className="admin-access-state" role={authError ? 'alert' : 'status'}>
        {authError ? (
          <div className="admin-access-card">
            <h1>Faculty access required</h1>
            <p>{authError}</p>
            <a href="/login">Sign in</a>
          </div>
        ) : (
          <div className="admin-access-card">
            <span className="admin-loading-spinner" />
            <strong>Verifying Faculty access…</strong>
          </div>
        )}
      </div>
    )
  }

  return (
    <div onClick={handleNavigation}>
      <PortalShell
        activeHref={route.activeHref}
        onRefresh={() => window.dispatchEvent(new Event('comlab:faculty-refresh'))}
        profileHref="/faculty-profile"
        role="faculty"
        title={route.shellTitle}
        user={user}
      >
        <Suspense fallback={(
          <div className="admin-access-state" role="status">
            <div className="admin-access-card">
              <span className="admin-loading-spinner" />
              <strong>Loading {route.shellTitle}…</strong>
            </div>
          </div>
        )}>
          <FacultyPageContent page={route.page} />
        </Suspense>
      </PortalShell>
    </div>
  )
}

export default FacultyWorkspacePage

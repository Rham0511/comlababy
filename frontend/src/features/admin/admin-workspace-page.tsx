import { lazy, Suspense, useEffect, useState, type MouseEvent } from 'react'
import PortalShell, { type PortalUser } from './portal-shell'
import ProfileSettingsPage from '@/features/account/profile-settings-page'
import {
  adminPathAliases,
  adminRoutes,
  normalizeAdminPath,
  type AdminPage,
} from './admin-workspace-routes'

const AdminDashboardPage = lazy(() => import('./admin-dashboard-page'))
const UserManagementPage = lazy(() => import('./user-management-page'))
const MaintenanceMonitoringPage = lazy(() => import('./maintenance-monitoring-page'))
const FacilitiesInventoryPage = lazy(() => import('./facilities-inventory-page'))
const EquipmentAssignmentPage = lazy(() => import('./equipment-assignment-page'))
const ComputerLabsPage = lazy(() => import('./computer-labs-page'))
const ReportsPage = lazy(() => import('./reports-page'))
const TechnicianAccomplishmentsPage = lazy(() => import('./technician-accomplishments-page'))
const ArchivedRecordsPage = lazy(() => import('./archived-records-page'))
const AuditLogsPage = lazy(() => import('./audit-logs-page'))
const EquipmentAvailabilityPage = lazy(() => import('./equipment-availability-page'))
const BorrowEquipmentPage = lazy(() => import('./borrow-equipment-page'))
const AttendanceMonitoringPage = lazy(() => import('./attendance-monitoring-page'))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseAdminUser(payload: unknown): PortalUser | null {
  if (!isRecord(payload) || !isRecord(payload.user)) return null
  const user = payload.user
  if (typeof user.name !== 'string' || typeof user.email !== 'string' || typeof user.role !== 'string') return null
  return {
    name: user.name,
    email: user.email,
    role: user.role,
    photo: typeof user.photo === 'string' ? user.photo : null,
    campus: typeof user.campus === 'string' ? user.campus : null,
  }
}

async function loadAdminUser() {
  const response = await fetch('/api/admin/context', {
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
    const message = isRecord(payload) && 'error' in payload
      ? String(payload.error)
      : 'Unable to verify administrator access.'
    throw new Error(message)
  }
  const user = parseAdminUser(payload)
  if (!user) throw new Error('The server returned incomplete administrator details.')
  return user
}

function AdminPageContent({
  page,
  user,
  onUserUpdated,
}: {
  page: AdminPage
  user: PortalUser
  onUserUpdated: (changes: Partial<PortalUser>) => void
}) {
  switch (page) {
    case 'profile':
      return <ProfileSettingsPage onUserUpdated={onUserUpdated} role="admin" user={user} />
    case 'attendance':
      return <AttendanceMonitoringPage />
    case 'dashboard':
      return <AdminDashboardPage embedded />
    case 'maintenance':
      return <MaintenanceMonitoringPage embedded />
    case 'facilities':
      return <FacilitiesInventoryPage embedded />
    case 'assignment':
      return <EquipmentAssignmentPage embedded />
    case 'users':
      return <UserManagementPage embedded />
    case 'availability':
      return <EquipmentAvailabilityPage />
    case 'borrowed':
      return <BorrowEquipmentPage />
    case 'computer-labs':
      return <ComputerLabsPage />
    case 'reports':
      return <ReportsPage />
    case 'accomplishments':
      return <TechnicianAccomplishmentsPage />
    case 'archived':
      return <ArchivedRecordsPage />
    case 'audits':
      return <AuditLogsPage />
    default:
      return (
        <div className="admin-access-state" role="status">
          <div className="admin-access-card">
            <h1>Loading admin section</h1>
            <p>This section is being connected to the shared workspace.</p>
          </div>
        </div>
      )
  }
}

function AdminWorkspacePage() {
  const [pathname, setPathname] = useState(() => normalizeAdminPath(window.location.pathname))
  const [user, setUser] = useState<PortalUser | null>(null)
  const [authError, setAuthError] = useState('')
  const route = adminRoutes[pathname] || adminRoutes['/admin-dashboard']

  useEffect(() => {
    let active = true
    void loadAdminUser()
      .then((adminUser) => {
        if (active) setUser(adminUser)
      })
      .catch((error: unknown) => {
        if (active) setAuthError(error instanceof Error ? error.message : 'Unable to verify administrator access.')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handlePopState = () => setPathname(normalizeAdminPath(window.location.pathname))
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
    if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
    const url = new URL(anchor.href, window.location.href)
    if (url.origin !== window.location.origin) return
    const requestedPath = normalizeAdminPath(url.pathname)
    const nextPath = adminPathAliases[requestedPath] || requestedPath
    if (!adminRoutes[nextPath]) return
    if (nextPath === pathname && url.hash && url.hash !== window.location.hash) return
    event.preventDefault()
    if (nextPath === pathname) return
    window.history.pushState({ adminWorkspace: true }, '', `${nextPath}${url.search}${url.hash}`)
    setPathname(nextPath)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  if (!user) {
    return (
      <div className="admin-access-state" role={authError ? 'alert' : 'status'}>
        {authError ? (
          <div className="admin-access-card">
            <h1>Administrator access required</h1>
            <p>{authError}</p>
            <a href="/login">Sign in</a>
          </div>
        ) : (
          <div className="admin-access-card">
            <span className="admin-loading-spinner" />
            <strong>Verifying administrator access…</strong>
          </div>
        )}
      </div>
    )
  }

  return (
    <div onClick={handleNavigation}>
      <PortalShell
        activeHref={route.activeHref}
        onRefresh={() => window.dispatchEvent(new Event('comlab:admin-refresh'))}
        profileHref="/admin-profile"
        role="admin"
        title={route.shellTitle}
        user={user}
      >
        <Suspense
          fallback={(
            <div className="admin-access-state" role="status">
              <div className="admin-access-card">
                <span className="admin-loading-spinner" />
                <strong>Loading {route.shellTitle}…</strong>
              </div>
            </div>
          )}
        >
          <AdminPageContent
            onUserUpdated={(changes) => setUser((current) => current ? { ...current, ...changes } : current)}
            page={route.page}
            user={user}
          />
        </Suspense>
      </PortalShell>
    </div>
  )
}

export default AdminWorkspacePage

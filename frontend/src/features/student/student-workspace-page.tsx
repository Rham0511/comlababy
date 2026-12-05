import { lazy, Suspense, useEffect, useState, type MouseEvent } from 'react'
import PortalShell, { type PortalUser } from '@/features/admin/portal-shell'
import ProfileSettingsPage from '@/features/account/profile-settings-page'
import {
  getStudentWorkspaceRoute,
  isStudentWorkspacePath,
  normalizeStudentPath,
  type StudentWorkspaceRoute,
} from './student-workspace-routes'
import './student-portal.css'

const StudentDashboardPage = lazy(() => import('./student-dashboard-page'))
const StudentPCStationPage = lazy(() => import('./student-pc-station-page'))
const StudentBorrowEquipmentPage = lazy(() => import('./student-borrow-equipment-page'))
const StudentReportIssuePage = lazy(() => import('./student-report-issue-page'))
const StudentAuditHistoryPage = lazy(() => import('./student-audit-history-page'))

type StudentUser = PortalUser & { id: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseStudentUser(payload: unknown): StudentUser | null {
  if (!isRecord(payload) || !['id', 'name', 'email', 'role'].every((key) => key in payload)) return null
  if (typeof payload.name !== 'string' || typeof payload.email !== 'string' || typeof payload.role !== 'string') return null
  if (payload.role.trim().toLocaleLowerCase() !== 'student') return null
  return {
    id: String(payload.id),
    name: payload.name,
    email: payload.email,
    role: payload.role,
    photo: typeof payload.photo === 'string' ? payload.photo : null,
  }
}

async function loadStudentUser() {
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
    const message = isRecord(payload) ? payload.error : null
    throw new Error(String(message || 'Unable to verify Student access.'))
  }
  const user = parseStudentUser(payload)
  if (!user) throw new Error('Student access is required to open this workspace.')
  return user
}

function StudentPageContent({
  route,
  userId,
  user,
  onUserUpdated,
}: {
  route: StudentWorkspaceRoute
  userId: string
  user: StudentUser
  onUserUpdated: (changes: Partial<PortalUser>) => void
}) {
  switch (route.page) {
    case 'profile':
      return <ProfileSettingsPage onUserUpdated={onUserUpdated} role="student" user={user} />
    case 'dashboard':
      return <StudentDashboardPage userId={userId} />
    case 'station':
      return <StudentPCStationPage userId={userId} />
    case 'borrow':
      return <StudentBorrowEquipmentPage initialEquipmentId={new URLSearchParams(window.location.search).get('equipmentId') || ''} initialTab={route.borrowTab || 'borrow'} />
    case 'report':
      return <StudentReportIssuePage
        initialEquipmentId={new URLSearchParams(window.location.search).get('equipmentId') || ''}
        initialTab={route.reportTab || 'report'}
        source={new URLSearchParams(window.location.search).get('source') || 'report_form'}
      />
    case 'audit':
      return <StudentAuditHistoryPage />
    default:
      return null
  }
}

function StudentWorkspacePage() {
  const [pathname, setPathname] = useState(() => normalizeStudentPath(window.location.pathname))
  const [search, setSearch] = useState(() => window.location.search)
  const [hash, setHash] = useState(() => window.location.hash)
  const [user, setUser] = useState<StudentUser | null>(null)
  const [authError, setAuthError] = useState('')
  const route = getStudentWorkspaceRoute(pathname, hash, search)

  useEffect(() => {
    let active = true
    void loadStudentUser()
      .then((studentUser) => {
        if (active) setUser(studentUser)
      })
      .catch((error: unknown) => {
        if (active) setAuthError(error instanceof Error ? error.message : 'Unable to verify Student access.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizeStudentPath(window.location.pathname))
      setSearch(window.location.search)
      setHash(window.location.hash)
    }
    window.addEventListener('popstate', handlePopState)
    window.addEventListener('hashchange', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('hashchange', handlePopState)
    }
  }, [])

  useEffect(() => {
    document.title = `${route?.browserTitle || 'Student'} | ComLab`
  }, [route?.browserTitle])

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
    const requestedPath = normalizeStudentPath(url.pathname)
    if (!isStudentWorkspacePath(requestedPath)) return
    if (requestedPath === pathname && url.search === search && url.hash === hash) {
      event.preventDefault()
      return
    }
    event.preventDefault()
    window.history.pushState({ studentWorkspace: true }, '', `${url.pathname}${url.search}${url.hash}`)
    setPathname(requestedPath)
    setSearch(url.search)
    setHash(url.hash)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  if (!user) {
    return (
      <div className="admin-access-state" role={authError ? 'alert' : 'status'}>
        {authError ? (
          <div className="admin-access-card">
            <h1>Student access required</h1>
            <p>{authError}</p>
            <a href="/login">Sign in</a>
          </div>
        ) : (
          <div className="admin-access-card">
            <span className="admin-loading-spinner" />
            <strong>Verifying Student access…</strong>
          </div>
        )}
      </div>
    )
  }
  if (!route) return <div className="admin-access-state" role="alert"><div className="admin-access-card"><h1>Page not found</h1><a href="/student-dashboard">Go to dashboard</a></div></div>

  return (
    <div onClick={handleNavigation}>
      <PortalShell
        activeHref={route.activeHref}
        onRefresh={() => window.dispatchEvent(new Event('comlab:student-refresh'))}
        profileHref="/student-profile"
        role="student"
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
          <StudentPageContent
            key={`${route.page}:${route.borrowTab || ''}:${route.reportTab || ''}`}
            route={route}
            onUserUpdated={(changes) => setUser((current) => current ? { ...current, ...changes } : current)}
            user={user}
            userId={user.id}
          />
        </Suspense>
      </PortalShell>
    </div>
  )
}

export default StudentWorkspacePage

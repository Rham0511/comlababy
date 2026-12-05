export type FacultyPage =
  | 'dashboard'
  | 'schedules'
  | 'items'
  | 'borrow'
  | 'availability'
  | 'requests'
  | 'report'
  | 'history'
  | 'profile'

export type FacultyRoute = {
  page: FacultyPage
  shellTitle: string
  browserTitle: string
  activeHref: string
}

export const facultyRoutes: Record<string, FacultyRoute> = {
  '/faculty-dashboard': {
    page: 'dashboard',
    shellTitle: 'Faculty Dashboard',
    browserTitle: 'Faculty Dashboard',
    activeHref: '/faculty-dashboard',
  },
  '/faculty-laboratory-schedules': {
    page: 'schedules',
    shellTitle: 'Laboratory Schedules',
    browserTitle: 'Laboratory Schedules',
    activeHref: '/faculty-laboratory-schedules',
  },
  '/faculty-mir-items': {
    page: 'items',
    shellTitle: 'My MR Items',
    browserTitle: 'My MR Items',
    activeHref: '/faculty-mir-items',
  },
  '/faculty-borrow-equipment': {
    page: 'borrow',
    shellTitle: 'Borrow Equipment',
    browserTitle: 'Borrow Equipment',
    activeHref: '/faculty-borrow-equipment',
  },
  '/faculty-equipment-availability': {
    page: 'availability',
    shellTitle: 'Equipment Availability',
    browserTitle: 'Equipment Availability',
    activeHref: '/faculty-borrow-equipment',
  },
  '/faculty-my-requests': {
    page: 'requests',
    shellTitle: 'My Requests',
    browserTitle: 'My Requests',
    activeHref: '/faculty-borrow-equipment',
  },
  '/faculty-report-equipment': {
    page: 'report',
    shellTitle: 'Report Equipment Issue',
    browserTitle: 'Report Equipment Issue',
    activeHref: '/faculty-report-equipment',
  },
  '/faculty-audit-history': {
    page: 'history',
    shellTitle: 'Audit & History',
    browserTitle: 'Audit & History',
    activeHref: '/faculty-audit-history',
  },
  '/faculty-profile': {
    page: 'profile',
    shellTitle: 'My Profile',
    browserTitle: 'My Profile',
    activeHref: '',
  },
}

export function normalizeFacultyPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  return path || '/'
}

export function getFacultyWorkspaceRoute(pathname: string, search = '') {
  const path = normalizeFacultyPath(pathname)
  const route = facultyRoutes[path]
  if (path === '/faculty-borrow-equipment' && new URLSearchParams(search).get('view') === 'availability') {
    return facultyRoutes['/faculty-equipment-availability']
  }
  return route
}

export function isFacultyWorkspacePath(pathname: string) {
  return Boolean(facultyRoutes[normalizeFacultyPath(pathname)])
}

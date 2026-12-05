export type StudentPage = 'dashboard' | 'station' | 'borrow' | 'report' | 'audit' | 'profile'
export type StudentBorrowTab = 'borrow' | 'requests'
export type StudentReportTab = 'report' | 'reports'

export type StudentWorkspaceRoute = {
  page: StudentPage
  shellTitle: string
  browserTitle: string
  activeHref: string
  borrowTab?: StudentBorrowTab
  reportTab?: StudentReportTab
}

const routes: Record<string, StudentWorkspaceRoute> = {
  '/student-profile': {
    page: 'profile',
    shellTitle: 'My Profile',
    browserTitle: 'My Profile',
    activeHref: '',
  },
  '/student-dashboard': {
    page: 'dashboard',
    shellTitle: 'Student Dashboard',
    browserTitle: 'Dashboard',
    activeHref: '/student-dashboard',
  },
  '/my-pc-station': {
    page: 'station',
    shellTitle: 'My PC Station',
    browserTitle: 'My PC Station',
    activeHref: '/my-pc-station',
  },
  '/student/borrow-equipment': {
    page: 'borrow',
    shellTitle: 'Borrow Equipment',
    browserTitle: 'Borrow Equipment',
    activeHref: '/student/borrow-equipment',
    borrowTab: 'borrow',
  },
  '/student-report-equipment': {
    page: 'report',
    shellTitle: 'Report Issue',
    browserTitle: 'Report Issue',
    activeHref: '/student/report-issue',
    reportTab: 'report',
  },
  '/student-audit-history': {
    page: 'audit',
    shellTitle: 'Audit History',
    browserTitle: 'Audit History',
    activeHref: '/student-audit-history',
  },
}

export function normalizeStudentPath(pathname: string) {
  const path = pathname.trim().toLocaleLowerCase().replace(/\/+$/, '')
  return path || '/'
}

export function isStudentWorkspacePath(pathname: string) {
  const path = normalizeStudentPath(pathname)
  return Boolean(routes[path] || [
    '/student/report-issue',
    '/student-report-issue',
    '/student-report-equipment',
    '/report-issue',
    '/student/report-damage',
    '/report-equipment-issue',
    '/student-my-requests',
    '/student/my-requests',
    '/student/dashboard',
    '/student-borrow-equipment',
    '/student/borrow-equipment',
  ].includes(path))
}

export function getStudentWorkspaceRoute(pathname: string, hash = '', search = ''): StudentWorkspaceRoute | null {
  const path = normalizeStudentPath(pathname)
  const normalizedHash = hash.toLocaleLowerCase()
  const query = new URLSearchParams(search)
  if (path === '/student-report-issue' || path === '/student-report-equipment') {
    return {
      ...routes['/student-report-equipment'],
      reportTab: normalizedHash.includes('report') || query.has('maintenanceId') ? 'reports' : 'report',
    }
  }
  if (path === '/student-borrow-equipment') {
    return {
      ...routes['/student/borrow-equipment'],
      borrowTab: normalizedHash.includes('request') || query.has('borrowRecordId') ? 'requests' : 'borrow',
    }
  }
  if (path === '/student-my-requests' || path === '/student/my-requests') {
    return normalizedHash.includes('issue') || normalizedHash.includes('report') || query.has('maintenanceId')
      ? { ...routes['/student-report-equipment'], reportTab: 'reports' }
      : { ...routes['/student/borrow-equipment'], borrowTab: 'requests' }
  }
  if ([
    '/student/report-issue',
    '/report-issue',
    '/student/report-damage',
    '/report-equipment-issue',
  ].includes(path)) {
    return {
      ...routes['/student-report-equipment'],
      reportTab: normalizedHash.includes('report') ? 'reports' : 'report',
    }
  }
  const route = routes[path]
  if (!route) return null
  if (route.page === 'borrow' && normalizedHash.includes('request')) {
    return { ...route, borrowTab: 'requests' }
  }
  return route
}

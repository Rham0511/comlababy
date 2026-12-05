export type AdminPage =
  | 'dashboard'
  | 'maintenance'
  | 'facilities'
  | 'assignment'
  | 'availability'
  | 'borrowed'
  | 'computer-labs'
  | 'reports'
  | 'accomplishments'
  | 'archived'
  | 'audits'
  | 'profile'
  | 'users'
  | 'attendance'

export type AdminRoute = {
  page: AdminPage
  shellTitle: string
  browserTitle: string
  activeHref: string
}

export const adminRoutes: Record<string, AdminRoute> = {
  '/attendance': {
    page: 'attendance',
    shellTitle: 'Attendance Sessions',
    browserTitle: 'Attendance Sessions',
    activeHref: '/attendance',
  },
  '/admin-profile': {
    page: 'profile',
    shellTitle: 'My Profile',
    browserTitle: 'My Profile',
    activeHref: '',
  },
  '/admin-dashboard': {
    page: 'dashboard',
    shellTitle: 'Admin Dashboard',
    browserTitle: 'Admin Dashboard',
    activeHref: '/admin-dashboard',
  },
  '/maintenance-monitoring': {
    page: 'maintenance',
    shellTitle: 'Maintenance Monitoring',
    browserTitle: 'Maintenance Monitoring',
    activeHref: '/maintenance-monitoring',
  },
  '/page/facilities': {
    page: 'facilities',
    shellTitle: 'Facilities & Inventory',
    browserTitle: 'Facilities & Inventory',
    activeHref: '/page/facilities',
  },
  '/equipment-assignment': {
    page: 'assignment',
    shellTitle: 'Facilities & Inventory',
    browserTitle: 'Equipment Assignment',
    activeHref: '/page/facilities',
  },
  '/admin/equipment-availability': {
    page: 'availability',
    shellTitle: 'Facilities & Inventory',
    browserTitle: 'Equipment Availability',
    activeHref: '/page/facilities',
  },
  '/admin/borrow-equipment': {
    page: 'borrowed',
    shellTitle: 'Facilities & Inventory',
    browserTitle: 'Borrowed Equipment',
    activeHref: '/page/facilities',
  },
  '/page/computer-labs': {
    page: 'computer-labs',
    shellTitle: 'Computer Labs',
    browserTitle: 'Computer Labs',
    activeHref: '/page/computer-labs',
  },
  '/page/reports': {
    page: 'reports',
    shellTitle: 'Reports',
    browserTitle: 'Reports',
    activeHref: '/page/reports',
  },
  '/maintenance-reports': {
    page: 'reports',
    shellTitle: 'Maintenance Reports',
    browserTitle: 'Maintenance Reports',
    activeHref: '/page/reports',
  },
  '/technician-accomplishments': {
    page: 'accomplishments',
    shellTitle: 'Technician Accomplishments',
    browserTitle: 'Technician Accomplishments',
    activeHref: '/technician-accomplishments',
  },
  '/archived-records': {
    page: 'archived',
    shellTitle: 'Archived Records',
    browserTitle: 'Archived Records',
    activeHref: '/archived-records',
  },
  '/page/audit-logs': {
    page: 'audits',
    shellTitle: 'Audits',
    browserTitle: 'Audit History',
    activeHref: '/page/audit-logs',
  },
  '/user-management': {
    page: 'users',
    shellTitle: 'User Management',
    browserTitle: 'User Management',
    activeHref: '/user-management',
  },
}

export const adminPathAliases: Record<string, string> = {
  '/admin-user-management': '/user-management',
  '/equipment-inventory': '/page/facilities',
  '/equipment-availability': '/admin/equipment-availability',
  '/borrow-equipment': '/admin/borrow-equipment',
}

export function normalizeAdminPath(pathname: string) {
  const path = pathname.replace(/\/+$/, '')
  return path || '/'
}

export function isAdminWorkspacePath(pathname: string) {
  return Boolean(adminRoutes[normalizeAdminPath(pathname)])
}

export function getAdminWorkspaceTitle(pathname: string) {
  return adminRoutes[normalizeAdminPath(pathname)]?.browserTitle
}

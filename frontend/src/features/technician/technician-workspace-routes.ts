export const technicianWorkspacePath = '/technician-dashboard'

export type TechnicianSection =
  | 'dashboard'
  | 'new-reports'
  | 'equipment-availability'
  | 'borrow-requests'
  | 'accomplishments'
  | 'audits'

export const technicianSections: Array<{
  id: TechnicianSection
  title: string
}> = [
  { id: 'dashboard', title: 'Dashboard' },
  { id: 'new-reports', title: 'Maintenance & Issue Reports' },
  { id: 'equipment-availability', title: 'Equipment Availability' },
  { id: 'borrow-requests', title: 'Borrow Requests' },
  { id: 'accomplishments', title: 'Accomplishment Report' },
  { id: 'audits', title: 'Audits' },
]

export function isTechnicianWorkspacePath(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  return path === technicianWorkspacePath || path === '/technician-profile'
}

export function getTechnicianSection(hash: string): TechnicianSection {
  const section = hash.replace(/^#/, '') as TechnicianSection
  return technicianSections.some((item) => item.id === section) ? section : 'dashboard'
}

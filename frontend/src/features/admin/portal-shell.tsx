import { useState, type ReactNode } from 'react'
import {
  Archive,
  ArrowUpRight,
  Bell,
  Boxes,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardCheck,
  ClipboardList,
  FileClock,
  FileText,
  HandHelping,
  House,
  CalendarCheck,
  LogOut,
  Menu,
  Moon,
  MonitorCog,
  ShieldCheck,
  Sun,
  Users,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import './admin.css'
import RoleHelpChat from './role-help-chat'
import FacultyQrScanAction from '@/features/faculty/faculty-qr-scan-action'
import StudentQrScanAction from '@/features/student/student-qr-scan-action'

export type PortalRole = 'admin' | 'technician' | 'faculty' | 'student'

export type PortalUser = {
  name: string
  email: string
  role: string
  photo: string | null
  campus?: string | null
}

type PortalNavigationItem = {
  label: string
  href: string
  icon: typeof House
}

const portalNavigation: Record<PortalRole, PortalNavigationItem[]> = {
  admin: [
    { label: 'Dashboard', href: '/admin-dashboard', icon: House },
    { label: 'Attendance', href: '/attendance', icon: CalendarCheck },
    { label: 'Maintenance Monitoring', href: '/maintenance-monitoring', icon: Wrench },
    { label: 'Facilities', href: '/page/facilities', icon: Boxes },
    { label: 'Computer Labs', href: '/page/computer-labs', icon: Building2 },
    { label: 'Reports', href: '/page/reports', icon: FileText },
    { label: 'Technician Accomplishments', href: '/technician-accomplishments', icon: ClipboardCheck },
    { label: 'Archived Records', href: '/archived-records', icon: Archive },
    { label: 'User Management', href: '/user-management', icon: Users },
    { label: 'Audits', href: '/page/audit-logs', icon: ShieldCheck },
  ],
  technician: [
    { label: 'Dashboard', href: '/technician-dashboard#dashboard', icon: House },
    { label: 'Maintenance & Issue Reports', href: '/technician-dashboard#new-reports', icon: Wrench },
    { label: 'Equipment Availability', href: '/technician-dashboard#equipment-availability', icon: Boxes },
    { label: 'Borrow Requests', href: '/technician-dashboard#borrow-requests', icon: HandHelping },
    { label: 'Accomplishment Report', href: '/technician-dashboard#accomplishments', icon: ClipboardCheck },
    { label: 'Audits', href: '/technician-dashboard#audits', icon: ClipboardList },
  ],
  faculty: [
    { label: 'Dashboard', href: '/faculty-dashboard', icon: House },
    { label: 'Laboratory Schedules', href: '/faculty-laboratory-schedules', icon: CalendarDays },
    { label: 'My MR Items', href: '/faculty-mir-items', icon: ClipboardList },
    { label: 'Borrow Equipment', href: '/faculty-borrow-equipment', icon: HandHelping },
    { label: 'Report Equipment Issue', href: '/faculty-report-equipment', icon: Wrench },
    { label: 'Audit & History', href: '/faculty-audit-history', icon: FileClock },
  ],
  student: [
    { label: 'Dashboard', href: '/student-dashboard', icon: House },
    { label: 'My PC Station', href: '/my-pc-station', icon: MonitorCog },
    { label: 'Borrow Equipment', href: '/student/borrow-equipment', icon: HandHelping },
    { label: 'Report Issue', href: '/student/report-issue', icon: Wrench },
    { label: 'Audit History', href: '/student-audit-history', icon: FileClock },
  ],
}

const roleLabels: Record<PortalRole, string> = {
  admin: 'Administrator',
  technician: 'Laboratory Technician',
  faculty: 'Faculty Portal',
  student: 'Student Portal',
}

const roleHome: Record<PortalRole, string> = {
  admin: '/admin-dashboard',
  technician: '/technician-dashboard',
  faculty: '/faculty-dashboard',
  student: '/student-dashboard',
}

type PortalShellProps = {
  role: PortalRole
  user: PortalUser
  title: string
  activeHref: string
  children: ReactNode
  notificationCount?: number
  onRefresh?: () => void
  refreshing?: boolean
  profileHref?: string
}

function initialsFor(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'CL'
}

function PortalShell({
  role,
  user,
  title,
  activeHref,
  children,
  notificationCount = 0,
  onRefresh,
  refreshing = false,
  profileHref,
}: PortalShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return window.localStorage.getItem('comlab-main-theme') === 'dark' ? 'dark' : 'light'
    } catch (error) {
      console.error('[PortalShell] Could not read the theme preference.', error)
      return 'light'
    }
  })
  const navigation = portalNavigation[role]
  const userInitials = initialsFor(user.name)
  const portalUser = (
    <div className="portal-user">
      <div aria-hidden="true" className="portal-user-avatar">
        {user.photo && !avatarFailed
          ? <img alt="" onError={() => setAvatarFailed(true)} src={user.photo} />
          : userInitials}
      </div>
      <div className="portal-user-copy">
        <strong>{user.name}</strong>
        <span>{user.role}</span>
      </div>
      <UserRound aria-hidden="true" className="portal-user-icon" size={17} />
    </div>
  )

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light'
    setTheme(nextTheme)
    try {
      window.localStorage.setItem('comlab-main-theme', nextTheme)
    } catch (error) {
      console.error('[PortalShell] Could not save the theme preference.', error)
    }
  }

  return (
    <div className="portal-shell" data-theme={theme}>
      {mobileMenuOpen && (
        <button
          aria-label="Close navigation menu"
          className="portal-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          type="button"
        />
      )}
      <aside
        className={`portal-sidebar${mobileMenuOpen ? ' is-open' : ''}`}
        id="portal-navigation-sidebar"
      >
        <div className="portal-brand">
          <a aria-label="ComLab home" className="portal-brand-home" href={roleHome[role]}>
            <img alt="" className="portal-brand-mark" src="/images/comlab-app-192.png" />
            <span className="portal-brand-copy">
              <strong>Computer Laboratory Facilities</strong>
              <small>Management System</small>
            </span>
          </a>
          <button
            aria-label="Close navigation menu"
            className="portal-sidebar-close"
            onClick={(event) => {
              event.preventDefault()
              setMobileMenuOpen(false)
            }}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <nav aria-label={`${roleLabels[role]} navigation`} className="portal-navigation">
          <span className="portal-navigation-label">Workspace</span>
          {navigation.map((item) => {
            const Icon = item.icon
            const isActive = activeHref === item.href
            return (
              <a
                aria-current={isActive ? 'page' : undefined}
                className={`portal-nav-link${isActive ? ' is-active' : ''}`}
                href={item.href}
                key={item.href}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
                {isActive && <ArrowUpRight aria-hidden="true" className="portal-nav-indicator" size={15} />}
              </a>
            )
          })}
        </nav>
        <div className="portal-sidebar-footer">
          <a className="portal-nav-link portal-logout-link" href="/logout">
            <LogOut aria-hidden="true" size={17} strokeWidth={1.8} />
            <span>Logout</span>
          </a>
        </div>
      </aside>

      <div className="portal-main">
        <header className="portal-header">
          <div className="portal-header-title">
            <button
              aria-controls="portal-navigation-sidebar"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="portal-mobile-menu"
              onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
              type="button"
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div>
              <h1>{title}</h1>
            </div>
          </div>
          <div className="portal-header-actions">
            {onRefresh && (
              <button
                className={`portal-refresh-button${refreshing ? ' is-refreshing' : ''}`}
                disabled={refreshing}
                onClick={onRefresh}
                type="button"
              >
                <ChartNoAxesCombined aria-hidden="true" size={16} />
                <span>{refreshing ? 'Updating…' : 'Refresh data'}</span>
              </button>
            )}
            {role === 'admin' && (
              <a
                aria-label={notificationCount === undefined
                  ? 'Borrow notifications'
                  : `${notificationCount} pending borrow notifications`}
                className="portal-notification-link"
                href="/borrow-equipment"
                title="Borrow requests"
              >
                <Bell aria-hidden="true" size={18} />
                {notificationCount > 0 && <span>{notificationCount > 99 ? '99+' : notificationCount}</span>}
              </a>
            )}
            <button
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              className="portal-theme-button"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              type="button"
            >
              {theme === 'light' ? <Moon aria-hidden="true" size={17} /> : <Sun aria-hidden="true" size={17} />}
            </button>
            {profileHref
              ? <a aria-label="Open my profile" className="portal-user-profile-link" href={profileHref}>{portalUser}</a>
              : portalUser}
          </div>
        </header>
        <main className="portal-content">{children}</main>
      </div>
      {role === 'faculty' && <FacultyQrScanAction />}
      {role === 'student' && <StudentQrScanAction />}
      <RoleHelpChat />
    </div>
  )
}

export default PortalShell

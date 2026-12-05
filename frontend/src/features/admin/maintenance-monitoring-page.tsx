import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Filter,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import PortalShell, { type PortalUser } from './portal-shell'
import './maintenance-monitoring.css'

type MaintenanceRequest = Record<string, unknown> & {
  id: number | string
}

type ReporterRole = 'student' | 'faculty'
type StatusFilter = 'All' | 'In Review' | 'Pending' | 'In Progress' | 'Resolved' | 'Rejected'
type DateFilter = 'All' | 'Today' | 'Last 7 Days' | 'This Week' | 'This Month'
type LoadState = 'loading' | 'ready' | 'error'

const statusFilters: StatusFilter[] = ['All', 'In Review', 'Pending', 'In Progress', 'Resolved', 'Rejected']
const dateFilters: { value: DateFilter; label: string }[] = [
  { value: 'All', label: 'Any time' },
  { value: 'Today', label: 'Today' },
  { value: 'Last 7 Days', label: 'Last 7 days' },
  { value: 'This Week', label: 'This week' },
  { value: 'This Month', label: 'This month' },
]
const pageSize = 5

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return fallback
}

function reporterRole(request: MaintenanceRequest): ReporterRole {
  const reporter = isRecord(request.reporter) ? request.reporter : null
  const role = text(request.reporterRole, text(reporter?.role, 'student')).toLowerCase()
  return role === 'faculty' || role === 'instructor' ? 'faculty' : 'student'
}

function reportStatus(request: MaintenanceRequest) {
  return text(request.status, 'Pending')
}

function getReporterName(request: MaintenanceRequest) {
  return text(request.reporterName, text(isRecord(request.reporter) ? request.reporter.name : '', 'Unknown Reporter'))
}

function getReporterEmail(request: MaintenanceRequest) {
  return text(request.reporterEmail, text(isRecord(request.reporter) ? request.reporter.email : ''))
}

function getReporterPhoto(request: MaintenanceRequest) {
  const reporter = isRecord(request.reporter) ? request.reporter : null
  return text(request.reporterPhoto, text(reporter?.photo, text(request.reporterPhotoUrl)))
}

function getIssueTitle(request: MaintenanceRequest) {
  const title = text(request.issueTitle, 'Equipment issue')
  const equipmentId = text(request.equipmentId)
  if (!equipmentId) return title
  const suffixIndex = title.toLowerCase().lastIndexOf(equipmentId.toLowerCase())
  if (suffixIndex < 0 || suffixIndex + equipmentId.length !== title.length) return title
  return title.slice(0, suffixIndex).replace(/[\s:–—-]+$/, '').trim() || 'Equipment issue'
}

function statusClass(status: string) {
  const classes: Record<string, string> = {
    'In Review': 'is-review',
    Pending: 'is-pending',
    'In Progress': 'is-progress',
    Resolved: 'is-resolved',
    Rejected: 'is-rejected',
    Cancelled: 'is-cancelled',
  }
  return classes[status] || 'is-default'
}

function dateValue(request: MaintenanceRequest) {
  const value = request.dateReported || request.date || request.created_at || request.createdAt
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function formatReportDate(request: MaintenanceRequest) {
  const date = dateValue(request)
  if (!date) return { date: 'Date unavailable', time: '' }
  return {
    date: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date),
    time: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date),
  }
}

function isWithinRange(request: MaintenanceRequest, range: DateFilter) {
  if (range === 'All') return true
  const date = dateValue(request)
  if (!date) return false
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const weekStart = new Date(today)
  const weekday = weekStart.getDay()
  weekStart.setDate(weekStart.getDate() + (weekday === 0 ? -6 : 1 - weekday))
  const nextWeek = new Date(weekStart)
  nextWeek.setDate(nextWeek.getDate() + 7)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1)

  if (range === 'Today') return date >= today && date < tomorrow
  if (range === 'Last 7 Days') {
    const lastSevenDays = new Date(today)
    lastSevenDays.setDate(lastSevenDays.getDate() - 6)
    return date >= lastSevenDays && date <= now
  }
  if (range === 'This Week') return date >= weekStart && date < nextWeek
  return date >= monthStart && date < nextMonth
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'U'
}

async function loadMaintenanceRequests() {
  const response = await fetch('/api/maintenance', {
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
    throw new Error(isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Unable to load maintenance reports (HTTP ${response.status}).`)
  }
  if (!Array.isArray(payload)) throw new Error('The server returned an unrecognized maintenance report list.')
  return payload.filter((item): item is MaintenanceRequest =>
    isRecord(item) && (typeof item.id === 'number' || typeof item.id === 'string'),
  )
}

function Avatar({ name, photo }: { name: string; photo: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span aria-hidden="true" className={`maintenance-avatar${photo && !failed ? ' has-photo' : ''}`}>
      {photo && !failed
        ? <img alt="" onError={() => setFailed(true)} src={photo} />
        : initials(name)}
    </span>
  )
}

type FilterDropdownOption<T extends string> = {
  value: T
  label: string
  count?: number
  dotClass?: string
}

function MaintenanceFilterDropdown<T extends string>({
  kind,
  label,
  value,
  options,
  onChange,
}: {
  kind: 'status' | 'date'
  label: string
  value: T
  options: FilterDropdownOption<T>[]
  onChange: (value: T) => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selectedOption = options[selectedIndex]

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    optionRefs.current[selectedIndex]?.focus()
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open, selectedIndex])

  const handleOptionKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return

    event.preventDefault()
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? options.length - 1
        : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    optionRefs.current[nextIndex]?.focus()
  }

  const wrapperClass = kind === 'status' ? 'maintenance-select-wrap' : 'maintenance-date-select'
  const menuId = `maintenance-${kind}-menu`

  return (
    <div
      className={`${wrapperClass}${open ? ' is-open' : ''}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
      }}
      ref={rootRef}
    >
      {kind === 'status'
        ? <Filter aria-hidden="true" size={16} />
        : <CalendarDays aria-hidden="true" size={16} />}
      <span className="maintenance-filter-select-label">{label}{kind === 'status' ? ':' : ''}</span>
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${kind === 'status' ? 'Status' : 'Date range'} filter: ${selectedOption?.label ?? value}${selectedOption?.count === undefined ? '' : `, ${selectedOption.count} reports`}`}
        className="maintenance-filter-trigger"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault()
            setOpen(true)
          }
        }}
        ref={triggerRef}
        type="button"
      >
        <span className="maintenance-filter-trigger-name">{selectedOption?.label ?? value}</span>
        {selectedOption?.count !== undefined && (
          <span className="maintenance-filter-trigger-count">{selectedOption.count}</span>
        )}
        <ChevronDown aria-hidden="true" className="maintenance-filter-chevron" size={15} />
      </button>
      <div
        aria-label={`Filter by ${kind}`}
        className={`maintenance-filter-menu is-${kind}`}
        hidden={!open}
        id={menuId}
        role="menu"
      >
        <div className="maintenance-filter-menu-heading" role="presentation">
          Filter by {kind === 'status' ? 'status' : 'date range'}
        </div>
        {options.map((option, index) => (
          <button
            aria-checked={value === option.value}
            className={`maintenance-filter-option${value === option.value ? ' is-selected' : ''}`}
            key={option.value}
            onClick={() => {
              onChange(option.value)
              setOpen(false)
              triggerRef.current?.focus()
            }}
            onKeyDown={(event) => handleOptionKeyDown(event, index)}
            ref={(element) => { optionRefs.current[index] = element }}
            role="menuitemradio"
            type="button"
          >
            {option.dotClass && (
              <span aria-hidden="true" className={`maintenance-filter-option-dot ${option.dotClass}`} />
            )}
            <span className="maintenance-filter-option-name">{option.label}</span>
            {option.count !== undefined && (
              <span className="maintenance-filter-option-count">{option.count}</span>
            )}
            {value === option.value && (
              <Check aria-hidden="true" className="maintenance-filter-option-check" size={15} />
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function ReportDetails({
  request,
  onClose,
}: {
  request: MaintenanceRequest
  onClose: () => void
}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const reporter = getReporterName(request)
  const reporterType = reporterRole(request) === 'faculty' ? 'Faculty' : 'Student'
  const reportedDate = dateValue(request)
  const dateLabel = reportedDate
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(reportedDate)
    : 'Date unavailable'
  const location = text(request.laboratoryRoom, text(request.equipmentLocation, text(request.campus, 'Not specified')))
  const details: { label: string; value: string; wide?: boolean }[] = [
    { label: 'Reported issue', value: getIssueTitle(request), wide: true },
    { label: 'Additional details', value: text(request.description, 'No additional details provided.'), wide: true },
    { label: 'Report ID', value: request.id ? `#${request.id}` : 'Not available' },
    { label: 'Equipment', value: text(request.equipmentName, 'Unknown Equipment') },
    { label: 'Equipment ID', value: text(request.equipmentId, 'Not linked') },
    { label: 'Location', value: location },
    { label: 'Reported by', value: reporter },
    { label: 'Reporter email', value: getReporterEmail(request) || 'Not available' },
    { label: 'Reporter type', value: reporterType },
    { label: 'Priority', value: text(request.priority, 'Not set') },
    { label: 'Date reported', value: dateLabel, wide: true },
    { label: 'Assigned technician', value: text(request.technicianName, 'Unassigned') },
    { label: 'Equipment condition', value: text(request.equipmentStatus, 'Not available') },
  ]

  useEffect(() => {
    closeButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="maintenance-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="presentation"
    >
      <section
        aria-labelledby="maintenance-details-title"
        aria-modal="true"
        className="maintenance-details-modal"
        role="dialog"
      >
        <header className="maintenance-modal-header">
          <div>
            <span className="maintenance-eyebrow">Service desk</span>
            <div className="maintenance-modal-title-row">
              <h2 id="maintenance-details-title">Report details</h2>
              <span className={`maintenance-status-badge ${statusClass(reportStatus(request))}`}>
                {reportStatus(request)}
              </span>
            </div>
          </div>
          <button aria-label="Close report details" className="maintenance-close-button" onClick={onClose} ref={closeButton} type="button">
            <X size={19} />
          </button>
        </header>
        <div className="maintenance-details-content">
          <div className="maintenance-details-grid">
            {details.map(({ label, value, wide }) => (
              <div className={`maintenance-detail-card${wide ? ' is-wide is-accent' : ''}`} key={label}>
                <span>{label}</span>
                <strong>
                  {label === 'Reported by'
                    ? <><Avatar name={reporter} photo={getReporterPhoto(request)} />{reporter}</>
                    : value}
                </strong>
              </div>
            ))}
          </div>
        </div>
        <footer className="maintenance-modal-footer">
          <button className="maintenance-button-secondary" onClick={onClose} type="button">Close</button>
        </footer>
      </section>
    </div>
  )
}

function MaintenanceMonitoringPage({ embedded = false }: { embedded?: boolean }) {
  const [auth, setAuth] = useState<
    | { status: 'loading' }
    | { status: 'denied'; message: string }
    | { status: 'ready'; user: PortalUser }
  >({ status: 'loading' })
  const [requests, setRequests] = useState<MaintenanceRequest[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [activeRole, setActiveRole] = useState<ReporterRole>('student')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [dateFilter, setDateFilter] = useState<DateFilter>('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedReport, setSelectedReport] = useState<MaintenanceRequest | null>(null)
  const deepLinkHandled = useRef(false)

  const fetchReports = useCallback(async () => {
    try {
      const nextRequests = await loadMaintenanceRequests()
      setRequests(nextRequests)
      setErrorMessage('')
      setLoadState('ready')
      setLastUpdated(new Date())

      if (!deepLinkHandled.current) {
        deepLinkHandled.current = true
        const maintenanceId = new URLSearchParams(window.location.search).get('maintenanceId')
        const request = maintenanceId
          ? nextRequests.find((item) => String(item.id) === maintenanceId)
          : null
        if (request && maintenanceId) {
          const role = reporterRole(request)
          const roleRequests = nextRequests.filter((item) => reporterRole(item) === role)
          setActiveRole(role)
          setStatusFilter('All')
          setDateFilter('All')
          setSearch(maintenanceId)
          const requestIndex = roleRequests.findIndex((item) => String(item.id) === maintenanceId)
          setPage(Math.max(1, Math.floor(requestIndex / pageSize) + 1))
          setSelectedReport(request)
          const url = new URL(window.location.href)
          url.searchParams.delete('maintenanceId')
          window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
        }
      }
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load maintenance reports.'
      setErrorMessage(message)
      setLoadState('error')
      return false
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadContext = async () => {
      try {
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
          throw new Error(isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'Please sign in again.')
        }
        if (!response.ok || !isRecord(payload) || !isRecord(payload.user)) {
          throw new Error(isRecord(payload) && typeof payload.error === 'string'
            ? payload.error
            : 'Unable to verify administrator access.')
        }
        const user = payload.user
        if (typeof user.name !== 'string' || typeof user.email !== 'string' || typeof user.role !== 'string') {
          throw new Error('The server returned incomplete administrator details.')
        }
        if (!active) return
        setAuth({
          status: 'ready',
          user: {
            name: user.name,
            email: user.email,
            role: user.role,
            photo: typeof user.photo === 'string' ? user.photo : null,
            campus: typeof user.campus === 'string' ? user.campus : null,
          },
        })
        await fetchReports()
      } catch (error) {
        if (!active) return
        setAuth({
          status: 'denied',
          message: error instanceof Error ? error.message : 'Unable to verify administrator access.',
        })
      }
    }
    void loadContext()
    return () => { active = false }
  }, [fetchReports])

  const scopedRequests = useMemo(() =>
    requests.filter((request) => reporterRole(request) === activeRole),
  [requests, activeRole])

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      All: scopedRequests.length,
      'In Review': 0,
      Pending: 0,
      'In Progress': 0,
      Resolved: 0,
      Rejected: 0,
    }
    scopedRequests.forEach((request) => {
      const status = reportStatus(request)
      if (status in counts && status !== 'All') counts[status as Exclude<StatusFilter, 'All'>] += 1
    })
    return counts
  }, [scopedRequests])

  const roleCounts = useMemo(() => ({
    student: requests.filter((request) => reporterRole(request) === 'student').length,
    faculty: requests.filter((request) => reporterRole(request) === 'faculty').length,
  }), [requests])

  const visibleRequests = useMemo(() => {
    const query = search.trim().toLowerCase()
    return scopedRequests.filter((request) => {
      const matchesSearch = !query || [
        request.id,
        request.equipmentId,
        request.equipmentName,
        getReporterName(request),
        getReporterEmail(request),
        request.technicianName,
        request.issueTitle,
        request.description,
        request.laboratoryRoom,
        request.equipmentLocation,
        request.campus,
      ].some((value) => String(value || '').toLowerCase().includes(query))
      return matchesSearch &&
        (statusFilter === 'All' || reportStatus(request) === statusFilter) &&
        isWithinRange(request, dateFilter)
    })
  }, [scopedRequests, search, statusFilter, dateFilter])

  const totalPages = Math.max(1, Math.ceil(visibleRequests.length / pageSize))
  const activePage = Math.min(page, totalPages)
  const currentRequests = visibleRequests.slice((activePage - 1) * pageSize, activePage * pageSize)
  const lastUpdatedLabel = lastUpdated
    ? `Last updated: ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(lastUpdated)}`
    : 'Not refreshed yet'

  const refresh = useCallback(async () => {
    if (refreshing) return
    setRefreshing(true)
    const succeeded = await fetchReports()
    setRefreshing(false)
    if (!succeeded) setLoadState('error')
  }, [fetchReports, refreshing])

  useEffect(() => {
    const handleWorkspaceRefresh = () => void refresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refresh])

  const updateRole = (role: ReporterRole) => {
    setActiveRole(role)
    setPage(1)
  }

  const updateStatus = (status: StatusFilter) => {
    setStatusFilter(status)
    setPage(1)
  }

  const updateDate = (range: DateFilter) => {
    setDateFilter(range)
    setPage(1)
  }

  if (auth.status === 'loading') {
    return <div className="admin-access-state" role="status"><span className="admin-loading-spinner" /><strong>Verifying administrator access…</strong></div>
  }

  if (auth.status === 'denied') {
    return (
      <div className="admin-access-state">
        <div className="admin-access-card">
          <AlertCircle aria-hidden="true" size={28} />
          <h1>Maintenance monitoring unavailable</h1>
          <p>{auth.message}</p>
          <a href="/">Return to ComLab</a>
        </div>
      </div>
    )
  }

  const content = (
    <>
      <section aria-label="Maintenance service desk" className="maintenance-panel">
        <header className="maintenance-toolbar-heading">
          <div className="maintenance-tab-group">
            <span className="maintenance-eyebrow">Service desk</span>
            <div aria-label="Maintenance reports by reporter" className="maintenance-role-tabs" role="tablist">
              <button
                aria-selected={activeRole === 'student'}
                className="maintenance-role-tab"
                onClick={() => updateRole('student')}
                role="tab"
                type="button"
              >
                <span>Student Reports</span>
                <span className="maintenance-tab-count">{roleCounts.student}</span>
              </button>
              <button
                aria-selected={activeRole === 'faculty'}
                className="maintenance-role-tab"
                onClick={() => updateRole('faculty')}
                role="tab"
                type="button"
              >
                <span>Faculty Reports</span>
                <span className="maintenance-tab-count">{roleCounts.faculty}</span>
              </button>
            </div>
          </div>
          <div className="maintenance-refresh-meta">
            <span aria-live="polite">{lastUpdatedLabel}</span>
            <button
              aria-label="Refresh maintenance reports"
              className={`maintenance-refresh-button${refreshing ? ' is-refreshing' : ''}`}
              disabled={refreshing}
              onClick={() => void refresh()}
              type="button"
            >
              <RefreshCw aria-hidden="true" size={17} />
            </button>
          </div>
        </header>

        <div className="maintenance-filters">
          <label className="maintenance-search">
            <Search aria-hidden="true" size={18} />
            <span className="sr-only">Search equipment, reporter, or issue</span>
            <input
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search equipment, reporter, or issue"
              type="search"
              value={search}
            />
            {search && (
              <button aria-label="Clear search" onClick={() => { setSearch(''); setPage(1) }} type="button">
                <X size={16} />
              </button>
            )}
          </label>
          <MaintenanceFilterDropdown
            kind="status"
            label="Status"
            onChange={updateStatus}
            options={statusFilters.map((status) => ({
              value: status,
              label: status,
              count: statusCounts[status],
              dotClass: status === 'All' ? 'is-all' : statusClass(status),
            }))}
            value={statusFilter}
          />
          <MaintenanceFilterDropdown
            kind="date"
            label="Date range"
            onChange={updateDate}
            options={dateFilters}
            value={dateFilter}
          />
        </div>

        {errorMessage && (
          <div className="maintenance-error" role="alert">
            <AlertCircle aria-hidden="true" size={18} />
            <span>{errorMessage}</span>
            <button onClick={() => void refresh()} type="button">Try again</button>
          </div>
        )}

        <div aria-label="Maintenance reports table" className="maintenance-table-scroll" role="region" tabIndex={0}>
          <table className="maintenance-table">
            <thead>
              <tr>
                <th scope="col">Reported by</th>
                <th scope="col">Equipment</th>
                <th scope="col">Date reported</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {loadState === 'loading' ? (
                <tr><td className="maintenance-empty-cell" colSpan={5}>Loading maintenance reports…</td></tr>
              ) : loadState === 'error' && !requests.length ? (
                <tr><td className="maintenance-empty-cell" colSpan={5}>Maintenance reports could not be loaded.</td></tr>
              ) : currentRequests.length === 0 ? (
                <tr><td className="maintenance-empty-cell" colSpan={5}>No maintenance reports match your filters. Try changing the search or filters.</td></tr>
              ) : currentRequests.map((request) => {
                const reporter = getReporterName(request)
                const date = formatReportDate(request)
                const equipmentName = text(request.equipmentName, 'Unknown Equipment')
                const equipmentId = text(request.equipmentId)
                const location = text(request.laboratoryRoom, text(request.equipmentLocation))
                return (
                  <tr key={String(request.id)}>
                    <td>
                      <div className="maintenance-reporter">
                        <Avatar name={reporter} photo={getReporterPhoto(request)} />
                        <span className="maintenance-reporter-copy">
                          <strong title={reporter}>{reporter}</strong>
                          {getReporterEmail(request) && <small title={getReporterEmail(request)}>{getReporterEmail(request)}</small>}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="maintenance-equipment">
                        <strong title={equipmentName}>{equipmentName}</strong>
                        <span>{equipmentId || location || 'Equipment details unavailable'}</span>
                        {equipmentId && location && <small><MapPin size={12} />{location}</small>}
                      </div>
                    </td>
                    <td className="maintenance-reported-date">
                      <strong>{date.date}</strong>
                      {date.time && <span><Clock3 size={12} />{date.time}</span>}
                    </td>
                    <td><span className={`maintenance-status-badge ${statusClass(reportStatus(request))}`}>{reportStatus(request)}</span></td>
                    <td>
                      <button
                        aria-label={`View details for ${equipmentName} report`}
                        className="maintenance-view-button"
                        onClick={() => setSelectedReport(request)}
                        type="button"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <footer className="maintenance-table-footer">
          <span aria-live="polite">
            {visibleRequests.length
              ? `Showing ${(activePage - 1) * pageSize + 1}–${Math.min(activePage * pageSize, visibleRequests.length)} of ${visibleRequests.length}`
              : 'Showing 0 of 0'}
          </span>
          {totalPages > 1 && (
            <nav aria-label="Maintenance report pages" className="maintenance-pagination">
              <button
                aria-label="Previous page"
                disabled={activePage === 1}
                onClick={() => setPage(activePage - 1)}
                type="button"
              >
                <ChevronLeft size={15} /> Previous
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1)
                .filter((number) => totalPages <= 7 || number === 1 || number === totalPages || Math.abs(number - activePage) <= 1)
                .map((number, index, list) => (
                  <span className="maintenance-page-item" key={number}>
                    {index > 0 && list[index - 1] !== number - 1 && <span aria-hidden="true">…</span>}
                    <button
                      aria-current={activePage === number ? 'page' : undefined}
                      className={activePage === number ? 'is-active' : ''}
                      onClick={() => setPage(number)}
                      type="button"
                    >
                      {number}
                    </button>
                  </span>
                ))}
              <button
                aria-label="Next page"
                disabled={activePage === totalPages}
                onClick={() => setPage(activePage + 1)}
                type="button"
              >
                Next <ChevronRight size={15} />
              </button>
            </nav>
          )}
        </footer>
      </section>

      {selectedReport && <ReportDetails onClose={() => setSelectedReport(null)} request={selectedReport} />}
    </>
  )
  return embedded ? content : (
    <PortalShell
      activeHref="/maintenance-monitoring"
      role="admin"
      title="Maintenance Monitoring"
      user={auth.user}
    >
      {content}
    </PortalShell>
  )
}

export default MaintenanceMonitoringPage

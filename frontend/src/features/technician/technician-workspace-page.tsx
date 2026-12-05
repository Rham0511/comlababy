import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  FileText,
  HandHelping,
  History,
  LoaderCircle,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react'
import PortalShell, { type PortalUser } from '@/features/admin/portal-shell'
import ProfileSettingsPage from '@/features/account/profile-settings-page'
import {
  getTechnicianSection,
  technicianSections,
  technicianWorkspacePath,
  type TechnicianSection,
} from './technician-workspace-routes'
import './technician-workspace.css'

type DataRow = Record<string, unknown>
type BorrowAction = 'approve' | 'reject' | 'release' | 'return' | 'mark-lost'

class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function isRecord(value: unknown): value is DataRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim() || fallback
    : fallback
}

function field(record: DataRow, ...keys: string[]) {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null && record[key] !== '') return record[key]
  }
  return undefined
}

function nestedRecord(record: DataRow, key: string): DataRow {
  return isRecord(record[key]) ? record[key] : {}
}

function recordsFrom(payload: unknown, ...keys: string[]): DataRow[] {
  if (Array.isArray(payload)) return payload.filter(isRecord)
  if (!isRecord(payload)) return []
  for (const key of keys) {
    if (Array.isArray(payload[key])) return (payload[key] as unknown[]).filter(isRecord)
  }
  return []
}

async function requestJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
  })
  const contentType = response.headers.get('content-type') || ''
  let payload: unknown
  if (contentType.includes('application/json')) {
    payload = await response.json()
  } else {
    const body = await response.text()
    if (response.ok) throw new Error(`The server returned an unexpected response (HTTP ${response.status}).`)
    payload = body
  }
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : isRecord(payload) && typeof payload.message === 'string'
        ? payload.message
        : `Request failed (HTTP ${response.status}).`
    throw new ApiError(message, response.status)
  }
  return payload
}

function asRows(payload: unknown, ...keys: string[]) {
  return recordsFrom(payload, ...keys)
}

function getStatus(record: DataRow) {
  return text(field(record, 'status', 'maintenanceStatus', 'availability'), 'Unknown')
}

function normalizeStatus(value: string) {
  return value.toLowerCase().replace(/[_-]+/g, ' ').trim()
}

function getEquipment(record: DataRow) {
  return nestedRecord(record, 'equipment')
}

function getEquipmentName(record: DataRow) {
  const equipment = getEquipment(record)
  return text(field(record, 'equipmentName', 'name'), text(field(equipment, 'name', 'equipmentName'), 'Equipment'))
}

function getEquipmentId(record: DataRow) {
  const equipment = getEquipment(record)
  return text(field(record, 'equipmentId', 'assetId', 'assetTag'), text(field(equipment, 'equipmentId', 'assetId'), '—'))
}

function getReportDescription(record: DataRow) {
  return text(field(record, 'description', 'issueDescription', 'details', 'reportDescription'), 'No issue description provided.')
}

function getReportCategory(record: DataRow) {
  return text(field(record, 'category', 'issueType', 'reportType'), 'Equipment issue')
}

function getReporter(record: DataRow) {
  const reporter = nestedRecord(record, 'reporter')
  return text(field(record, 'reporterName', 'student_name', 'reportedByName'), text(field(reporter, 'name', 'fullName'), 'Unknown reporter'))
}

function formatDate(value: unknown, withTime = false) {
  const valueText = text(value)
  if (!valueText) return '—'
  const date = new Date(valueText)
  if (Number.isNaN(date.getTime())) return valueText
  return date.toLocaleString(undefined, withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' })
}

function getStatusClass(status: string) {
  const normalized = normalizeStatus(status)
  if (['resolved', 'returned', 'approved', 'serviceable', 'available', 'completed', 'submitted'].includes(normalized)) return 'is-good'
  if (['pending', 'in review', 'in progress', 'borrowed', 'under maintenance', 'overdue'].includes(normalized)) return 'is-warn'
  if (['rejected', 'cancelled', 'unserviceable', 'unavailable', 'lost', 'damaged'].includes(normalized)) return 'is-bad'
  return 'is-neutral'
}

function getTodayDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function getManilaDateKey(value: unknown) {
  const date = value instanceof Date ? value : new Date(text(value))
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Manila',
    year: 'numeric',
  }).formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  return year && month && day ? `${year}-${month}-${day}` : ''
}

function isResolved(record: DataRow) {
  return normalizeStatus(getStatus(record)) === 'resolved'
}

function getBorrowStatus(record: DataRow) {
  const status = text(record.status, 'Pending')
  if (normalizeStatus(text(record.effectiveStatus)) === 'overdue') return 'Overdue'
  const due = text(field(record, 'expectedReturnDate', 'returnDate'))
  if (normalizeStatus(status) === 'borrowed' && due) {
    const dueDate = new Date(`${due.slice(0, 10)}T${text(record.expectedReturnTime, '23:59')}`)
    if (!Number.isNaN(dueDate.getTime()) && dueDate.getTime() < Date.now()) return 'Overdue'
  }
  return status
}

function getSummary(payload: unknown) {
  if (typeof payload !== 'string') return {}
  try {
    const parsed: unknown = JSON.parse(payload)
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`tw-status ${getStatusClass(status)}`}>{status}</span>
}

function StatCard({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  detail?: string
}) {
  return (
    <article className="tw-stat-card">
      <span className="tw-stat-icon">{icon}</span>
      <span className="tw-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </article>
  )
}

function DashboardSummaryCard({
  icon,
  title,
  metrics,
}: {
  icon: ReactNode
  title: string
  metrics: Array<{ label: string; value: number }>
}) {
  return (
    <article className="tw-dashboard-card">
      <header className="tw-dashboard-card-header">
        <span className="tw-dashboard-card-icon">{icon}</span>
        <h3>{title}</h3>
      </header>
      <dl className="tw-dashboard-metrics">
        {metrics.map((metric, index) => (
          <div className={`tw-dashboard-metric${index === 0 ? ' is-primary' : ''}`} key={metric.label}>
            <dt>{metric.label}</dt>
            <dd>{metric.value}</dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="tw-section-heading">
      <div>
        <span className="tw-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  )
}

function DialogFrame({
  title,
  onClose,
  children,
  className = '',
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  className?: string
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div
      className="tw-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="presentation"
    >
      <section aria-label={title} aria-modal="true" className={`tw-dialog ${className}`.trim()} role="dialog" tabIndex={-1}>
        <header className="tw-dialog-header">
          <div>
            <span className="tw-eyebrow">Technician workspace</span>
            <h2>{title}</h2>
          </div>
          <button aria-label="Close dialog" className="tw-icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <div className="tw-dialog-body">{children}</div>
      </section>
    </div>
  )
}

function MaintenanceDetailsDialog({
  report,
  onClose,
  onResolve,
  resolveError,
}: {
  report: DataRow
  onClose: () => void
  onResolve: (report: DataRow) => void
  resolveError: string
}) {
  const equipment = getEquipment(report)
  const status = getStatus(report)
  const canResolve = normalizeStatus(status) === 'in progress'
  const details = [
    ['Issue type', getReportCategory(report)],
    ['Priority', text(field(report, 'priority'), 'Normal')],
    ['Reported by', getReporter(report)],
    ['Campus', text(field(report, 'campus'), text(equipment.campus, '—'))],
    ['Laboratory / room', text(field(report, 'laboratoryRoom', 'location'), text(field(equipment, 'laboratoryRoom', 'location'), '—'))],
    ['Reported', formatDate(field(report, 'dateReported', 'created_at', 'createdAt', 'date'), true)],
    ['Resolved by', text(field(report, 'resolvedBy'), '—')],
  ]

  return (
    <DialogFrame onClose={onClose} title={`${getReportCategory(report)} · ${getEquipmentId(report)}`}>
      <div className="tw-detail-summary">
        <div>
          <span>Equipment</span>
          <strong>{getEquipmentName(report)}</strong>
          <small>{getEquipmentId(report)} · {text(field(report, 'campus'), text(equipment.campus, 'Campus not set'))}</small>
        </div>
        <StatusBadge status={status} />
      </div>
      <div className="tw-detail-grid">
        {details.map(([label, value]) => (
          <div className="tw-detail-item" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
        <div className="tw-detail-description">
          <span>Issue details</span>
          <p>{getReportDescription(report)}</p>
        </div>
      </div>
      {resolveError && <div className="tw-alert is-error" role="alert">{resolveError}</div>}
      {canResolve && <footer className="tw-detail-actions">
        <p>Mark this request resolved after the repair has been completed.</p>
        <button className="tw-button tw-button-primary" onClick={() => onResolve(report)} type="button"><CheckCircle2 size={16} /> Mark as resolved</button>
      </footer>}
    </DialogFrame>
  )
}

function DashboardSection({
  reports,
  borrowRecords,
  equipment,
  onOpenReport,
  onNavigate,
  onResolve,
}: {
  reports: DataRow[]
  borrowRecords: DataRow[]
  equipment: DataRow[]
  onOpenReport: (report: DataRow) => void
  onNavigate: (section: TechnicianSection) => void
  onResolve: (report: DataRow) => void
}) {
  const pendingReports = reports.filter((report) => normalizeStatus(getStatus(report)) === 'pending').length
  const inProgress = reports.filter((report) => normalizeStatus(getStatus(report)) === 'in progress').length
  const resolvedToday = reports.filter((report) => isResolved(report)
    && getManilaDateKey(field(report, 'dateResolved', 'resolvedDate')) === getManilaDateKey(new Date())).length
  const resolvedReports = reports.filter(isResolved).length
  const borrowed = borrowRecords.filter((record) => ['borrowed', 'overdue'].includes(normalizeStatus(getBorrowStatus(record)))).length
  const pendingBorrows = borrowRecords.filter((record) => normalizeStatus(getBorrowStatus(record)) === 'pending').length
  const approved = borrowRecords.filter((record) => normalizeStatus(getBorrowStatus(record)) === 'approved').length
  const reporterType = (report: DataRow) => normalizeStatus(text(field(report, 'reporterRole', 'role', 'userRole'), 'Other'))
  const students = reports.filter((report) => reporterType(report) === 'student').length
  const faculty = reports.filter((report) => ['faculty', 'instructor'].includes(reporterType(report))).length
  const serviceable = equipment.filter((item) => normalizeStatus(getStatus(item)) === 'serviceable').length
  const unserviceable = equipment.filter((item) => normalizeStatus(getStatus(item)) === 'unserviceable').length
  const underMaintenance = equipment.filter((item) => normalizeStatus(getStatus(item)) === 'under maintenance').length
  const recent = [...reports].sort((a, b) => {
    const aDate = new Date(text(field(a, 'dateReported', 'created_at', 'createdAt', 'date'))).getTime() || 0
    const bDate = new Date(text(field(b, 'dateReported', 'created_at', 'createdAt', 'date'))).getTime() || 0
    return bDate - aDate
  }).slice(0, 5)

  return (
    <div className="tw-page">
      <SectionHeading
        eyebrow="Technician workspace"
        title="Dashboard"
      />
      <div className="tw-dashboard-summary-grid">
        <DashboardSummaryCard icon={<Wrench size={20} />} title="Maintenance Reports" metrics={[
          { label: 'Pending Reports', value: pendingReports },
          { label: 'In Progress Repairs', value: inProgress },
          { label: 'Resolved Today', value: resolvedToday },
          { label: 'Total Resolved', value: resolvedReports },
        ]} />
        <DashboardSummaryCard icon={<HandHelping size={20} />} title="Borrow Equipment" metrics={[
          { label: 'Total Borrow Records', value: borrowRecords.length },
          { label: 'Currently Borrowed', value: borrowed },
          { label: 'Pending Requests', value: pendingBorrows },
          { label: 'Approved / For Release', value: approved },
        ]} />
        <DashboardSummaryCard icon={<Package size={20} />} title="Total Equipment" metrics={[
          { label: 'Total Equipment', value: equipment.length },
          { label: 'Serviceable', value: serviceable },
          { label: 'Unserviceable', value: unserviceable },
          { label: 'Under Maintenance', value: underMaintenance },
        ]} />
        <DashboardSummaryCard icon={<AlertTriangle size={20} />} title="Reported Issues" metrics={[
          { label: 'Incoming Reports', value: reports.length },
          { label: 'Student Reports', value: students },
          { label: 'Faculty Reports', value: faculty },
          { label: 'Other Reporters', value: reports.length - students - faculty },
        ]} />
      </div>

      <section className="tw-panel">
        <div className="tw-panel-heading">
          <div>
            <h3>Recent reports</h3>
            <p>Latest equipment issues reported to your campus.</p>
          </div>
          <button className="tw-button tw-button-secondary" onClick={() => onNavigate('new-reports')} type="button">View all reports <ArrowRight size={15} /></button>
        </div>
        <div className="tw-table-wrap">
          <table className="tw-table">
            <thead><tr><th>Equipment / ID</th><th>Issue details</th><th>Reported by</th><th>Status</th><th>Reported</th><th>Action</th></tr></thead>
            <tbody>
              {recent.length ? recent.map((report) => (
                <tr key={text(field(report, 'id', 'maintenanceId'))}>
                  <td><strong>{getEquipmentName(report)}</strong><small>{getEquipmentId(report)}</small></td>
                  <td><strong>{getReportCategory(report)}</strong><small className="tw-cell-ellipsis">{getReportDescription(report)}</small></td>
                  <td>{getReporter(report)}</td>
                  <td><StatusBadge status={getStatus(report)} /></td>
                  <td>{formatDate(field(report, 'dateReported', 'created_at', 'createdAt', 'date'), true)}</td>
                  <td className="tw-row-actions">
                    <button aria-label="View report details" className="tw-icon-button" onClick={() => onOpenReport(report)} title="View report" type="button"><Eye size={16} /></button>
                    {normalizeStatus(getStatus(report)) === 'in progress' && (
                      <button className="tw-button tw-button-small tw-button-primary" onClick={() => onResolve(report)} type="button"><Check size={14} /> Resolve</button>
                    )}
                  </td>
                </tr>
              )) : <tr><td className="tw-empty" colSpan={6}>No maintenance reports are available.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="tw-quick-links">
          <button onClick={() => onNavigate('equipment-availability')} type="button"><Box size={16} /> Browse inventory</button>
          <button onClick={() => onNavigate('borrow-requests')} type="button"><HandHelping size={16} /> Review borrow requests</button>
          <button onClick={() => onNavigate('accomplishments')} type="button"><FileText size={16} /> Prepare service report <ArrowRight size={14} /></button>
        </div>
      </section>
    </div>
  )
}

function MaintenanceSection({
  reports,
  onOpenReport,
  onStatus,
}: {
  reports: DataRow[]
  onOpenReport: (report: DataRow) => void
  onStatus: (report: DataRow, status: string) => void
}) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [labFilter, setLabFilter] = useState('all')
  const [currentPage, setPage] = useState(1)
  const pageSize = 10
  const labs = useMemo(() => [...new Set(reports.map((report) => text(field(report, 'laboratoryRoom', 'location', 'labName'))).filter(Boolean))].sort(), [reports])
  const filtered = useMemo(() => reports.filter((report) => {
    const equipment = getEquipment(report)
    const searchable = [
      getEquipmentName(report),
      getEquipmentId(report),
      getReporter(report),
      getReportCategory(report),
      getReportDescription(report),
      text(field(report, 'laboratoryRoom', 'location'), text(field(equipment, 'laboratoryRoom', 'location'))),
    ].join(' ').toLowerCase()
    const priority = normalizeStatus(text(report.priority, 'normal'))
    const room = text(field(report, 'laboratoryRoom', 'location'), text(field(equipment, 'laboratoryRoom', 'location')))
    return (!query || searchable.includes(query.toLowerCase().trim()))
      && (statusFilter === 'all' || normalizeStatus(getStatus(report)) === statusFilter)
      && (priorityFilter === 'all' || priority === priorityFilter)
      && (labFilter === 'all' || room === labFilter)
  }), [labFilter, priorityFilter, query, reports, statusFilter])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const page = Math.min(currentPage, pageCount)
  const visibleReports = filtered.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="tw-page">
      <SectionHeading description="Review reports, check the reported issue, and update repair progress." eyebrow="Service desk" title="Maintenance requests" />
      <div className="tw-stat-grid tw-stat-grid-five">
        {([
          ['Matching reports', filtered.length, <ClipboardList key="matching" size={17} />],
          ['In review', reports.filter((item) => normalizeStatus(getStatus(item)) === 'in review').length, <Eye key="review" size={17} />],
          ['Pending', reports.filter((item) => normalizeStatus(getStatus(item)) === 'pending').length, <Clock3 key="pending" size={17} />],
          ['In progress', reports.filter((item) => normalizeStatus(getStatus(item)) === 'in progress').length, <Wrench key="in-progress" size={17} />],
          ['Resolved', reports.filter(isResolved).length, <CheckCircle2 key="resolved" size={17} />],
        ] as Array<[string, number, ReactNode]>).map(([label, value, icon]) => (
          <StatCard icon={icon} key={label} label={label} value={value} />
        ))}
      </div>
      <section className="tw-panel">
        <div className="tw-toolbar">
          <label className="tw-search"><Search size={16} /><input aria-label="Search maintenance reports" onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Search equipment, issue, or reporter" value={query} /></label>
          <label className="tw-filter"><span>Status</span><select onChange={(event) => { setPage(1); setStatusFilter(event.target.value) }} value={statusFilter}>
            <option value="all">All statuses</option><option value="in review">In review</option><option value="pending">Pending</option><option value="in progress">In progress</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option>
          </select></label>
          <label className="tw-filter"><span>Priority</span><select onChange={(event) => { setPage(1); setPriorityFilter(event.target.value) }} value={priorityFilter}>
            <option value="all">All priorities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select></label>
          <label className="tw-filter"><span>Laboratory</span><select onChange={(event) => { setPage(1); setLabFilter(event.target.value) }} value={labFilter}>
            <option value="all">All laboratories</option>{labs.map((lab) => <option key={lab} value={lab}>{lab}</option>)}
          </select></label>
        </div>
        <div className="tw-table-wrap">
          <table className="tw-table">
            <thead><tr><th>Equipment & issue</th><th>Reported by</th><th>Status</th><th>Reported</th><th>Action</th></tr></thead>
            <tbody>
              {visibleReports.map((report) => {
                const normalized = normalizeStatus(getStatus(report))
                return (
                  <tr key={text(field(report, 'id', 'maintenanceId'))}>
                    <td><strong>{getEquipmentId(report)} · {getEquipmentName(report)}</strong><small>{getReportCategory(report)} · {text(field(report, 'laboratoryRoom', 'location'), 'Location not set')}</small><small className="tw-cell-ellipsis">{getReportDescription(report)}</small></td>
                    <td>{getReporter(report)}<small>{text(field(report, 'reporterRole', 'userRole'), 'User')}</small></td>
                    <td><StatusBadge status={getStatus(report)} /></td>
                    <td>{formatDate(field(report, 'dateReported', 'created_at', 'createdAt', 'date'), true)}</td>
                    <td className="tw-row-actions">
                      <button aria-label="View report details" className="tw-icon-button" onClick={() => onOpenReport(report)} title="View details" type="button"><Eye size={16} /></button>
                      {normalized === 'in review' && <button className="tw-button tw-button-small tw-button-secondary" onClick={() => onStatus(report, 'Pending')} type="button"><Check size={14} /> Verify</button>}
                      {normalized === 'pending' && <button className="tw-button tw-button-small tw-button-secondary" onClick={() => onStatus(report, 'In Progress')} type="button">Start</button>}
                      {normalized === 'in progress' && <button className="tw-button tw-button-small tw-button-primary" onClick={() => onStatus(report, 'Resolved')} type="button"><Check size={14} /> Resolve</button>}
                    </td>
                  </tr>
                )
              })}
              {!filtered.length && <tr><td className="tw-empty" colSpan={5}>No maintenance requests match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="tw-pagination">
          <span aria-live="polite">{filtered.length ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} of ${filtered.length} requests` : 'No reports to display'}</span>
          <div>
            <button aria-label="Previous maintenance reports page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button">Previous</button>
            <span>Page {page} of {pageCount}</span>
            <button aria-label="Next maintenance reports page" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} type="button">Next</button>
          </div>
        </div>
      </section>
    </div>
  )
}

function EquipmentHistoryDialog({ equipment, onClose }: { equipment: DataRow; onClose: () => void }) {
  const [payload, setPayload] = useState<DataRow | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    const equipmentId = getEquipmentId(equipment)
    void requestJson(`/api/equipment-availability/${encodeURIComponent(equipmentId)}/history`)
      .then((result) => {
        if (active && isRecord(result)) setPayload(result)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load borrowing history.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [equipment])

  const summary = isRecord(payload?.summary) ? payload.summary : {}
  const history = recordsFrom(payload?.history)
  return (
    <DialogFrame onClose={onClose} title={`Borrowing history · ${getEquipmentId(equipment)}`}>
      <p className="tw-dialog-intro">{getEquipmentName(equipment)} · {text(field(equipment, 'laboratoryRoom'), 'Laboratory not specified')}</p>
      <div className="tw-stat-grid tw-history-stats">
        {[
          ['Total borrowed', summary.totalBorrowed],
          ['Returned', summary.returned],
          ['Overdue', summary.overdue],
          ['Lost', summary.lost],
        ].map(([label, value]) => <div className="tw-mini-stat" key={String(label)}><span>{String(label)}</span><strong>{text(value, '0')}</strong></div>)}
      </div>
      {loading ? <div className="tw-state"><LoaderCircle className="tw-spin" size={18} /> Loading borrowing history…</div>
        : error ? <div className="tw-alert is-error" role="alert">{error}</div>
          : <div className="tw-table-wrap"><table className="tw-table">
            <thead><tr><th>Borrower</th><th>Borrowed</th><th>Expected return</th><th>Returned</th><th>Status</th></tr></thead>
            <tbody>{history.map((record) => <tr key={text(record.id)}><td><strong>{text(record.borrowerName, '—')}</strong><small>{text(record.borrowerType, 'Borrower')}</small></td><td>{formatDate(record.borrowDate)} {text(record.borrowStartTime)}</td><td>{formatDate(record.expectedReturnDate)} {text(record.expectedReturnTime)}</td><td>{formatDate(record.returnDate)} {text(record.returnTime)}</td><td><StatusBadge status={text(record.status, 'Unknown')} /></td></tr>)}
              {!history.length && <tr><td className="tw-empty" colSpan={5}>No borrowing history for this equipment.</td></tr>}</tbody>
          </table></div>}
    </DialogFrame>
  )
}

function EquipmentSection({ equipment }: { equipment: DataRow[] }) {
  const [query, setQuery] = useState('')
  const [lab, setLab] = useState('all')
  const [condition, setCondition] = useState('all')
  const [availability, setAvailability] = useState('all')
  const [historyEquipment, setHistoryEquipment] = useState<DataRow | null>(null)
  const labs = useMemo(() => [...new Set(equipment.map((item) => text(item.laboratoryRoom)).filter(Boolean))].sort(), [equipment])
  const filtered = useMemo(() => equipment.filter((item) => {
    const searchable = [getEquipmentId(item), getEquipmentName(item), text(item.category), text(item.laboratoryRoom), text(item.serialNumber)].join(' ').toLowerCase()
    return (!query || searchable.includes(query.toLowerCase().trim()))
      && (lab === 'all' || text(item.laboratoryRoom) === lab)
      && (condition === 'all' || normalizeStatus(getStatus(item)) === condition)
      && (availability === 'all' || normalizeStatus(text(item.availability)) === availability)
  }), [availability, condition, equipment, lab, query])
  const availableCount = equipment.filter((item) => normalizeStatus(text(item.availability)) === 'available' && normalizeStatus(getStatus(item)) === 'serviceable').length
  const unavailableCount = equipment.filter((item) => normalizeStatus(text(item.availability)) === 'unavailable').length
  const defectiveCount = equipment.filter((item) => normalizeStatus(getStatus(item)) !== 'serviceable').length
  const grouped = useMemo(() => {
    const result = new Map<string, DataRow[]>()
    filtered.forEach((item) => {
      const key = `${text(item.laboratoryRoom, 'Unassigned laboratory')} · ${text(item.category, getEquipmentName(item))}`
      result.set(key, [...(result.get(key) || []), item])
    })
    return [...result.entries()]
  }, [filtered])

  return (
    <div className="tw-page">
      <SectionHeading description="Browse campus equipment, check condition, and review borrowing history." eyebrow="Equipment inventory" title="Inventory overview" />
      <div className="tw-stat-grid">
        <StatCard icon={<Package size={17} />} label="Total equipment" value={equipment.length} />
        <StatCard icon={<CheckCircle2 size={17} />} label="Available" value={availableCount} />
        <StatCard icon={<Clock3 size={17} />} label="Unavailable" value={unavailableCount} />
        <StatCard icon={<AlertTriangle size={17} />} label="Defective" value={defectiveCount} />
      </div>
      <section className="tw-panel">
        <div className="tw-toolbar">
          <label className="tw-search"><Search size={16} /><input aria-label="Search equipment" onChange={(event) => setQuery(event.target.value)} placeholder="Search by ID, name, or room…" value={query} /></label>
          <label className="tw-filter"><span>Laboratory</span><select onChange={(event) => setLab(event.target.value)} value={lab}><option value="all">All laboratories</option>{labs.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="tw-filter"><span>Condition</span><select onChange={(event) => setCondition(event.target.value)} value={condition}><option value="all">All conditions</option><option value="serviceable">Serviceable</option><option value="unserviceable">Unserviceable</option><option value="under maintenance">Under maintenance</option><option value="lost">Lost</option></select></label>
          <label className="tw-filter"><span>Availability</span><select onChange={(event) => setAvailability(event.target.value)} value={availability}><option value="all">All availability</option><option value="available">Available</option><option value="unavailable">Unavailable</option><option value="borrowed">Borrowed</option></select></label>
        </div>
        <div className="tw-equipment-list">
          {grouped.map(([label, items], index) => {
            const ready = items.filter((item) => normalizeStatus(getStatus(item)) === 'serviceable' && normalizeStatus(text(item.availability)) === 'available').length
            return (
              <details className="tw-equipment-group" key={label} open={index === 0}>
                <summary><span><Box size={16} /><strong>{label.split(' · ').slice(1).join(' · ')}</strong><small>{items.length} items · {ready} available</small></span><ChevronDown size={16} /></summary>
                <div className="tw-table-wrap">
                  <table className="tw-table">
                    <thead><tr><th>Equipment ID</th><th>Equipment name</th><th>Condition</th><th>Availability</th><th>Times borrowed</th><th>History</th></tr></thead>
                    <tbody>{items.map((item) => <tr key={text(field(item, 'databaseId', 'id', 'equipmentId'))}>
                      <td><strong>{getEquipmentId(item)}</strong></td><td>{getEquipmentName(item)}</td><td><StatusBadge status={getStatus(item)} /></td><td><StatusBadge status={text(item.availability, 'Unavailable')} /></td><td>{text(item.timesBorrowed, '0')}</td>
                      <td><button aria-label={`View borrowing history for ${getEquipmentId(item)}`} className="tw-icon-button" onClick={() => setHistoryEquipment(item)} title="View history" type="button"><History size={16} /></button></td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </details>
            )
          })}
          {!grouped.length && <div className="tw-empty-card">No equipment matches these filters.</div>}
        </div>
        <div className="tw-list-footer"><span>Showing {filtered.length} of {equipment.length} items</span></div>
      </section>
      {historyEquipment && <EquipmentHistoryDialog equipment={historyEquipment} onClose={() => setHistoryEquipment(null)} />}
    </div>
  )
}

function BorrowDetailsDialog({ record, onClose }: { record: DataRow; onClose: () => void }) {
  const status = getBorrowStatus(record)
  const details = [
    ['Department / course / office', text(record.departmentInfo, '—')],
    ['Equipment', `${text(record.equipmentName, '—')} / ${text(record.equipmentType, 'Equipment')}`],
    ['Equipment ID', text(record.equipmentId, '—')],
    ['Laboratory', text(field(record, 'laboratoryRoom', 'laboratory'), '—')],
    ['Borrow date', formatDate(record.borrowDate)],
    ['Start time', text(record.borrowStartTime, '—')],
    ['Expected return', formatDate(record.expectedReturnDate)],
  ]
  const borrowerName = text(record.borrowerName, 'Unknown borrower')
  return (
    <DialogFrame className="tw-borrow-dialog" onClose={onClose} title="Borrow record details">
      <div className="tw-borrow-summary">
        <span aria-hidden="true" className="tw-borrow-avatar">{borrowerName.charAt(0).toUpperCase()}</span>
        <div className="tw-borrow-summary-copy">
          <span>Borrower</span>
          <strong>{borrowerName}</strong>
          <small>{text(record.borrowerType, 'Borrower')}</small>
        </div>
        <StatusBadge status={status} />
      </div>
      <div className="tw-borrow-section-heading">
        <h3>Request information</h3>
        <span>Borrow details</span>
      </div>
      <div className="tw-borrow-details">
        {details.map(([label, value]) => (
          <div className="tw-borrow-field" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
        <div className="tw-borrow-purpose">
          <span>Purpose</span>
          <p>{text(record.purpose, 'No purpose provided')}</p>
        </div>
      </div>
    </DialogFrame>
  )
}

function BorrowSection({
  records,
  onAction,
}: {
  records: DataRow[]
  onAction: (record: DataRow, action: BorrowAction) => void
}) {
  const [tab, setTab] = useState<'current' | 'history'>('current')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [borrowerType, setBorrowerType] = useState('all')
  const [borrowDate, setBorrowDate] = useState('')
  const [page, setPage] = useState(1)
  const [selectedRecord, setSelectedRecord] = useState<DataRow | null>(null)
  const pageSize = 10
  const isHistorical = (record: DataRow) => ['returned', 'rejected', 'cancelled', 'pending replacement'].includes(normalizeStatus(getBorrowStatus(record)))
  const currentRecords = records.filter((record) => !isHistorical(record))
  const historicalRecords = records.filter(isHistorical)
  const filtered = (tab === 'current' ? currentRecords : historicalRecords).filter((record) => {
    const searchText = [record.borrowerName, record.borrowerType, record.equipmentName, record.equipmentId, record.laboratoryRoom, record.purpose].map((value) => text(value)).join(' ').toLowerCase()
    return (!query || searchText.includes(query.toLowerCase().trim()))
      && (status === 'all' || normalizeStatus(getBorrowStatus(record)) === status)
      && (borrowerType === 'all' || normalizeStatus(text(record.borrowerType)) === borrowerType)
      && (!borrowDate || text(record.borrowDate).slice(0, 10) === borrowDate)
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const requestAction = (record: DataRow, action: BorrowAction) => {
    const normalized = normalizeStatus(getBorrowStatus(record))
    const isFacultyRequest = ['faculty', 'instructor'].includes(normalizeStatus(text(record.borrowerType)))
    if (action === 'approve' && !window.confirm('Approve this borrow request?')) return
    if (action === 'reject') {
      const reason = window.prompt('Reason for rejection:', 'Equipment is currently unavailable')
      if (!reason?.trim()) return
      onAction({ ...record, rejectionReason: reason.trim() }, action)
      return
    }
    if (action === 'release' && !window.confirm('Confirm that the equipment is being handed to the borrower?')) return
    if (action === 'return') {
      const condition = window.prompt('Returned condition (Good, Needs Cleaning, Minor Damage, Damaged, Lost):', 'Good')
      if (!condition?.trim()) return
      const remarks = window.prompt('Return remarks (optional):', '') || ''
      if (!window.confirm(`Record this equipment as returned in ${condition.trim()} condition?`)) return
      onAction({ ...record, returnCondition: condition.trim(), returnRemarks: remarks.trim() }, action)
      return
    }
    if (action === 'mark-lost' && !window.confirm('Mark this overdue equipment as lost?')) return
    if (action === 'approve' && isFacultyRequest) return
    if (['release', 'mark-lost'].includes(action) && !normalized) return
    onAction(record, action)
  }

  const pending = records.filter((record) => normalizeStatus(getBorrowStatus(record)) === 'pending').length
  const borrowed = records.filter((record) => ['borrowed', 'overdue'].includes(normalizeStatus(getBorrowStatus(record)))).length
  const approved = records.filter((record) => normalizeStatus(getBorrowStatus(record)) === 'approved').length

  return (
    <div className="tw-page">
      <SectionHeading description="Review borrow requests, track active loans, and record completed returns." eyebrow="Equipment lending" title="Borrow requests" />
      <div className="tw-stat-grid">
        <StatCard icon={<FileText size={17} />} label="Total borrow records" value={records.length} />
        <StatCard icon={<Clock3 size={17} />} label="Pending requests" value={pending} />
        <StatCard icon={<HandHelping size={17} />} label="Currently borrowed" value={borrowed} />
        <StatCard icon={<CheckCircle2 size={17} />} label="Approved" value={approved} />
      </div>
      <section className="tw-panel">
        <div className="tw-panel-heading tw-panel-heading-tabs">
          <div><h3>Borrow records</h3><p>Search and process campus equipment loans.</p></div>
          <div aria-label="Borrow record views" className="tw-tabs" role="tablist">
            <button aria-selected={tab === 'current'} className={tab === 'current' ? 'is-active' : ''} onClick={() => { setPage(1); setTab('current') }} role="tab" type="button">Current requests <span>{currentRecords.length}</span></button>
            <button aria-selected={tab === 'history'} className={tab === 'history' ? 'is-active' : ''} onClick={() => { setPage(1); setTab('history') }} role="tab" type="button">Borrow history <span>{historicalRecords.length}</span></button>
          </div>
        </div>
        <div className="tw-toolbar">
          <label className="tw-search"><Search size={16} /><input aria-label="Search borrow records" onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Borrower, equipment, or ID" value={query} /></label>
          <label className="tw-filter"><span>Status</span><select onChange={(event) => { setPage(1); setStatus(event.target.value) }} value={status}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="borrowed">Borrowed</option><option value="overdue">Overdue</option><option value="returned">Returned</option><option value="rejected">Rejected</option></select></label>
          <label className="tw-filter"><span>Borrower type</span><select onChange={(event) => { setPage(1); setBorrowerType(event.target.value) }} value={borrowerType}><option value="all">All types</option><option value="student">Student</option><option value="faculty">Faculty</option><option value="instructor">Instructor</option></select></label>
          <label className="tw-filter"><span>Borrow date</span><input onChange={(event) => { setPage(1); setBorrowDate(event.target.value) }} type="date" value={borrowDate} /></label>
        </div>
        <div className="tw-table-wrap">
          <table className="tw-table">
            <thead><tr><th>Borrower</th><th>Equipment</th><th>Laboratory</th><th>Borrow date</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{visible.map((record) => {
              const recordStatus = normalizeStatus(getBorrowStatus(record))
              const storedStatus = normalizeStatus(text(record.status))
              const restrictedApproval = record.requiresFacultyApproval || ['faculty', 'instructor'].includes(normalizeStatus(text(record.borrowerType)))
              return (
                <tr key={text(record.id)}>
                  <td><strong>{text(record.borrowerName, '—')}</strong><small>{text(record.borrowerType, 'Borrower')}</small></td>
                  <td><strong>{text(record.equipmentName, '—')}</strong><small>{text(record.equipmentId, 'ID unavailable')}</small></td>
                  <td>{text(field(record, 'laboratoryRoom', 'laboratory'), 'Not specified')}</td>
                  <td>{formatDate(record.borrowDate)}<small>{text(record.borrowStartTime, '—')}</small></td>
                  <td><StatusBadge status={getBorrowStatus(record)} />{Boolean(record.returnRequestedAt) && <small className="tw-return-note">Return requested</small>}</td>
                  <td className="tw-row-actions">
                    <button aria-label="View borrow details" className="tw-icon-button" onClick={() => setSelectedRecord(record)} title="View details" type="button"><Eye size={16} /></button>
                    {recordStatus === 'pending' && !restrictedApproval && <><button aria-label="Approve request" className="tw-icon-button is-success" onClick={() => requestAction(record, 'approve')} title="Approve" type="button"><Check size={16} /></button><button aria-label="Reject request" className="tw-icon-button is-danger" onClick={() => requestAction(record, 'reject')} title="Reject" type="button"><X size={16} /></button></>}
                    {recordStatus === 'approved' && <button aria-label="Record equipment release" className="tw-icon-button is-success" onClick={() => requestAction(record, 'release')} title="Release equipment" type="button"><HandHelping size={16} /></button>}
                    {storedStatus === 'borrowed' && <><button aria-label="Record equipment return" className="tw-icon-button is-success" onClick={() => requestAction(record, 'return')} title="Record return" type="button"><RotateCcw size={16} /></button>{recordStatus === 'overdue' && <button aria-label="Mark as lost" className="tw-icon-button is-danger" onClick={() => requestAction(record, 'mark-lost')} title="Mark lost" type="button"><AlertTriangle size={16} /></button>}</>}
                  </td>
                </tr>
              )
            })}
              {!visible.length && <tr><td className="tw-empty" colSpan={6}>No borrow records match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="tw-pagination">
          <span>{filtered.length ? `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filtered.length)} of ${filtered.length}` : 'No records to display'}</span>
          <div><button disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} type="button">Previous</button><span>Page {currentPage} of {pageCount}</span><button disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} type="button">Next</button></div>
        </div>
      </section>
      {selectedRecord && <BorrowDetailsDialog onClose={() => setSelectedRecord(null)} record={selectedRecord} />}
    </div>
  )
}

type AccomplishmentDraft = {
  requestId: string
  equipmentOptionId: string
  reportDate: string
  reportedIssue: string
  findings: string
  materialsUsed: string
  workPerformed: string
  verification: string
  recommendations: string
  timeStarted: string
  timeCompleted: string
}

const emptyDraft: AccomplishmentDraft = {
  requestId: '',
  equipmentOptionId: '',
  reportDate: getTodayDate(),
  reportedIssue: '',
  findings: '',
  materialsUsed: '',
  workPerformed: '',
  verification: '',
  recommendations: '',
  timeStarted: '',
  timeCompleted: '',
}

function getSavedDraft(key: string): AccomplishmentDraft {
  try {
    const stored = window.localStorage.getItem(key)
    if (!stored) return emptyDraft
    const parsed: unknown = JSON.parse(stored)
    if (!isRecord(parsed)) return emptyDraft
    return Object.fromEntries(
      Object.keys(emptyDraft).map((fieldName) => [fieldName, text(parsed[fieldName], emptyDraft[fieldName as keyof AccomplishmentDraft])]),
    ) as AccomplishmentDraft
  } catch (error) {
    console.error('[Technician workspace] Could not restore the saved service-report draft.', error)
    return emptyDraft
  }
}

function AccomplishmentsSection({
  user,
  reports,
  equipmentOptions,
  resolvedRequests,
  onReload,
}: {
  user: PortalUser
  reports: DataRow[]
  equipmentOptions: DataRow[]
  resolvedRequests: DataRow[]
  onReload: () => void
}) {
  const storageKey = `comlab-technician-report-draft:${user.email.toLowerCase()}`
  const [draft, setDraft] = useState<AccomplishmentDraft>(() => getSavedDraft(storageKey))
  const [formMessage, setFormMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [expandedReport, setExpandedReport] = useState('')

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(draft))
    } catch (error) {
      console.error('[Technician workspace] Could not save the service-report draft.', error)
      setFormMessage('Draft could not be saved on this device.')
    }
  }, [draft, storageKey])

  const updateDraft = (values: Partial<AccomplishmentDraft>) => setDraft((current) => ({ ...current, ...values }))
  const selectedEquipment = equipmentOptions.find((item) => text(field(item, 'id', 'databaseId')) === draft.equipmentOptionId)

  const chooseRequest = (requestId: string) => {
    const request = resolvedRequests.find((item) => text(item.id) === requestId)
    if (!request) {
      updateDraft({ requestId: '', reportedIssue: '', equipmentOptionId: '' })
      return
    }
    const equipment = getEquipment(request)
    const requestEquipmentId = text(field(request, 'equipmentRecordId', 'equipmentDatabaseId'), text(field(equipment, 'id')))
    const assetId = getEquipmentId(request)
    const option = equipmentOptions.find((item) =>
      (requestEquipmentId && text(field(item, 'id', 'databaseId')) === requestEquipmentId)
      || (assetId !== '—' && text(field(item, 'equipmentId', 'assetNumber')) === assetId))
    const issue = `${getReportCategory(request)}: ${getReportDescription(request)}`
    const date = text(field(request, 'dateReported', 'created_at', 'createdAt', 'date')).slice(0, 10)
    updateDraft({
      requestId,
      equipmentOptionId: option ? text(field(option, 'id', 'databaseId')) : '',
      reportedIssue: issue,
      reportDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : draft.reportDate,
    })
    setFormMessage('Request details were filled in. Review them and add the work performed.')
    setFormError('')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setFormMessage('')
    if (!draft.reportDate || !draft.requestId || !draft.equipmentOptionId) {
      setFormError('Choose a report date and a resolved request with equipment details.')
      return
    }
    if (draft.workPerformed.trim().length < 10) {
      setFormError('Describe the work performed in at least 10 characters.')
      return
    }
    const request = resolvedRequests.find((item) => text(item.id) === draft.requestId)
    const equipment = selectedEquipment
    if (!request || !equipment) {
      setFormError('The selected request or equipment is no longer available. Refresh and choose it again.')
      return
    }
    const equipmentName = getEquipmentName(equipment)
    const equipmentArea = [equipmentName, user.campus, text(equipment.laboratoryRoom)].filter(Boolean).join(' · ')
    setSubmitting(true)
    try {
      const created = await requestJson('/api/equipment-enhancements/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportDate: draft.reportDate,
          campusId: user.campus || '',
          reportType: 'maintenance',
          equipmentArea,
          reportedIssue: draft.reportedIssue.trim(),
          inspectionFindings: draft.findings.trim(),
          partsMaterialsUsed: draft.materialsUsed.trim(),
          workPerformed: draft.workPerformed.trim(),
          outcomeVerification: draft.verification.trim(),
          timeStarted: draft.timeStarted.trim(),
          timeCompleted: draft.timeCompleted.trim(),
          equipmentId: Number(field(equipment, 'id', 'databaseId')) || null,
          serialNumber: text(equipment.serialNumber) || null,
          maintenancePerformed: 0,
          equipmentIssuesCount: 0,
          newEquipmentAdded: 0,
          equipmentRetired: 0,
          inventoryCheckCompleted: false,
          recommendations: draft.recommendations.trim(),
        }),
      })
      const report = isRecord(created) && isRecord(created.report) ? created.report : {}
      if (!report.id) throw new Error('The server saved the draft but did not return its report ID.')
      await requestJson(`/api/equipment-enhancements/reports/${encodeURIComponent(String(report.id))}/submit`, { method: 'POST' })
      window.localStorage.removeItem(storageKey)
      setDraft({ ...emptyDraft, reportDate: getTodayDate() })
      setFormMessage('Service report submitted successfully.')
      onReload()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to submit the service report.')
    } finally {
      setSubmitting(false)
    }
  }

  const filteredReports = reports.filter((report) => {
    const summary = getSummary(report.summary)
    const searchText = [report.reportId, report.reportDate, report.equipmentArea, report.status, summary.equipmentArea, getEquipmentId(report)].map((value) => text(value)).join(' ').toLowerCase()
    return (!search || searchText.includes(search.toLowerCase().trim()))
      && (status === 'all' || normalizeStatus(text(report.status, 'draft')) === status)
  })

  return (
    <div className="tw-page">
      <SectionHeading description="Record the work performed and submit a service report for a resolved request." eyebrow="Service documentation" title="Accomplishment report" />
      <div className="tw-accomplishment-grid">
        <section className="tw-panel tw-form-panel">
          <div className="tw-panel-heading">
            <div><h3>Prepare a maintenance service report</h3><p>Required: report date, resolved request, and work performed.</p></div>
            <span className="tw-panel-icon"><FileText size={18} /></span>
          </div>
          <form className="tw-form" onSubmit={(event) => { void submit(event) }}>
            <label className="tw-field tw-field-wide"><span>Find a resolved request</span><input onChange={(event) => setSearch(event.target.value)} placeholder="Search equipment, issue, date, or request number" value={search} /><select onChange={(event) => chooseRequest(event.target.value)} value={draft.requestId}><option value="">Choose a resolved request…</option>{resolvedRequests.filter((request) => {
              const searchable = `${getEquipmentName(request)} ${getEquipmentId(request)} ${getReportCategory(request)} ${getReportDescription(request)} ${text(request.id)}`.toLowerCase()
              return !search || searchable.includes(search.toLowerCase().trim())
            }).map((request) => <option key={text(request.id)} value={text(request.id)}>{getEquipmentId(request)} · {getEquipmentName(request)} · {formatDate(field(request, 'dateReported', 'created_at', 'createdAt', 'date'))}</option>)}</select></label>
            <label className="tw-field"><span>Report date *</span><input onChange={(event) => updateDraft({ reportDate: event.target.value })} required type="date" value={draft.reportDate} /></label>
            <label className="tw-field"><span>Equipment / area</span><input readOnly value={selectedEquipment ? `${getEquipmentName(selectedEquipment)} · ${text(selectedEquipment.laboratoryRoom, 'Area not set')}` : ''} /></label>
            <label className="tw-field tw-field-wide"><span>Reported issue</span><textarea onChange={(event) => updateDraft({ reportedIssue: event.target.value })} rows={2} value={draft.reportedIssue} /></label>
            <label className="tw-field"><span>Time started <small>Optional</small></span><input onChange={(event) => updateDraft({ timeStarted: event.target.value })} type="time" value={draft.timeStarted} /></label>
            <label className="tw-field"><span>Time completed <small>Optional</small></span><input onChange={(event) => updateDraft({ timeCompleted: event.target.value })} type="time" value={draft.timeCompleted} /></label>
            <label className="tw-field"><span>Inspection findings <small>Optional</small></span><textarea onChange={(event) => updateDraft({ findings: event.target.value })} placeholder="Record symptoms, test results, and likely cause." rows={3} value={draft.findings} /></label>
            <label className="tw-field"><span>Parts or materials used <small>Optional</small></span><textarea onChange={(event) => updateDraft({ materialsUsed: event.target.value })} placeholder="List parts, materials, quantities, or serial numbers." rows={3} value={draft.materialsUsed} /></label>
            <label className="tw-field tw-field-wide"><span>Work performed *</span><textarea onChange={(event) => updateDraft({ workPerformed: event.target.value })} placeholder="Describe the exact steps taken." required rows={4} value={draft.workPerformed} /></label>
            <label className="tw-field"><span>Outcome and verification <small>Optional</small></span><textarea onChange={(event) => updateDraft({ verification: event.target.value })} placeholder="List checks performed and final condition." rows={3} value={draft.verification} /></label>
            <label className="tw-field"><span>Recommended follow-up <small>Optional</small></span><textarea onChange={(event) => updateDraft({ recommendations: event.target.value })} placeholder="Note remaining work or next recommended action." rows={3} value={draft.recommendations} /></label>
            {formError && <p className="tw-alert is-error tw-field-wide" role="alert">{formError}</p>}
            {formMessage && <p className="tw-alert is-info tw-field-wide" role="status">{formMessage}</p>}
            <div className="tw-form-actions tw-field-wide"><span>Draft autosaves on this device.</span><button className="tw-button tw-button-primary" disabled={submitting} type="submit">{submitting ? <LoaderCircle className="tw-spin" size={16} /> : <FileText size={16} />} Submit service report</button></div>
          </form>
        </section>

        <section className="tw-panel">
          <div className="tw-panel-heading">
            <div><h3>My reports</h3><p>View and download service reports you submitted.</p></div>
            <span className="tw-count-pill">{reports.length} reports</span>
          </div>
          <div className="tw-toolbar tw-toolbar-compact">
            <label className="tw-search"><Search size={16} /><input aria-label="Search service reports" onChange={(event) => setSearch(event.target.value)} placeholder="Search reports" value={search} /></label>
            <label className="tw-filter"><span>Status</span><select onChange={(event) => setStatus(event.target.value)} value={status}><option value="all">All statuses</option><option value="submitted">Submitted</option><option value="draft">Draft</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
          </div>
          <div className="tw-report-list">
            {filteredReports.map((report) => {
              const reportId = text(report.reportId, `TECH-${text(report.id)}`)
              const summary = getSummary(report.summary)
              const expanded = expandedReport === text(report.id)
              return (
                <article className="tw-report-card" key={text(report.id)}>
                  <div className="tw-report-heading"><div><strong>{reportId}</strong><small>{formatDate(report.reportDate)} · {text(field(report, 'equipmentArea'), text(summary.equipmentArea, 'Equipment area not specified'))}</small></div><StatusBadge status={text(report.status, 'Submitted')} /></div>
                  <p>{text(summary.workPerformed, text(report.workPerformed, 'Service report submitted.'))}</p>
                  {expanded && <div className="tw-report-expanded">{[['Reported issue', summary.reportedIssue], ['Inspection findings', summary.inspectionFindings], ['Parts / materials', summary.partsMaterialsUsed], ['Outcome', summary.outcomeVerification], ['Follow-up', summary.recommendations]].filter(([, value]) => Boolean(value)).map(([label, value]) => <p key={String(label)}><strong>{String(label)}:</strong> {text(value)}</p>)}</div>}
                  <div className="tw-report-actions">
                    <button className="tw-button tw-button-secondary tw-button-small" onClick={() => setExpandedReport(expanded ? '' : text(report.id))} type="button">{expanded ? 'Hide details' : 'View details'}</button>
                    <a className="tw-icon-link" href={`/api/equipment-enhancements/reports/${encodeURIComponent(text(report.id))}/download?format=pdf`} rel="noreferrer" target="_blank"><Download size={14} /> PDF</a>
                    <a className="tw-icon-link" href={`/api/equipment-enhancements/reports/${encodeURIComponent(text(report.id))}/download?format=docx`} rel="noreferrer" target="_blank"><Download size={14} /> Word</a>
                    <button className="tw-icon-link" onClick={async () => {
                      try {
                        await requestJson(`/api/archive/technician-report/${encodeURIComponent(text(report.id))}`, { method: 'POST' })
                        onReload()
                      } catch (error) {
                        setFormError(error instanceof Error ? error.message : 'Unable to archive this report.')
                      }
                    }} type="button"><Archive size={14} /> Archive</button>
                  </div>
                </article>
              )
            })}
            {!filteredReports.length && <div className="tw-empty-card">{reports.length ? 'No reports match your search.' : 'No service reports have been submitted yet.'}</div>}
          </div>
        </section>
      </div>
    </div>
  )
}

function activityType(event: DataRow) {
  const action = normalizeStatus(text(event.actionType))
  if (action === 'equipment scanned') return 'QR scan'
  if (action === 'equipment issue reported') return 'Issue reported'
  if (action.includes('borrow')) return 'Borrow activity'
  return text(event.actionType, 'Equipment activity').replace(/[_-]+/g, ' ')
}

function AuditDetailsDialog({
  event,
  onArchive,
  onClose,
}: {
  event: DataRow
  onArchive: () => void
  onClose: () => void
}) {
  const role = text(event.scannerRole, 'User').replace(/[_-]+/g, ' ')
  const academic = normalizeStatus(role) === 'student'
    ? [event.scannerProgram, event.scannerYear, event.scannerSection].map((value) => text(value)).filter(Boolean).join(' · ')
    : ['faculty', 'instructor'].includes(normalizeStatus(role)) ? text(event.scannerCollege) : ''
  const details: Array<[string, string, boolean?]> = [
    ['Activity', activityType(event)],
    ['Equipment', text(event.equipmentName, 'Equipment')],
    ['Equipment ID', text(event.equipmentAssetId, text(event.equipmentId, '—'))],
    ['Asset tag', text(event.equipmentAssetId, '—'), true],
    ['Serial number', text(event.serialNumber, '—'), true],
    ['Category', text(field(event, 'equipmentCategory', 'reportCategory'), '—'), true],
    ['Condition', text(event.equipmentStatus, '—'), true],
    ['Laboratory / room', text(event.laboratoryRoom, '—'), true],
    ['Campus', text(event.campus, '—'), true],
    ['Current holder', text(event.currentHolder, Array.isArray(event.currentHolders) ? event.currentHolders.map((holder) => isRecord(holder) ? `${text(holder.name, 'User')}${Number(holder.quantity) > 1 ? ` × ${text(holder.quantity)}` : ''}` : '').filter(Boolean).join(', ') : ''), true],
    ['Assigned to', text(event.assignedTo, Array.isArray(event.assignedTo) ? event.assignedTo.map((value) => text(value)).filter(Boolean).join(', ') : '—'), true],
    ['Scanned / reported by', text(field(event, 'scannerName', 'performedByName'), 'Unknown user')],
    ['User role', role],
    ['Program / year / section or college', academic || '—', true],
    ['Date and time', formatDate(field(event, 'actionTimestamp', 'createdAt', 'created_at'), true)],
    ['Log details', text(event.actionDescription, '—'), true],
    ['Maintenance request', text(event.maintenanceRequestId, '—'), true],
  ]

  return (
    <DialogFrame onClose={onClose} title={`${activityType(event)} · ${text(event.equipmentName, 'Equipment')}`}>
      <div className="tw-detail-grid">
        {details.filter(([, value, optional]) => !optional || value !== '—').map(([label, value]) => (
          <div className={`tw-detail-item${label === 'Log details' ? ' tw-detail-wide' : ''}`} key={label}>
            <span>{label}</span><strong>{value}</strong>
          </div>
        ))}
      </div>
      {Boolean(event.archiveEntityType) && Boolean(event.archiveEntityId) && (
        <div className="tw-dialog-actions"><button className="tw-button tw-button-secondary" onClick={onArchive} type="button"><Archive size={15} /> Archive activity</button></div>
      )}
    </DialogFrame>
  )
}

function AuditSection({
  events,
  archived,
  onReload,
}: {
  events: DataRow[]
  archived: DataRow[]
  onReload: () => void
}) {
  const [tab, setTab] = useState<'activity' | 'archive'>('activity')
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [role, setRole] = useState('all')
  const [laboratory, setLaboratory] = useState('all')
  const [dateRange, setDateRange] = useState('all')
  const [selectedEvent, setSelectedEvent] = useState<DataRow | null>(null)
  const [now] = useState(() => Date.now())
  const today = new Date(now).toDateString()
  const labs = [...new Set(events.map((event) => text(event.laboratoryRoom)).filter(Boolean))].sort()
  const filteredEvents = events.filter((event) => {
    const searchText = [event.scannerName, event.performedByName, event.scannerProgram, event.scannerYear, event.scannerSection, event.equipmentName, event.equipmentAssetId, event.equipmentId, event.serialNumber, event.laboratoryRoom, event.actionDescription].map((value) => text(value)).join(' ').toLowerCase()
    const eventRole = normalizeStatus(text(event.scannerRole, 'user'))
    const eventDate = new Date(text(field(event, 'actionTimestamp', 'createdAt', 'created_at')))
    const matchesDate = dateRange === 'all'
      || (dateRange === 'today' && !Number.isNaN(eventDate.getTime()) && eventDate.toDateString() === today)
      || (dateRange === 'last7' && !Number.isNaN(eventDate.getTime()) && eventDate.getTime() >= now - 7 * 86400000)
    return (!query || searchText.includes(query.toLowerCase().trim()))
      && (type === 'all' || text(event.actionType) === type)
      && (role === 'all' || eventRole === role)
      && (laboratory === 'all' || text(event.laboratoryRoom) === laboratory)
      && matchesDate
  })
  const filteredArchive = archived.filter((record) => `${text(record.title)} ${text(record.details)} ${text(record.entityType)}`.toLowerCase().includes(query.toLowerCase().trim()))

  const archiveEvent = async () => {
    if (!selectedEvent || !selectedEvent.archiveEntityType || !selectedEvent.archiveEntityId) return
    try {
      await requestJson(`/api/archive/${encodeURIComponent(text(selectedEvent.archiveEntityType))}/${encodeURIComponent(text(selectedEvent.archiveEntityId))}`, { method: 'POST' })
      setSelectedEvent(null)
      onReload()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Unable to archive activity.')
    }
  }

  const archiveAction = async (record: DataRow, action: 'restore' | 'delete') => {
    if (action === 'delete' && !window.confirm('Permanently delete this archived activity? This cannot be undone.')) return
    const id = text(field(record, 'id', 'archiveId'))
    if (!id) return
    try {
      await requestJson(`/api/archive/${encodeURIComponent(id)}${action === 'restore' ? '/restore' : ''}`, { method: action === 'restore' ? 'POST' : 'DELETE' })
      onReload()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : `Unable to ${action} archived activity.`)
    }
  }

  return (
    <div className="tw-page">
      <SectionHeading description="Review equipment activity and manage items in your archive." eyebrow="Activity history" title="Audits" />
      <section className="tw-panel">
        <div className="tw-panel-heading tw-panel-heading-tabs">
          <div><h3>{tab === 'activity' ? 'System activity logs' : 'My archived activity'}</h3><p>{tab === 'activity' ? 'Recent QR scans and equipment issue reports on your campus.' : 'Restore archived records or permanently remove them.'}</p></div>
          <span className="tw-count-pill">{tab === 'activity' ? events.length : archived.length} {tab === 'activity' ? 'activities' : 'archived'}</span>
        </div>
        <div aria-label="Audit log views" className="tw-tabs tw-audit-tabs" role="tablist">
          <button aria-selected={tab === 'activity'} className={tab === 'activity' ? 'is-active' : ''} onClick={() => { setTab('activity'); setQuery('') }} role="tab" type="button"><ShieldCheck size={15} /> Activity</button>
          <button aria-selected={tab === 'archive'} className={tab === 'archive' ? 'is-active' : ''} onClick={() => { setTab('archive'); setQuery('') }} role="tab" type="button"><Archive size={15} /> My Archive</button>
        </div>
        <div className="tw-toolbar">
          <label className="tw-search"><Search size={16} /><input aria-label={tab === 'activity' ? 'Search activity' : 'Search archive'} onChange={(event) => setQuery(event.target.value)} placeholder={tab === 'activity' ? 'Search person, equipment, or ID…' : 'Search archived activity…'} value={query} /></label>
          {tab === 'activity' && <>
            <label className="tw-filter"><span>Activity type</span><select onChange={(event) => setType(event.target.value)} value={type}><option value="all">All types</option><option value="equipment_scanned">QR scans</option><option value="equipment_issue_reported">Issue reports</option></select></label>
            <label className="tw-filter"><span>User role</span><select onChange={(event) => setRole(event.target.value)} value={role}><option value="all">All roles</option><option value="student">Students</option><option value="faculty">Faculty</option><option value="technician">Technicians</option><option value="admin">Admins</option></select></label>
            <label className="tw-filter"><span>Laboratory</span><select onChange={(event) => setLaboratory(event.target.value)} value={laboratory}><option value="all">All laboratories</option>{labs.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="tw-filter"><span>Date range</span><select onChange={(event) => setDateRange(event.target.value)} value={dateRange}><option value="all">All dates</option><option value="today">Today</option><option value="last7">Last 7 days</option></select></label>
          </>}
        </div>
        <div aria-live="polite" className="tw-activity-list">
          {tab === 'activity' ? filteredEvents.slice(0, 50).map((event) => (
            <button className="tw-activity-row" key={text(field(event, 'id', 'maintenanceRequestId')) + text(field(event, 'actionTimestamp', 'createdAt'))} onClick={() => setSelectedEvent(event)} type="button">
              <span className={`tw-activity-icon ${normalizeStatus(text(event.actionType)).includes('issue') ? 'is-issue' : ''}`}>{normalizeStatus(text(event.actionType)).includes('issue') ? <AlertTriangle size={16} /> : <Box size={16} />}</span>
              <span className="tw-activity-copy"><span><em>{activityType(event)}</em><strong>{text(event.equipmentName, 'Equipment')}</strong><small>{text(field(event, 'equipmentAssetId', 'equipmentId'), 'ID unavailable')}</small></span><span><strong>{text(field(event, 'scannerName', 'performedByName'), 'Unknown user')}</strong><small>{text(event.scannerRole, 'User')} · {text(event.laboratoryRoom, 'Laboratory not set')}</small></span></span>
              <time>{formatDate(field(event, 'actionTimestamp', 'createdAt', 'created_at'), true)}</time>
              <ArrowRight size={15} />
            </button>
          )) : filteredArchive.slice(0, 50).map((record) => (
            <article className="tw-activity-row tw-archive-row" key={text(field(record, 'id', 'archiveId'))}>
              <span className="tw-activity-icon"><Archive size={16} /></span>
              <span className="tw-activity-copy"><span><em>{text(record.entityType) === 'maintenance-report' ? 'Issue report' : 'Equipment activity'}</em><strong>{text(record.title, 'Archived activity')}</strong><small>{text(record.details)}</small></span><span><small>Archived</small><strong>{formatDate(field(record, 'archivedAt', 'createdAt'), true)}</strong></span></span>
              <div className="tw-row-actions"><button className="tw-button tw-button-secondary tw-button-small" onClick={() => void archiveAction(record, 'restore')} type="button"><RotateCcw size={14} /> Restore</button><button aria-label="Permanently delete archived activity" className="tw-icon-button is-danger" onClick={() => void archiveAction(record, 'delete')} title="Delete permanently" type="button"><X size={16} /></button></div>
            </article>
          ))}
          {tab === 'activity' && !filteredEvents.length && <div className="tw-empty-card">No equipment activity matches these filters.</div>}
          {tab === 'archive' && !filteredArchive.length && <div className="tw-empty-card">{archived.length ? 'No archived activities match your search.' : 'Your archive is empty.'}</div>}
        </div>
        <div className="tw-list-footer"><span>Showing {tab === 'activity' ? Math.min(filteredEvents.length, 50) : Math.min(filteredArchive.length, 50)} of {tab === 'activity' ? filteredEvents.length : filteredArchive.length} {tab === 'activity' ? 'activities' : 'archived activities'}</span></div>
      </section>
      {selectedEvent && <AuditDetailsDialog event={selectedEvent} onArchive={() => void archiveEvent()} onClose={() => setSelectedEvent(null)} />}
    </div>
  )
}

function parseUser(payload: unknown): PortalUser | null {
  if (!isRecord(payload) || !isRecord(payload.user)) return null
  const user = payload.user
  const name = text(user.name)
  const email = text(user.email)
  const role = text(user.role)
  if (!name || !email || !role) return null
  return {
    name,
    email,
    role,
    photo: typeof user.photo === 'string' ? user.photo : null,
    campus: typeof user.campus === 'string' ? user.campus : null,
  }
}

function TechnicianWorkspacePage() {
  const [section, setSection] = useState<TechnicianSection>(() => getTechnicianSection(window.location.hash))
  const isProfilePage = window.location.pathname.replace(/\/+$/, '') === '/technician-profile'
  const [user, setUser] = useState<PortalUser | null>(null)
  const [authError, setAuthError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const requestVersion = useRef(0)
  const [reports, setReports] = useState<DataRow[]>([])
  const [equipment, setEquipment] = useState<DataRow[]>([])
  const [borrowRecords, setBorrowRecords] = useState<DataRow[]>([])
  const [accomplishments, setAccomplishments] = useState<DataRow[]>([])
  const [equipmentOptions, setEquipmentOptions] = useState<DataRow[]>([])
  const [resolvedRequests, setResolvedRequests] = useState<DataRow[]>([])
  const [activities, setActivities] = useState<DataRow[]>([])
  const [archivedActivities, setArchivedActivities] = useState<DataRow[]>([])
  const [selectedReport, setSelectedReport] = useState<DataRow | null>(null)

  useEffect(() => {
    let active = true
    void requestJson('/api/technician/context')
      .then((payload) => {
        const currentUser = parseUser(payload)
        if (!currentUser) throw new Error('The server returned incomplete technician details.')
        if (active) setUser(currentUser)
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          window.location.replace('/login')
          return
        }
        if (active) setAuthError(error instanceof Error ? error.message : 'Unable to verify technician access.')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const updateSection = () => setSection(getTechnicianSection(window.location.hash))
    window.addEventListener('hashchange', updateSection)
    window.addEventListener('popstate', updateSection)
    return () => {
      window.removeEventListener('hashchange', updateSection)
      window.removeEventListener('popstate', updateSection)
    }
  }, [])

  const loadSection = useCallback(async (target: TechnicianSection) => {
    const version = ++requestVersion.current
    setLoading(true)
    setLoadError('')
    try {
      if (target === 'dashboard') {
        const [maintenancePayload, borrowPayload, equipmentPayload] = await Promise.all([
          requestJson('/api/maintenance'),
          requestJson('/api/borrow-records'),
          requestJson('/api/equipment-availability'),
        ])
        if (version === requestVersion.current) {
          setReports(asRows(maintenancePayload, 'reports', 'requests'))
          setBorrowRecords(asRows(borrowPayload, 'records', 'borrowRecords'))
          setEquipment(asRows(equipmentPayload, 'equipment'))
        }
      } else if (target === 'new-reports') {
        const payload = await requestJson('/api/maintenance')
        if (version === requestVersion.current) setReports(asRows(payload, 'reports', 'requests'))
      } else if (target === 'equipment-availability') {
        const payload = await requestJson('/api/equipment-availability')
        if (version === requestVersion.current) setEquipment(asRows(payload, 'equipment'))
      } else if (target === 'borrow-requests') {
        const payload = await requestJson('/api/borrow-records')
        if (version === requestVersion.current) setBorrowRecords(asRows(payload, 'records', 'borrowRecords'))
      } else if (target === 'accomplishments') {
        const [reportPayload, optionPayload, resolvedPayload] = await Promise.all([
          requestJson('/api/equipment-enhancements/reports/mine'),
          requestJson('/api/equipment-enhancements/reports/equipment-options'),
          requestJson('/api/maintenance?status=Resolved'),
        ])
        const equipmentList = asRows(optionPayload, 'equipment')
        if (version === requestVersion.current) {
          setAccomplishments(asRows(reportPayload, 'reports'))
          setEquipmentOptions(equipmentList)
          setResolvedRequests(asRows(resolvedPayload, 'reports', 'requests').filter(isResolved))
        }
      } else {
        const [activityPayload, maintenancePayload, archivePayload] = await Promise.all([
          requestJson('/api/equipment-scan-history'),
          requestJson('/api/maintenance'),
          requestJson('/api/archived-records'),
        ])
        const auditEvents = asRows(activityPayload, 'data')
        const loggedRequests = new Set(auditEvents.map((event) => text(event.maintenanceRequestId)).filter(Boolean))
        const recoveredReports = asRows(maintenancePayload, 'reports', 'requests')
          .filter((report) => report.id && !loggedRequests.has(text(report.id)))
          .map((report) => {
            const equipmentRecord = getEquipment(report)
            const assetId = getEquipmentId(report)
            return {
              id: `maintenance-report-${text(report.id)}`,
              archiveEntityType: 'maintenance-report',
              archiveEntityId: text(report.id),
              equipmentId: field(equipmentRecord, 'id'),
              equipmentAssetId: assetId,
              equipmentName: getEquipmentName(report),
              equipmentCategory: getReportCategory(report),
              actionType: 'equipment_issue_reported',
              actionDescription: getReportDescription(report),
              actionTimestamp: field(report, 'dateReported', 'created_at', 'createdAt', 'date'),
              maintenanceRequestId: text(report.id),
              scannerName: getReporter(report),
              scannerRole: field(report, 'reporterRole'),
              campus: field(report, 'campus'),
              laboratoryRoom: field(report, 'laboratoryRoom'),
            }
          })
        const visibleEvents = [
          ...auditEvents.map((event) => ({ ...event, archiveEntityType: 'equipment-audit-log', archiveEntityId: text(event.id) })),
          ...recoveredReports,
        ].sort((a, b) => {
          const first = new Date(text(field(a, 'actionTimestamp', 'createdAt'))).getTime() || 0
          const second = new Date(text(field(b, 'actionTimestamp', 'createdAt'))).getTime() || 0
          return second - first
        }).slice(0, 200)
        const archiveRows = asRows(archivePayload, 'records')
        if (version === requestVersion.current) {
          setActivities(visibleEvents)
          setArchivedActivities(archiveRows)
          setReports(asRows(maintenancePayload, 'reports', 'requests'))
        }
      }
    } catch (error) {
      if (version === requestVersion.current) setLoadError(error instanceof Error ? error.message : 'Unable to load this Technician section.')
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user && !isProfilePage) void loadSection(section)
  }, [isProfilePage, loadSection, section, user])

  useEffect(() => {
    const refresh = () => { void loadSection(section) }
    window.addEventListener('comlab:technician-refresh', refresh)
    return () => window.removeEventListener('comlab:technician-refresh', refresh)
  }, [loadSection, section])

  useEffect(() => {
    const currentTitle = isProfilePage
      ? 'My Profile'
      : technicianSections.find((item) => item.id === section)?.title || 'Dashboard'
    document.title = `${currentTitle} | ComLab`
  }, [isProfilePage, section])

  const refresh = () => { void loadSection(section) }
  const navigate = (nextSection: TechnicianSection) => {
    const nextHash = `#${nextSection}`
    if (window.location.hash === nextHash) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    window.history.pushState({ technicianWorkspace: true }, '', `${technicianWorkspacePath}${nextHash}`)
    setSection(nextSection)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const updateMaintenanceStatus = async (report: DataRow, status: string) => {
    const id = text(field(report, 'id', 'maintenanceId'))
    if (!id) return
    setActionError('')
    try {
      await requestJson(`/api/maintenance/${encodeURIComponent(id)}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          ...(status === 'Resolved' ? { resolvedBy: user?.name || 'Technician' } : {}),
        }),
      })
      setSelectedReport(null)
      await loadSection(section === 'dashboard' ? 'dashboard' : 'new-reports')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update this maintenance request.')
    }
  }

  const processBorrowAction = async (record: DataRow, action: BorrowAction) => {
    const id = text(record.id)
    if (!id) return
    setActionError('')
    const pathAction = action === 'mark-lost' ? 'mark-lost' : action
    let body: DataRow = {}
    if (action === 'approve' || action === 'reject') {
      body = {
        ...(action === 'reject' ? { reason: text(record.rejectionReason) } : {}),
        processedBy: user?.name || 'Technician',
      }
    } else if (action === 'return') {
      body = { condition: text(record.returnCondition, 'Good'), remarks: text(record.returnRemarks) }
    } else if (action === 'mark-lost') {
      body = { processedBy: user?.name || 'Technician' }
    }
    try {
      await requestJson(`/api/borrow-records/${encodeURIComponent(id)}/${pathAction}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      await loadSection(section === 'dashboard' ? 'dashboard' : 'borrow-requests')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update this borrow request.')
    }
  }

  const title = isProfilePage
    ? 'My Profile'
    : technicianSections.find((item) => item.id === section)?.title || 'Dashboard'
  if (!user) {
    return (
      <div className="tw-auth-state" role={authError ? 'alert' : 'status'}>
        <div className="tw-auth-card">
          {authError ? <><h1>Technician access required</h1><p>{authError}</p><a href="/login">Sign in</a></> : <><LoaderCircle className="tw-spin" size={22} /><strong>Verifying Technician access…</strong></>}
        </div>
      </div>
    )
  }

  return (
    <PortalShell
      activeHref={isProfilePage ? '' : `${technicianWorkspacePath}#${section}`}
      onRefresh={isProfilePage ? undefined : refresh}
      profileHref="/technician-profile"
      refreshing={loading}
      role="technician"
      title={title}
      user={user}
    >
      {isProfilePage ? (
        <ProfileSettingsPage
          onUserUpdated={(changes) => setUser((current) => current ? { ...current, ...changes } : current)}
          role="technician"
          user={user}
        />
      ) : <div className="tw-workspace" id={section}>
        {actionError && <div className="tw-alert is-error" role="alert">{actionError}<button aria-label="Dismiss error" onClick={() => setActionError('')} type="button"><X size={15} /></button></div>}
        {loading ? <div className="tw-state"><LoaderCircle className="tw-spin" size={20} /> Loading {title.toLowerCase()}…</div>
          : loadError ? <div className="tw-error-state" role="alert"><AlertTriangle size={20} /><strong>Unable to load {title.toLowerCase()}</strong><p>{loadError}</p><button className="tw-button tw-button-secondary" onClick={refresh} type="button">Try again</button></div>
            : section === 'dashboard' ? <DashboardSection onNavigate={navigate} onOpenReport={setSelectedReport} onResolve={(report) => { if (window.confirm('Mark this maintenance report as resolved?')) void updateMaintenanceStatus(report, 'Resolved') }} reports={reports} borrowRecords={borrowRecords} equipment={equipment} />
              : section === 'new-reports' ? <MaintenanceSection onOpenReport={setSelectedReport} onStatus={(report, nextStatus) => { void updateMaintenanceStatus(report, nextStatus) }} reports={reports} />
                : section === 'equipment-availability' ? <EquipmentSection equipment={equipment} />
                  : section === 'borrow-requests' ? <BorrowSection onAction={(record, action) => { void processBorrowAction(record, action) }} records={borrowRecords} />
                    : section === 'accomplishments' ? <AccomplishmentsSection equipmentOptions={equipmentOptions} onReload={() => { void loadSection('accomplishments') }} reports={accomplishments} resolvedRequests={resolvedRequests} user={user} />
                      : <AuditSection archived={archivedActivities} events={activities} onReload={() => { void loadSection('audits') }} />}
      </div>}
      {selectedReport && <MaintenanceDetailsDialog
        onClose={() => setSelectedReport(null)}
        onResolve={(report) => { if (window.confirm('Mark this maintenance report as resolved?')) void updateMaintenanceStatus(report, 'Resolved') }}
        report={selectedReport}
        resolveError={actionError}
      />}
    </PortalShell>
  )
}

export default TechnicianWorkspacePage

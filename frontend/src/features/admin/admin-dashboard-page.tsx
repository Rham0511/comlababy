import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  Building2,
  CircleAlert,
  ClipboardCheck,
  HardDrive,
  PackageCheck,
  Users,
  Wrench,
} from 'lucide-react'
import PortalShell, { type PortalUser } from './portal-shell'

type DataRecord = Record<string, unknown>

type DashboardData = {
  reports: DataRecord | null
  maintenance: DataRecord | null
  borrowing: DataRecord | null
  labs: unknown[] | null
  pcSets: unknown[] | null
  notifications: unknown[] | null
  maintenanceRecords: unknown[] | null
  equipmentRecords: unknown[] | null
  errors: string[]
}

type RecentActivity = {
  kind: 'maintenance' | 'equipment'
  title: string
  description: string
  status: string
  timestamp: number
}

type PCSetReadiness = {
  active: number
  inUse: number
  incomplete: number
  maintenance: number
  retired: number
}

type AuthState =
  | { status: 'loading' }
  | { status: 'denied'; message: string }
  | { status: 'ready'; user: PortalUser }

const emptyDashboard: DashboardData = {
  reports: null,
  maintenance: null,
  borrowing: null,
  labs: null,
  pcSets: null,
  notifications: null,
  maintenanceRecords: null,
  equipmentRecords: null,
  errors: [],
}

class ApiResponseError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiResponseError'
    this.status = status
  }
}

function isRecord(value: unknown): value is DataRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numericValue(record: DataRecord | null, key: string): number | null {
  if (!record) return null
  const value = record[key]
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : null
}

function extractArray(value: unknown, keys: string[] = []): unknown[] | null {
  if (Array.isArray(value)) return value
  if (!isRecord(value)) return null
  for (const key of keys) {
    if (Array.isArray(value[key])) return value[key]
  }
  return null
}

function getPendingBorrowCount(notifications: unknown[] | null): number | null {
  if (!notifications) return null
  return notifications.filter((notification) =>
    isRecord(notification) && notification.type === 'borrow_request',
  ).length
}

function getRecordText(record: DataRecord, keys: string[]) {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}

function toRecentActivity(value: unknown, kind: RecentActivity['kind']): RecentActivity | null {
  if (!isRecord(value)) return null
  const rawTimestamp = getRecordText(value, [
    'dateReported',
    'updatedAt',
    'updated_at',
    'createdAt',
    'created_at',
    'dateAdded',
    'date_added',
  ])
  if (!rawTimestamp) return null
  const timestamp = Date.parse(rawTimestamp)
  if (!Number.isFinite(timestamp)) return null

  const recordId = getRecordText(value, ['equipmentId', 'assetId', 'serialNumber', 'id'])
  const subject = kind === 'maintenance'
    ? getRecordText(value, ['issueTitle', 'title', 'issueType', 'equipmentName'])
    : getRecordText(value, ['equipmentName', 'name', 'category', 'type'])
  const status = getRecordText(value, ['status']) || ''
  const location = getRecordText(value, ['laboratoryRoom', 'location', 'campus'])
  const details = kind === 'maintenance'
    ? [getRecordText(value, ['reporterName', 'submittedBy']), status].filter(Boolean)
    : [recordId, location, status].filter(Boolean)

  return {
    kind,
    title: [subject || (kind === 'maintenance' ? 'Maintenance report' : 'Equipment update'), recordId && subject !== recordId ? recordId : null]
      .filter(Boolean)
      .join(' · '),
    description: details.join(' · ') || (kind === 'maintenance' ? 'Maintenance activity' : 'Inventory activity'),
    status,
    timestamp,
  }
}

function getPCSetReadiness(sets: unknown[] | null): PCSetReadiness | null {
  if (!sets) return null
  const readiness: PCSetReadiness = {
    active: 0,
    inUse: 0,
    incomplete: 0,
    maintenance: 0,
    retired: 0,
  }
  sets.forEach((value) => {
    if (!isRecord(value)) return
    const status = String(value.computedStatus || value.status || '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
    if (status === 'active') readiness.active += 1
    else if (status === 'in_use') readiness.inUse += 1
    else if (status === 'incomplete') readiness.incomplete += 1
    else if (status === 'maintenance') readiness.maintenance += 1
    else if (status === 'retired') readiness.retired += 1
  })
  return readiness
}

async function fetchApi(endpoint: string): Promise<unknown> {
  const response = await fetch(endpoint, { cache: 'no-store', credentials: 'same-origin' })
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error(`The server returned an invalid response for ${endpoint}.`)
  }
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Request failed with status ${response.status}.`
    throw new ApiResponseError(message, response.status)
  }
  return payload
}

function parseUser(value: unknown): PortalUser | null {
  if (!isRecord(value) || !isRecord(value.user)) return null
  const { name, email, role, photo } = value.user
  if (typeof name !== 'string' || typeof email !== 'string' || typeof role !== 'string') return null
  return {
    name,
    email,
    role,
    photo: typeof photo === 'string' && photo.trim() ? photo : null,
    campus: typeof value.user.campus === 'string' ? value.user.campus : null,
  }
}

function formatNumber(value: number | null) {
  return value === null ? '—' : new Intl.NumberFormat().format(value)
}

function formatPercent(value: number | null, total: number | null) {
  if (value === null || total === null || total === 0) return '—'
  return `${Math.round((value / total) * 100)}%`
}

async function loadDashboardSnapshot(): Promise<DashboardData> {
  const endpoints = [
    { key: 'reports', url: '/api/reports-summary', type: 'record' },
    { key: 'maintenance', url: '/api/maintenance-summary', type: 'record' },
    { key: 'borrowing', url: '/api/borrow-summary', type: 'record' },
    { key: 'labs', url: '/api/computer-labs', type: 'labs' },
    { key: 'pcSets', url: '/api/equipment-sets', type: 'sets' },
    { key: 'notifications', url: '/api/admin/notifications', type: 'notifications' },
    { key: 'maintenanceRecords', url: '/api/maintenance', type: 'records' },
    { key: 'equipmentRecords', url: '/api/equipment', type: 'records' },
  ] as const
  const results = await Promise.allSettled(endpoints.map(({ url }) => fetchApi(url)))
  const nextData: DashboardData = { ...emptyDashboard, errors: [] }

  results.forEach((result, index) => {
    const endpoint = endpoints[index]
    if (result.status === 'rejected') {
      const message = result.reason instanceof Error ? result.reason.message : 'Request failed.'
      nextData.errors.push(`${endpoint.url}: ${message}`)
      return
    }
    const value = result.value
    if (endpoint.type === 'record') {
      if (isRecord(value)) nextData[endpoint.key] = value
      else nextData.errors.push(`${endpoint.url}: The response format was not recognized.`)
      return
    }
    const arrayKeys = endpoint.type === 'records'
      ? []
      : endpoint.type === 'labs'
        ? ['labs', 'computerLabs', 'data']
        : endpoint.type === 'sets'
          ? ['sets', 'equipmentSets', 'data']
          : ['notifications', 'data']
    const items = extractArray(value, arrayKeys)
    if (items) nextData[endpoint.key] = items
    else nextData.errors.push(`${endpoint.url}: The response format was not recognized.`)
  })

  return nextData
}

function useAdminSession(): AuthState {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    const loadContext = async () => {
      try {
        const response = await fetchApi('/api/admin/context')
        const user = parseUser(response)
        if (!user) throw new Error('The server returned incomplete administrator details.')
        if (active) setAuth({ status: 'ready', user })
      } catch (error) {
        if (!active) return
        if (error instanceof ApiResponseError && error.status === 401) {
          window.location.replace('/login')
          return
        }
        setAuth({
          status: 'denied',
          message: error instanceof Error ? error.message : 'Unable to verify administrator access.',
        })
      }
    }
    void loadContext()
    return () => {
      active = false
    }
  }, [])

  return auth
}

function useDashboardData(enabled: boolean) {
  const [data, setData] = useState<DashboardData>(emptyDashboard)
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    const nextData = await loadDashboardSnapshot()
    setData(nextData)
    setUpdatedAt(new Date())
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!enabled) return
    let active = true
    const loadInitialData = async () => {
      const nextData = await loadDashboardSnapshot()
      if (!active) return
      setData(nextData)
      setUpdatedAt(new Date())
      setLoading(false)
    }
    void loadInitialData()
    const intervalId = window.setInterval(() => void loadInitialData(), 60_000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [enabled])

  return { data, loading, updatedAt, refresh }
}

type MetricCardProps = {
  label: string
  value: number | null
  note: string
  icon: typeof Boxes
  tone: 'green' | 'blue' | 'amber' | 'violet'
  href?: string
}

function MetricCard({ label, value, note, icon: Icon, tone, href }: MetricCardProps) {
  const content = (
    <>
      <div className="admin-metric-head">
        <span className="admin-metric-total">TOTAL</span>
        <span className={`admin-metric-icon tone-${tone}`}><Icon aria-hidden="true" size={18} /></span>
      </div>
      <span className="admin-metric-label">{label}</span>
      <strong className="admin-metric-value">{formatNumber(value)}</strong>
      <span className="admin-metric-note">{note}</span>
      {href && <ArrowUpRight aria-hidden="true" className="admin-metric-arrow" size={16} />}
    </>
  )
  return href
    ? <a className="admin-metric-card" href={href}>{content}</a>
    : <article className="admin-metric-card">{content}</article>
}

type ChartItem = {
  label: string
  value: number | null
  color: string
}

function VerticalBarChart({ items }: { items: ChartItem[] }) {
  const maxValue = Math.max(1, ...items.map((item) => item.value ?? 0))
  return (
    <div aria-label={items.map((item) => `${item.label}: ${formatNumber(item.value)}`).join('; ')} className="admin-vertical-chart" role="img">
      {items.map((item) => (
        <div className="admin-vertical-bar-column" key={item.label}>
          <strong>{formatNumber(item.value)}</strong>
          <div className="admin-vertical-bar-space">
            <span
              className="admin-vertical-bar"
              style={{ backgroundColor: item.color, height: `${((item.value ?? 0) / maxValue) * 100}%` }}
            />
          </div>
          <span className="admin-vertical-bar-label">{item.label}</span>
        </div>
      ))}
    </div>
  )
}

function DonutChart({ items }: { items: ChartItem[] }) {
  const hasCompleteData = items.every((item) => item.value !== null)
  const total = items.reduce((sum, item) => sum + (item.value ?? 0), 0)
  const { stops } = items.reduce<{ offset: number; stops: string[] }>(
    (segments, item) => {
      const start = segments.offset
      const end = start + (total > 0 ? ((item.value ?? 0) / total) * 100 : 0)
      return {
        offset: end,
        stops: [...segments.stops, `${item.color} ${start}% ${end}%`],
      }
    },
    { offset: 0, stops: [] },
  )

  if (!hasCompleteData) {
    return (
      <div className="admin-empty-chart">
        <CircleAlert aria-hidden="true" size={22} />
        <span>Chart data is temporarily unavailable.</span>
      </div>
    )
  }

  return (
    <div className="admin-donut-layout">
      <div
        aria-label={items.map((item) => `${item.label}: ${formatNumber(item.value)}`).join('; ')}
        className="admin-donut"
        role="img"
        style={{ background: total > 0 ? `conic-gradient(${stops.join(', ')})` : '#e8efed' }}
      >
        <span>{formatNumber(total)}<small>TOTAL</small></span>
      </div>
      <div className="admin-donut-legend">
        {items.map((item) => (
          <span key={item.label}>
            <i style={{ backgroundColor: item.color }} />
            {item.label} ({formatNumber(item.value)})
          </span>
        ))}
      </div>
    </div>
  )
}

function DashboardPanel({
  title,
  eyebrow,
  description,
  icon: Icon,
  action,
  children,
  className = '',
}: {
  title: string
  eyebrow?: string
  description?: string
  icon?: typeof Boxes
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={`admin-panel ${className}`}>
      <div className="admin-panel-heading">
        {Icon && <span className="admin-panel-icon"><Icon aria-hidden="true" size={18} /></span>}
        <div className="admin-panel-title">
          {eyebrow && <span className="admin-panel-eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function AdminDashboardContent({ user, embedded = false }: { user: PortalUser; embedded?: boolean }) {
  const { data, loading, refresh } = useDashboardData(true)
  useEffect(() => {
    const handleWorkspaceRefresh = () => void refresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refresh])
  const reportTotal = numericValue(data.reports, 'equipmentTotal')
  const serviceable = numericValue(data.reports, 'serviceableCount')
  const unserviceable = numericValue(data.reports, 'unserviceableCount')
  const lost = numericValue(data.reports, 'lostCount')
  const totalUsers = numericValue(data.reports, 'totalUsers')
  const totalMaintenance = numericValue(data.maintenance, 'totalRequests')
  const pendingMaintenance = numericValue(data.maintenance, 'pendingRequests')
  const reviewMaintenance = numericValue(data.maintenance, 'inReviewRequests')
  const inProgressMaintenance = numericValue(data.maintenance, 'inProgressRequests')
  const resolvedMaintenance = numericValue(data.maintenance, 'resolvedRequests')
  const borrowed = numericValue(data.borrowing, 'borrowed')
  const returnedBorrowings = numericValue(data.borrowing, 'returned')
  const transferredBorrowings = numericValue(data.borrowing, 'takenOver')
  const pendingBorrows = getPendingBorrowCount(data.notifications)
  const labCount = data.labs?.length ?? null
  const setCount = data.pcSets?.length ?? null
  const pcSetReadiness = useMemo(() => getPCSetReadiness(data.pcSets), [data.pcSets])
  const pcSetsToReview = pcSetReadiness
    ? pcSetReadiness.incomplete + pcSetReadiness.maintenance
    : null
  const attentionCount = unserviceable !== null && lost !== null
    ? unserviceable + lost
    : null
  const openMaintenance = pendingMaintenance !== null &&
    reviewMaintenance !== null &&
    inProgressMaintenance !== null
    ? pendingMaintenance + reviewMaintenance + inProgressMaintenance
    : null
  const serviceableRatio = serviceable !== null && reportTotal !== null && reportTotal > 0
    ? `${Math.min(100, (serviceable / reportTotal) * 100)}%`
    : '0%'
  const recentActivities = useMemo(() => [
    ...(data.maintenanceRecords || [])
      .map((record) => toRecentActivity(record, 'maintenance'))
      .filter((activity): activity is RecentActivity => activity !== null),
    ...(data.equipmentRecords || [])
      .map((record) => toRecentActivity(record, 'equipment'))
      .filter((activity): activity is RecentActivity => activity !== null),
  ].sort((left, right) => right.timestamp - left.timestamp).slice(0, 3), [
    data.equipmentRecords,
    data.maintenanceRecords,
  ])
  const categoryCounts = useMemo(() => {
    const source = data.reports?.categoryCounts
    if (!isRecord(source)) return []
    return Object.entries(source)
      .map(([label, count]) => ({
        label,
        value: typeof count === 'number' && Number.isFinite(count) ? count : null,
      }))
      .sort((left, right) => (right.value ?? 0) - (left.value ?? 0))
      .slice(0, 8)
  }, [data.reports])

  const content = (
    <>
      {data.errors.length > 0 && (
        <div aria-live="polite" className="admin-data-alert" role="status">
          <CircleAlert aria-hidden="true" size={18} />
          <div>
            <strong>Some dashboard information could not be loaded.</strong>
            <details>
              <summary>View details ({data.errors.length})</summary>
              <ul>{data.errors.map((error) => <li key={error}>{error}</li>)}</ul>
            </details>
          </div>
        </div>
      )}

      <section aria-label="Facility summary" className="admin-metrics">
        <MetricCard
          href="/equipment-inventory"
          icon={Boxes}
          label="Total Equipment"
          note={`${formatPercent(serviceable, reportTotal)} serviceable`}
          tone="green"
          value={reportTotal}
        />
        <MetricCard
          href="/page/computer-labs"
          icon={Building2}
          label="Computer Labs"
          note="Registered facilities"
          tone="blue"
          value={labCount}
        />
        <MetricCard
          href="/page/facilities"
          icon={HardDrive}
          label="PC Sets"
          note="Configured workstations"
          tone="amber"
          value={setCount}
        />
        <MetricCard
          href="/user-management"
          icon={Users}
          label="Users"
          note="Registered accounts"
          tone="violet"
          value={totalUsers}
        />
      </section>

      <section aria-label="Facility reports" className="admin-dashboard-grid">
        <DashboardPanel
          description={`Borrowed, returned, and transferred equipment · ${formatNumber(pendingBorrows)} pending requests.`}
          eyebrow="LOAN ACTIVITY"
          icon={Activity}
          title="Borrow Equipment"
          action={<a aria-label="View borrow records" className="admin-panel-link" href="/borrow-equipment"><ArrowUpRight size={16} /></a>}
        >
          <VerticalBarChart
            items={[
              { label: 'Borrowed', value: borrowed, color: '#f59e0b' },
              { label: 'Returned', value: returnedBorrowings, color: '#22c55e' },
              { label: 'Taken Over', value: transferredBorrowings, color: '#38bdf8' },
            ]}
          />
        </DashboardPanel>

        <DashboardPanel
          description="Distribution of registered equipment by category."
          eyebrow="INVENTORY MIX"
          icon={Boxes}
          title="Equipment by Category"
          action={<a aria-label="View inventory reports" className="admin-panel-link" href="/page/reports"><ArrowUpRight size={16} /></a>}
        >
          {categoryCounts.length > 0 ? (
            <DonutChart items={categoryCounts.map((item, index) => ({
              ...item,
              color: ['#22c55e', '#38bdf8', '#f59e0b', '#a78bfa', '#f472b6', '#2dd4bf', '#fb923c', '#94a3b8'][index],
            }))} />
          ) : (
            <div className="admin-empty-chart">
              <PackageCheck aria-hidden="true" size={22} />
              <span>Category data will appear when equipment is registered.</span>
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel
          description="Current requests grouped by service status."
          eyebrow="SERVICE QUEUE"
          icon={Wrench}
          title="Maintenance Reports"
          action={<span className="admin-panel-total">{formatNumber(totalMaintenance)} total</span>}
        >
          <DonutChart
            items={[
              { label: 'Pending', value: pendingMaintenance, color: '#f59e0b' },
              { label: 'In Progress', value: inProgressMaintenance, color: '#0284c7' },
              { label: 'Resolved', value: resolvedMaintenance, color: '#15803d' },
            ]}
          />
        </DashboardPanel>
      </section>

      <section aria-label="Operations summary" className="admin-operations-pulse">
        <div className="admin-operations-heading">
          <div>
            <span className="admin-section-kicker">OPERATIONS PULSE</span>
            <h2>Operations at a glance</h2>
            <p>Inventory health, service workload, PC set readiness, and recent activity.</p>
          </div>
          <a href="/maintenance-monitoring">Open service queue <ArrowRight aria-hidden="true" size={15} /></a>
        </div>
        <div className="admin-operations-metrics">
          <a className="admin-operation-summary" href="/page/facilities">
            <span className="admin-operation-icon tone-green"><PackageCheck aria-hidden="true" size={18} /></span>
            <span className="admin-operation-copy">
              <strong>Serviceable equipment</strong>
              <small>{formatPercent(serviceable, reportTotal)} of tracked inventory</small>
            </span>
            <strong className="admin-operation-value">{formatNumber(serviceable)}</strong>
            <span className="admin-serviceable-track"><i style={{ width: serviceableRatio }} /></span>
          </a>
          <a className="admin-operation-summary" href="/page/facilities">
            <span className="admin-operation-icon tone-amber"><CircleAlert aria-hidden="true" size={18} /></span>
            <span className="admin-operation-copy">
              <strong>Needs attention</strong>
              <small>{formatNumber(unserviceable)} unserviceable · {formatNumber(lost)} lost</small>
            </span>
            <strong className="admin-operation-value">{formatNumber(attentionCount)}</strong>
          </a>
          <a className="admin-operation-summary" href="/maintenance-monitoring">
            <span className="admin-operation-icon tone-blue"><ClipboardCheck aria-hidden="true" size={18} /></span>
            <span className="admin-operation-copy">
              <strong>Open maintenance</strong>
              <small>{formatNumber(pendingMaintenance)} pending · {formatNumber(inProgressMaintenance)} in progress</small>
            </span>
            <strong className="admin-operation-value">{formatNumber(openMaintenance)}</strong>
          </a>
          <a className="admin-operation-summary" href="/page/facilities">
            <span className="admin-operation-icon tone-violet"><HardDrive aria-hidden="true" size={18} /></span>
            <span className="admin-operation-copy">
              <strong>PC sets to review</strong>
              <small>{formatNumber(pcSetReadiness?.incomplete ?? null)} incomplete · {formatNumber(pcSetReadiness?.maintenance ?? null)} in maintenance</small>
            </span>
            <strong className="admin-operation-value">{formatNumber(pcSetsToReview)}</strong>
          </a>
        </div>
        <div className="admin-operations-details">
          <DashboardPanel
            title="Recent activity & follow-ups"
            action={<a className="admin-text-link" href="/page/facilities">View inventory <ArrowRight size={14} /></a>}
          >
            {recentActivities.length > 0 ? (
              <div className="admin-recent-list">
                {recentActivities.map((activity) => {
                  const Icon = activity.kind === 'maintenance' ? Wrench : Boxes
                  return (
                    <article className="admin-recent-item" key={`${activity.kind}-${activity.timestamp}-${activity.title}`}>
                      <span className={`admin-recent-icon${activity.kind === 'maintenance' ? ' is-maintenance' : ''}`}>
                        <Icon aria-hidden="true" size={16} />
                      </span>
                      <div className="admin-recent-copy">
                        <span className="admin-recent-kind">{activity.kind === 'maintenance' ? 'MAINTENANCE REPORT' : 'INVENTORY UPDATE'}</span>
                        <strong>{activity.title}</strong>
                        <small>{activity.description} · {new Date(activity.timestamp).toLocaleDateString()}</small>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <div className="admin-empty-activity">
                <Activity aria-hidden="true" size={20} />
                <span>Recent service and inventory activity will appear here.</span>
              </div>
            )}
          </DashboardPanel>
          <DashboardPanel
            title="PC set readiness"
            action={<a className="admin-text-link" href="/page/facilities">View PC sets <ArrowRight size={14} /></a>}
          >
            <div className="admin-readiness-list">
              {[
                ['Active', pcSetReadiness?.active ?? null],
                ['In use', pcSetReadiness?.inUse ?? null],
                ['Incomplete', pcSetReadiness?.incomplete ?? null],
                ['Under maintenance', pcSetReadiness?.maintenance ?? null],
              ].map(([label, count]) => (
                <div className="admin-readiness-row" key={label}>
                  <span>{label}</span>
                  <strong>{formatNumber(typeof count === 'number' ? count : null)}</strong>
                </div>
              ))}
            </div>
          </DashboardPanel>
        </div>
      </section>

      <footer className="admin-dashboard-footer">
        <span>ComLab · Computer Laboratory Facilities Management System</span>
        <a href="/page/reports">View system reports <ArrowRight aria-hidden="true" size={14} /></a>
      </footer>
    </>
  )
  return embedded ? content : (
    <PortalShell
      activeHref="/admin-dashboard"
      notificationCount={data.notifications?.length}
      onRefresh={() => void refresh()}
      refreshing={loading}
      role="admin"
      title="Admin Dashboard"
      user={user}
    >
      {content}
    </PortalShell>
  )
}

function AdminDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const auth = useAdminSession()

  if (auth.status === 'loading') {
    return (
      <div className="admin-access-state" role="status">
        <span className="admin-loading-spinner" />
        <strong>Verifying administrator access…</strong>
      </div>
    )
  }

  if (auth.status === 'denied') {
    return (
      <div className="admin-access-state">
        <div className="admin-access-card">
          <CircleAlert aria-hidden="true" size={28} />
          <h1>Admin dashboard unavailable</h1>
          <p>{auth.message}</p>
          <a href="/">Return to ComLab</a>
        </div>
      </div>
    )
  }

  return <AdminDashboardContent embedded={embedded} user={auth.user} />
}

export default AdminDashboardPage

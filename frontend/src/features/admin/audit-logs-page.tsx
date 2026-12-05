import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, Download, FileText, LoaderCircle, Printer, RotateCcw, ShieldCheck } from 'lucide-react'
import './audit-logs.css'

type AuditEntry = {
  id: number | string
  userId?: number | string | null
  actorName?: string | null
  actorRole?: string | null
  actorCollege?: string | null
  action?: string | null
  module?: string | null
  description?: string | null
  resourceId?: string | null
  stationLocation?: string | null
  createdAt?: string
}

type TrailEntry = {
  id: number | string
  equipmentCode?: string | null
  equipmentName?: string | null
  equipmentId?: string | number | null
  serialNumber?: string | null
  actionType?: string
  actionDescription?: string
  performedByName?: string
  performedByCollege?: string
  performedByProgram?: string
  performedByYear?: string
  performedBySection?: string
  userRole?: string
  actionTimestamp?: string
  accountabilityFacultyName?: string | null
}

type PageMeta = { total?: number; totalPages?: number; page?: number }
type ApiPayload = { data?: AuditEntry[]; meta?: PageMeta; error?: string }
type TrailPayload = { success?: boolean; auditTrail?: TrailEntry[]; message?: string }
type UserOption = { id: number | string; name?: string; email?: string; campus?: string }

const dateRanges = [['all', 'All time'], ['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['year', 'This year']]
const actionLabels: Record<string, string> = {
  created: 'Registration', borrow_requested: 'Borrow request submitted', return_requested: 'Return marked by borrower',
  borrowed: 'Borrowed', returned: 'Returned', accountability_assigned: 'Assigned', accountability_removed: 'Unassigned',
  maintenance_started: 'Repair started', maintenance_completed: 'Repair completed', status_changed: 'Status changed',
  condition_changed: 'Condition changed', location_changed: 'Location changed', assigned_to_set: 'Set changed',
  removed_from_set: 'Removed from set', deleted: 'Disposed',
}

function formatDate(value: string | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function dateBounds(range: string) {
  if (range === 'all') return { start: '', end: '' }
  const now = new Date()
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (range === 'week') {
    const weekday = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - weekday)
  } else if (range === 'month') start.setDate(1)
  else if (range === 'year') { start.setMonth(0, 1) }
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  const isoDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return { start: isoDate(start), end: isoDate(end) }
}

function downloadCsv(filename: string, rows: string[][]) {
  if (!rows.length) return
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function displayAction(action: string | undefined) {
  const value = String(action || 'Activity')
  return actionLabels[value] || value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function errorFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to load audit data.'
}

export default function AuditLogsPage() {
  const [tab, setTab] = useState<'system' | 'pc' | 'equipment'>('system')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [pcActivation, setPcActivation] = useState(0)
  const [trailActivation, setTrailActivation] = useState(0)
  const [systemQuery, setSystemQuery] = useState('')
  const [userId, setUserId] = useState('')
  const [systemRange, setSystemRange] = useState('all')
  const [systemPage, setSystemPage] = useState(1)
  const [systemRows, setSystemRows] = useState<AuditEntry[]>([])
  const [systemMeta, setSystemMeta] = useState<PageMeta>({})
  const [systemLoading, setSystemLoading] = useState(false)
  const [systemError, setSystemError] = useState('')
  const [users, setUsers] = useState<UserOption[]>([])

  const [station, setStation] = useState('')
  const [pcRole, setPcRole] = useState('')
  const [pcAction, setPcAction] = useState('')
  const [pcPage, setPcPage] = useState(1)
  const [pcRows, setPcRows] = useState<AuditEntry[]>([])
  const [pcMeta, setPcMeta] = useState<PageMeta>({})
  const [pcLoadedKey, setPcLoadedKey] = useState('')
  const [pcFailure, setPcFailure] = useState<{ key: string; message: string } | null>(null)
  const [stations, setStations] = useState<string[]>([])

  const [trailQuery, setTrailQuery] = useState('')
  const [trailAction, setTrailAction] = useState('')
  const [trailRange, setTrailRange] = useState('all')
  const [trailDateFrom, setTrailDateFrom] = useState('')
  const [trailDateTo, setTrailDateTo] = useState('')
  const [trailRows, setTrailRows] = useState<TrailEntry[]>([])
  const [trailPage, setTrailPage] = useState(1)
  const [trailLoadedKey, setTrailLoadedKey] = useState('')
  const [trailFailure, setTrailFailure] = useState<{ key: string; message: string } | null>(null)
  const refreshAuditData = useCallback(() => setRefreshVersion((version) => version + 1), [])
  const pcRequestKey = JSON.stringify([pcActivation, station, pcRole, pcAction, pcPage, refreshVersion])
  const pcLoading = tab === 'pc' && pcLoadedKey !== pcRequestKey
  const pcError = pcFailure?.key === pcRequestKey ? pcFailure.message : ''
  const trailBounds = trailRange === 'custom' ? { start: trailDateFrom, end: trailDateTo } : dateBounds(trailRange)
  const trailValidationError = trailBounds.start && trailBounds.end && trailBounds.start > trailBounds.end
    ? 'The end date must be on or after the start date.'
    : ''
  const trailRequestKey = JSON.stringify([trailActivation, trailAction, trailRange, trailDateFrom, trailDateTo, refreshVersion])
  const trailLoading = tab === 'equipment' && !trailValidationError && trailLoadedKey !== trailRequestKey
  const trailError = trailValidationError || (trailFailure?.key === trailRequestKey ? trailFailure.message : '')

  function selectAuditTab(nextTab: 'system' | 'pc' | 'equipment') {
    if (nextTab !== tab && nextTab === 'pc') setPcActivation((version) => version + 1)
    if (nextTab !== tab && nextTab === 'equipment') setTrailActivation((version) => version + 1)
    setTab(nextTab)
  }

  useEffect(() => {
    const handleWorkspaceRefresh = () => refreshAuditData()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refreshAuditData])

  useEffect(() => {
    let active = true
    void fetch('/api/users?auditScope=1', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json() as UserOption[]
        if (active && Array.isArray(payload)) setUsers(payload.sort((a, b) => String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), undefined, { sensitivity: 'base' })))
      })
      .catch(() => {
        // Station options are optional; keep the log table usable if they fail to load.
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (tab !== 'system') return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSystemLoading(true)
      setSystemError('')
      const bounds = dateBounds(systemRange)
      const params = new URLSearchParams({ scope: 'system', page: String(systemPage), pageSize: '7' })
      if (systemQuery.trim()) params.set('q', systemQuery.trim())
      if (userId) params.set('userId', userId)
      if (bounds.start) params.set('dateFrom', bounds.start)
      if (bounds.end) params.set('dateTo', bounds.end)
      try {
        const response = await fetch(`/api/audit-logs?${params}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal })
        const payload = await response.json().catch(() => ({})) as ApiPayload
        if (!response.ok) throw new Error(payload.error || 'Failed to load system audit logs.')
        setSystemRows(Array.isArray(payload.data) ? payload.data : [])
        setSystemMeta(payload.meta || {})
      } catch (loadError) {
        if (!controller.signal.aborted) { setSystemRows([]); setSystemMeta({}); setSystemError(errorFrom(loadError)) }
      } finally { if (!controller.signal.aborted) setSystemLoading(false) }
    }, 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [tab, systemQuery, userId, systemRange, systemPage, refreshVersion])

  useEffect(() => {
    if (tab !== 'pc') return
    let active = true
    void (async () => {
      const params = new URLSearchParams({ scope: 'pc-station', page: String(pcPage), pageSize: '25' })
      if (station) params.set('station', station)
      if (pcRole) params.set('role', pcRole)
      if (pcAction) params.set('action', pcAction)
      try {
        const response = await fetch(`/api/audit-logs?${params}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
        const payload = await response.json().catch(() => ({})) as ApiPayload
        if (!response.ok) throw new Error(payload.error || 'Failed to load PC station logs.')
        if (active) { setPcRows(Array.isArray(payload.data) ? payload.data : []); setPcMeta(payload.meta || {}) }
      } catch (loadError) {
        if (active) {
          setPcRows([])
          setPcMeta({})
          setPcFailure({ key: pcRequestKey, message: errorFrom(loadError) })
        }
      } finally {
        if (active) setPcLoadedKey(pcRequestKey)
      }
    })()
    return () => { active = false }
  }, [tab, station, pcRole, pcAction, pcPage, pcRequestKey])

  useEffect(() => {
    if (tab !== 'pc' || stations.length) return
    let active = true
    void fetch('/api/equipment-sets', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json().catch(() => ({})) as { sets?: { setId?: string }[] }
        if (active && Array.isArray(payload.sets)) {
          setStations([...new Set(payload.sets.map((set) => String(set.setId || '').trim()).filter(Boolean))].sort())
        }
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [tab, stations.length])

  useEffect(() => {
    if (tab !== 'equipment') return
    const controller = new AbortController()
    if (trailValidationError) return () => controller.abort()
    const params = new URLSearchParams({ limit: '5000' })
    if (trailAction) params.set('actionType', trailAction)
    if (trailBounds.start) params.set('startDate', `${trailBounds.start}T00:00:00`)
    if (trailBounds.end) params.set('endDate', `${trailBounds.end}T23:59:59`)
    void fetch(`/api/equipment-audit-trail?${params}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' }, signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({})) as TrailPayload
        if (!response.ok || !payload.success) throw new Error(payload.message || 'Failed to load equipment audit trail.')
        if (!controller.signal.aborted) { setTrailRows(Array.isArray(payload.auditTrail) ? payload.auditTrail : []); setTrailPage(1) }
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setTrailRows([])
          setTrailFailure({ key: trailRequestKey, message: errorFrom(loadError) })
        }
      })
      .finally(() => { if (!controller.signal.aborted) setTrailLoadedKey(trailRequestKey) })
    return () => controller.abort()
  }, [tab, trailAction, trailBounds.end, trailBounds.start, trailRequestKey, trailValidationError])

  const filteredTrail = useMemo(() => {
    const term = trailQuery.trim().toLocaleLowerCase()
    return trailRows.filter((entry) => !term || [
      entry.equipmentName, entry.equipmentCode, entry.serialNumber, entry.equipmentId, entry.actionType,
      entry.actionDescription, entry.performedByName, entry.performedByCollege, entry.performedByProgram,
      entry.performedByYear, entry.performedBySection, entry.userRole,
    ].some((value) => String(value ?? '').toLocaleLowerCase().includes(term)))
  }, [trailRows, trailQuery])
  const trailPageCount = Math.max(1, Math.ceil(filteredTrail.length / 7))
  const trailPageRows = filteredTrail.slice((trailPage - 1) * 7, trailPage * 7)
  const systemPages = Math.max(1, Number(systemMeta.totalPages) || 1)
  const pcPages = Math.max(1, Number(pcMeta.totalPages) || 1)

  async function exportSystemCsv() {
    const bounds = dateBounds(systemRange)
    const params = new URLSearchParams({ scope: 'system', page: '1', pageSize: '5000', exportAll: '1' })
    if (systemQuery.trim()) params.set('q', systemQuery.trim())
    if (userId) params.set('userId', userId)
    if (bounds.start) params.set('dateFrom', bounds.start)
    if (bounds.end) params.set('dateTo', bounds.end)
    try {
      const response = await fetch(`/api/audit-logs?${params}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      const payload = await response.json().catch(() => ({})) as ApiPayload
      if (!response.ok) throw new Error(payload.error || 'Could not load export data.')
      const entries = Array.isArray(payload.data) ? payload.data : []
      downloadCsv('system-audit-logs.csv', [
        ['Actor', 'Role', 'Action', 'Module', 'Description', 'Date / Time'],
        ...entries.map((entry) => [entry.actorName || 'Unknown', entry.actorRole || '', entry.action || '', entry.module || '', entry.description || '', formatDate(entry.createdAt)]),
      ])
    } catch (exportError) { setSystemError(errorFrom(exportError)) }
  }

  async function exportPcCsv() {
    const params = new URLSearchParams({ scope: 'pc-station', page: '1', pageSize: '5000', exportAll: '1' })
    if (station) params.set('station', station)
    if (pcRole) params.set('role', pcRole)
    if (pcAction) params.set('action', pcAction)
    try {
      const response = await fetch(`/api/audit-logs?${params}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      const payload = await response.json().catch(() => ({})) as ApiPayload
      if (!response.ok) throw new Error(payload.error || 'Could not load export data.')
      const entries = Array.isArray(payload.data) ? payload.data : []
      downloadCsv('pc-station-logs.csv', [
        ['User', 'Role', 'Action', 'Station', 'Location', 'Description', 'Date / Time'],
        ...entries.map((entry) => [entry.actorName || 'Unknown', entry.actorRole || '', entry.action || '', entry.resourceId || '', entry.stationLocation || '', entry.description || '', formatDate(entry.createdAt)]),
      ])
    } catch (exportError) { setPcFailure({ key: pcRequestKey, message: errorFrom(exportError) }) }
  }

  function exportTrailCsv() {
    downloadCsv('equipment-audit-trail.csv', [
      ['Equipment', 'Serial Number', 'Action', 'Description', 'Performed By', 'Role', 'Date / Time'],
      ...filteredTrail.map((entry) => [entry.equipmentName || entry.equipmentCode || '', entry.serialNumber || '', displayAction(entry.actionType), entry.actionDescription || '', entry.performedByName || '', entry.userRole || '', formatDate(entry.actionTimestamp)]),
    ])
  }

  function clearPcFilters() {
    setStation('')
    setPcRole('')
    setPcAction('')
    setPcPage(1)
  }

  return (
    <main className="audit-logs-feature">
      <header className="alf-hero"><div><span className="alf-eyebrow">System oversight</span><h1>Audit Logs</h1><p>Review system changes, PC station sessions, and equipment activity.</p></div><span className="alf-hero-icon"><ShieldCheck size={21} /></span></header>
      <div className="alf-tabs" role="tablist" aria-label="Audit views">
        <button type="button" role="tab" aria-selected={tab === 'system'} onClick={() => selectAuditTab('system')}><Activity size={16} /> System Logs</button>
        <button type="button" role="tab" aria-selected={tab === 'equipment'} onClick={() => selectAuditTab('equipment')}><FileText size={16} /> Equipment Audit Trail</button>
        <button type="button" role="tab" aria-selected={tab === 'pc'} onClick={() => selectAuditTab('pc')}><CalendarDays size={16} /> PC Logs</button>
      </div>

      {tab === 'system' && <section className="alf-panel">
        <div className="alf-filter-grid">
          <label>Search<input type="search" value={systemQuery} onChange={(event) => { setSystemQuery(event.target.value); setSystemPage(1) }} placeholder="Search audit logs…" /></label>
          <label>User<select value={userId} onChange={(event) => { setUserId(event.target.value); setSystemPage(1) }}><option value="">All users</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name || user.email || `User ${user.id}`}{user.campus ? ` (${user.campus})` : ''}</option>)}</select></label>
          <label>Date range<select value={systemRange} onChange={(event) => { setSystemRange(event.target.value); setSystemPage(1) }}>{dateRanges.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Campus<div className="alf-readonly">All Campuses</div></label>
          <div className="alf-export-actions"><button type="button" className="alf-button alf-button-soft" onClick={() => void exportSystemCsv()} disabled={systemLoading}><Download size={15} /> Export CSV</button><button type="button" className="alf-button alf-button-primary" onClick={() => window.print()} disabled={systemLoading}><Printer size={15} /> Print / PDF</button></div>
        </div>
        <AuditTable loading={systemLoading} error={systemError} rows={systemRows} mode="system" />
        <footer className="alf-pagination"><span>{systemMeta.total ? `Showing ${(systemPage - 1) * 7 + 1}–${Math.min((systemPage - 1) * 7 + systemRows.length, Number(systemMeta.total))} of ${systemMeta.total} entries` : systemError ? 'Audit log query failed.' : 'No audit entries found.'}</span><div><button type="button" onClick={() => setSystemPage((value) => Math.max(1, value - 1))} disabled={systemLoading || systemPage <= 1}>Previous</button><span>Page {systemPage} of {systemPages}</span><button type="button" onClick={() => setSystemPage((value) => Math.min(systemPages, value + 1))} disabled={systemLoading || systemPage >= systemPages}>Next</button></div></footer>
      </section>}

      {tab === 'pc' && <section className="alf-panel">
        <div className="alf-section-heading"><div><span className="alf-eyebrow">Station activity</span><h2>PC Logs</h2><p>PC station login and logout activity.</p></div><div className="alf-export-actions"><button type="button" className="alf-button alf-button-soft" onClick={() => void exportPcCsv()} disabled={pcLoading}><Download size={15} /> Export CSV</button><button type="button" className="alf-button alf-button-primary" onClick={() => window.print()} disabled={pcLoading}><Printer size={15} /> Print / PDF</button></div></div>
        <div className="alf-filter-grid alf-pc-filters">
          <label>PC station<select value={station} onChange={(event) => { setStation(event.target.value); setPcPage(1) }}><option value="">All PC stations</option>{stations.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Role<select value={pcRole} onChange={(event) => { setPcRole(event.target.value); setPcPage(1) }}><option value="">All roles</option><option value="admin">Admin</option><option value="faculty">Faculty</option><option value="student">Student</option></select></label>
          <label>Action<select value={pcAction} onChange={(event) => { setPcAction(event.target.value); setPcPage(1) }}><option value="">All actions</option><option value="login">Login</option><option value="logout">Logout</option></select></label>
          <button type="button" className="alf-button alf-button-soft" onClick={clearPcFilters}><RotateCcw size={15} /> Clear filters</button>
        </div>
        <AuditTable loading={pcLoading} error={pcError} rows={pcRows} mode="pc" />
        <footer className="alf-pagination"><span>{pcMeta.total ? `Showing ${(pcPage - 1) * 25 + 1}–${Math.min((pcPage - 1) * 25 + pcRows.length, Number(pcMeta.total))} of ${pcMeta.total} entries` : pcError ? 'PC log query failed.' : 'No PC station logs found.'}</span><div><button type="button" onClick={() => setPcPage((value) => Math.max(1, value - 1))} disabled={pcLoading || pcPage <= 1}>Previous</button><span>Page {pcPage} of {pcPages}</span><button type="button" onClick={() => setPcPage((value) => Math.min(pcPages, value + 1))} disabled={pcLoading || pcPage >= pcPages}>Next</button></div></footer>
      </section>}

      {tab === 'equipment' && <section className="alf-panel">
        <div className="alf-section-heading"><div><span className="alf-eyebrow">Inventory events</span><h2>Equipment Audit Trail</h2><p>Equipment registration, assignment, status, and maintenance history.</p></div><div className="alf-export-actions"><button type="button" className="alf-button alf-button-soft" onClick={exportTrailCsv} disabled={trailLoading || !filteredTrail.length}><Download size={15} /> Export CSV</button><button type="button" className="alf-button alf-button-primary" onClick={() => window.print()} disabled={trailLoading}><Printer size={15} /> Print / PDF</button></div></div>
        <div className="alf-filter-grid alf-trail-filters">
          <label>Search<input type="search" value={trailQuery} onChange={(event) => { setTrailQuery(event.target.value); setTrailPage(1) }} placeholder="Equipment, serial, user…" /></label>
          <label>Action<select value={trailAction} onChange={(event) => setTrailAction(event.target.value)}><option value="">All actions</option>{Object.entries(actionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Date range<select value={trailRange} onChange={(event) => setTrailRange(event.target.value)}>{dateRanges.map(([value, label]) => <option key={value} value={value}>{label}</option>)}<option value="custom">Custom dates</option></select></label>
          <button type="button" className="alf-button alf-button-soft" onClick={() => { setTrailQuery(''); setTrailAction(''); setTrailRange('all'); setTrailDateFrom(''); setTrailDateTo(''); setTrailPage(1) }}><RotateCcw size={15} /> Clear filters</button>
          {trailRange === 'custom' && <div className="alf-date-range"><label>From<input type="date" value={trailDateFrom} onChange={(event) => { setTrailDateFrom(event.target.value); setTrailPage(1) }} max={trailDateTo || undefined} /></label><label>To<input type="date" value={trailDateTo} onChange={(event) => { setTrailDateTo(event.target.value); setTrailPage(1) }} min={trailDateFrom || undefined} /></label></div>}
        </div>
        <div className="alf-table-scroll"><table className="alf-table"><thead><tr><th>Equipment</th><th>Serial</th><th>Action</th><th>Performed by</th><th>Date / time</th></tr></thead><tbody>
          {trailLoading && <tr><td className="alf-empty" colSpan={5}><LoaderCircle className="alf-spin" size={18} /> Loading equipment audit trail…</td></tr>}
          {!trailLoading && trailError && <tr><td className="alf-empty alf-error" colSpan={5}>{trailError}</td></tr>}
          {!trailLoading && !trailError && trailPageRows.map((entry) => <tr key={entry.id}><td><strong>{entry.equipmentName || entry.equipmentCode || entry.equipmentId || 'Equipment'}</strong>{entry.equipmentCode && entry.equipmentName && <small>{entry.equipmentCode}</small>}<details className="alf-row-details"><summary>Details</summary><p>{entry.actionDescription || 'No description available.'}</p>{entry.accountabilityFacultyName && <p>Accountable faculty: {entry.accountabilityFacultyName}</p>}</details></td><td>{entry.serialNumber || '—'}</td><td><span className="alf-action-pill">{displayAction(entry.actionType)}</span></td><td>{entry.performedByName || 'Unknown'}<small>{[entry.userRole, entry.performedByCollege, entry.performedByProgram].filter(Boolean).join(' · ')}</small></td><td>{formatDate(entry.actionTimestamp)}</td></tr>)}
          {!trailLoading && !trailError && trailPageRows.length === 0 && <tr><td className="alf-empty" colSpan={5}>No equipment events match these filters.</td></tr>}
        </tbody></table></div>
        <footer className="alf-pagination"><span>{filteredTrail.length ? `Showing ${(trailPage - 1) * 7 + 1}–${Math.min(trailPage * 7, filteredTrail.length)} of ${filteredTrail.length} entries` : trailError ? 'Equipment audit trail query failed.' : 'No equipment audit entries found.'}</span><div><button type="button" onClick={() => setTrailPage((value) => Math.max(1, value - 1))} disabled={trailPage <= 1}>Previous</button><span>Page {trailPage} of {trailPageCount}</span><button type="button" onClick={() => setTrailPage((value) => Math.min(trailPageCount, value + 1))} disabled={trailPage >= trailPageCount}>Next</button></div></footer>
      </section>}
    </main>
  )
}

function AuditTable({ loading, error, rows, mode }: { loading: boolean; error: string; rows: AuditEntry[]; mode: 'system' | 'pc' }) {
  const pc = mode === 'pc'
  const columnCount = pc ? 6 : 6
  return <div className="alf-table-scroll"><table className="alf-table"><thead><tr>{pc ? <><th>User</th><th>Role</th><th>Event</th><th>PC Station</th><th>Details</th><th>Date / time</th></> : <><th>Actor</th><th>Role</th><th>Action</th><th>Module</th><th>Description</th><th>Date / time</th></>}</tr></thead><tbody>
    {loading && <tr><td className="alf-empty" colSpan={columnCount}><LoaderCircle className="alf-spin" size={18} /> Loading {pc ? 'PC station' : 'system'} logs…</td></tr>}
    {!loading && error && <tr><td className="alf-empty alf-error" colSpan={columnCount}>{error}</td></tr>}
    {!loading && !error && rows.map((entry) => <tr key={entry.id}>
      <td><strong>{entry.actorName || 'Unknown user'}</strong>{entry.actorCollege && <small>{entry.actorCollege}</small>}</td>
      <td><span className="alf-role-pill">{entry.actorRole || 'N/A'}</span></td>
      <td><span className="alf-action-pill">{entry.action || 'Activity'}</span></td>
      {pc ? <>
        <td>{entry.resourceId || 'Unknown station'}{entry.stationLocation && <small>{entry.stationLocation}</small>}</td>
        <td><details className="alf-row-details"><summary>View details</summary><p>{entry.description || 'No additional details were recorded.'}</p></details></td>
        <td>{formatDate(entry.createdAt)}</td>
      </> : <>
        <td>{entry.module || 'System'}</td><td className="alf-description">{entry.description || '—'}</td><td>{formatDate(entry.createdAt)}</td>
      </>}
    </tr>)}
    {!loading && !error && rows.length === 0 && <tr><td className="alf-empty" colSpan={columnCount}>No matching audit entries.</td></tr>}
  </tbody></table></div>
}

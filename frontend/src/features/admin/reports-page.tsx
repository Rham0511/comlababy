import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Download, FileText, LoaderCircle, Printer, RotateCcw, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react'
import './reports.css'

type ReportType = 'Equipment Inventory' | 'Borrow Equipment' | 'Maintenance' | 'Attendance' | 'User Activity'
type ReportRecord = Record<string, unknown>
type ReportColumn = { label: string; get: (record: ReportRecord) => unknown }
type ReportConfig = { title: string; columns: ReportColumn[] }
type ReportFilters = { campus: string; laboratory: string; status: string; period: string; dateFrom: string; dateTo: string; search: string; technician: string; issueType: string }

function nestedName(value: unknown) {
  if (!value || typeof value !== 'object') return ''
  const name = (value as { name?: unknown }).name
  return name == null ? '' : String(name)
}

const reportTypes: ReportType[] = ['Equipment Inventory', 'Borrow Equipment', 'Maintenance', 'Attendance', 'User Activity']
const reportDefinitions: Record<ReportType, ReportConfig> = {
  'Equipment Inventory': {
    title: 'Equipment Inventory Report',
    columns: [
      { label: 'Equipment / Asset ID', get: (row) => row.equipmentId || row.id || '—' },
      { label: 'Article', get: (row) => row.name || row.equipmentName || nestedName(row.equipment) || '—' },
      { label: 'Serial Number', get: (row) => row.serialNumber },
      { label: 'Qty', get: (row) => row.quantity },
      { label: 'Condition', get: (row) => row.condition || row.status },
      { label: 'Status', get: (row) => row.status },
      { label: 'Date Added', get: (row) => row.dateAdded || row.date_added },
    ],
  },
  'Borrow Equipment': {
    title: 'Borrow Equipment Report',
    columns: [
      { label: 'Borrower', get: (row) => row.borrowerName || row.name },
      { label: 'Borrower Type', get: (row) => row.borrowerType },
      { label: 'Equipment', get: (row) => row.equipmentName || row.equipmentId },
      { label: 'Quantity', get: (row) => row.quantity },
      { label: 'Borrow Date', get: (row) => row.borrowDate },
      { label: 'Return Date', get: (row) => row.returnDate || row.expectedReturnDate },
      { label: 'Status', get: (row) => row.status },
    ],
  },
  Maintenance: {
    title: 'Maintenance Report',
    columns: [
      { label: 'Equipment', get: (row) => row.equipmentName || row.equipmentId || nestedName(row.equipment) },
      { label: 'Damage Description', get: (row) => row.description || row.issueTitle || row.damageDescription },
      { label: 'Priority', get: (row) => row.priority || 'Normal' },
      { label: 'Technician', get: (row) => row.technicianName || nestedName(row.technician) || 'Unassigned' },
      { label: 'Date Reported', get: (row) => row.dateReported || row.createdAt },
      { label: 'Status', get: (row) => row.status },
    ],
  },
  Attendance: {
    title: 'Attendance Report',
    columns: [
      { label: 'Student', get: (row) => row.fullName || row.name || row.studentId },
      { label: 'Laboratory', get: (row) => row.lab || row.laboratoryRoom },
      { label: 'Date', get: (row) => row.date },
      { label: 'Time In', get: (row) => row.timeIn || row.time },
      { label: 'Time Out', get: (row) => row.timeOut },
      { label: 'Status', get: (row) => row.status },
    ],
  },
  'User Activity': {
    title: 'User Activity Report',
    columns: [
      { label: 'User', get: (row) => row.user || row.name },
      { label: 'Role', get: (row) => row.role },
      { label: 'Activity', get: (row) => row.activity },
      { label: 'Date', get: (row) => row.date || row.createdAt },
      { label: 'Time', get: (row) => row.time || row.timeIn },
    ],
  },
}

const statuses: Record<ReportType, string[]> = {
  'Equipment Inventory': ['Serviceable', 'Unserviceable', 'In Use', 'Under Maintenance', 'For Repair', 'For Disposal', 'Lost', 'Missing'],
  'Borrow Equipment': ['Pending', 'Borrowed', 'Returned', 'Overdue'],
  Maintenance: ['Pending', 'In Progress', 'Resolved', 'Rejected'],
  Attendance: ['Present', 'Late', 'Absent'],
  'User Activity': ['Account Created', 'Account Updated'],
}
const periodOptions = [
  ['all', 'All records'], ['today', 'Today'], ['week', 'This week'], ['month', 'This month'],
  ['semester', 'This semester'], ['school-year', 'This school year'], ['custom', 'Custom dates'],
]

const initialFilters: ReportFilters = {
  campus: 'All Campuses', laboratory: '', status: '', period: 'all', dateFrom: '', dateTo: '', search: '', technician: '', issueType: '',
}

function valueText(value: unknown) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') return String((value as Record<string, unknown>).name || JSON.stringify(value))
  return String(value)
}

function formatValue(value: unknown) {
  const text = valueText(value)
  if (text === '—') return text
  const date = new Date(text)
  if (/^\d{4}-\d{2}-\d{2}/.test(text) && !Number.isNaN(date.getTime())) return date.toLocaleString()
  return text
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to load report data.'
}

function getSummary(type: ReportType, records: ReportRecord[]) {
  const count = (needle: string, field: 'status' | 'condition' | 'activity' = 'status') =>
    records.filter((row) => String(row[field] || '').toLocaleLowerCase().includes(needle.toLocaleLowerCase())).length
  if (type === 'Equipment Inventory') {
    return [
      ['Total records', records.length],
      ['Total units', records.reduce((sum, row) => sum + Math.max(0, Number(row.quantity) || 0), 0)],
      ['Serviceable', records.filter((row) => String(row.status || row.condition || '').toLowerCase() === 'serviceable').length],
      ['Needs attention', count('unserviceable', 'condition') + count('missing') + count('lost')],
    ]
  }
  if (type === 'Borrow Equipment') return [['Total records', records.length], ['Borrowed', count('borrowed')], ['Returned', count('returned')]]
  if (type === 'Maintenance') return [['Total records', records.length], ['Pending', count('pending')], ['In progress', count('progress')], ['Resolved', count('resolved')]]
  if (type === 'Attendance') return [['Total records', records.length], ['Present', count('present')], ['Absent', count('absent')], ['Late', count('late')]]
  return [['Total records', records.length], ['Accounts created', count('created', 'activity')], ['Accounts updated', count('updated', 'activity')]]
}

export default function ReportsPage() {
  const [type, setType] = useState<ReportType>(() => window.location.pathname === '/maintenance-reports' ? 'Maintenance' : 'Equipment Inventory')
  const [filters, setFilters] = useState<ReportFilters>(initialFilters)
  const [records, setRecords] = useState<ReportRecord[]>([])
  const [campuses, setCampuses] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [restricted, setRestricted] = useState<{ campus: string; total: number } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const refreshReports = useCallback(() => setRefreshVersion((version) => version + 1), [])

  useEffect(() => {
    let active = true
    void fetch('/api/equipment/campus-totals', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return
        const payload = await response.json() as { campusCounts?: Record<string, unknown> }
        if (!active) return
        const options = Object.keys(payload.campusCounts || {})
          .map((campus) => campus.trim().replace(/\s*campus\s*$/i, '').trim())
          .filter(Boolean)
          .map((campus) => `${campus} Campus`)
        setCampuses([...new Set(options)].sort((a, b) => a.localeCompare(b)))
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [])
  useEffect(() => {
    const handleWorkspaceRefresh = () => refreshReports()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refreshReports])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      setRestricted(null)
      const params = new URLSearchParams({
        reportType: type,
        campus: filters.campus || 'All Campuses',
        reportPeriod: filters.period === 'custom' ? 'all' : filters.period,
      })
      if (filters.status) params.set('status', filters.status)
      if (filters.laboratory) params.set('laboratory', filters.laboratory)
      if (filters.search.trim()) params.set('search', filters.search.trim())
      if (filters.period === 'custom') {
        if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
        if (filters.dateTo) params.set('dateTo', filters.dateTo)
      }
      if (filters.period === 'custom' && filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
        setRecords([])
        setError('The end date must be on or after the start date.')
        setLoading(false)
        return
      }
      try {
        const response = await fetch(`/api/reports?${params}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })
        const payload = await response.json().catch(() => ({})) as ReportRecord[] | { records?: ReportRecord[]; meta?: ReportRecord }
        if (!response.ok) throw new Error(String((payload as ReportRecord).error || `Unable to load report data (HTTP ${response.status}).`))
        const data = Array.isArray(payload) ? payload : Array.isArray(payload.records) ? payload.records : []
        const meta = Array.isArray(payload) ? {} : payload.meta || {}
        if (meta.restricted) {
          setRestricted({ campus: String(meta.restrictedCampus || filters.campus), total: Number(meta.campusTotal) || data.length })
          setRecords([])
        } else {
          setRecords(data)
        }
        setPage(1)
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setRecords([])
          setError(errorText(loadError))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [type, filters, refreshVersion])

  const laboratoryOptions = useMemo(() => [...new Set(records.map((row) => String(row.laboratoryRoom || row.lab || row.laboratory_room || row.laboratory || '').trim()).filter(Boolean))].sort(), [records])
  const technicianOptions = useMemo(() => [...new Set(records.map((row) => String(row.technicianName || (row.technician as Record<string, unknown> | undefined)?.name || '').trim()).filter(Boolean))].sort(), [records])
  const issueOptions = useMemo(() => [...new Set(records.map((row) => String(row.issueType || row.damageType || row.category || '').trim()).filter(Boolean))].sort(), [records])
  const filteredRecords = useMemo(() => records.filter((row) => {
    const technician = String(row.technicianName || (row.technician as Record<string, unknown> | undefined)?.name || '')
    const issueType = String(row.issueType || row.damageType || row.category || '')
    return (!filters.technician || technician === filters.technician) && (!filters.issueType || issueType === filters.issueType)
  }), [records, filters.technician, filters.issueType])
  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const rows = filteredRecords.slice((page - 1) * pageSize, page * pageSize)
  const config = reportDefinitions[type]
  const reportSummary = getSummary(type, filteredRecords)

  function updateFilters(patch: Partial<ReportFilters>) {
    setPage(1)
    setFilters((current) => ({ ...current, ...patch }))
  }

  function clearFilters() {
    setFilters(initialFilters)
    setPage(1)
  }

  function exportCsv() {
    if (!filteredRecords.length) return
    const csvRows = [
      config.columns.map((column) => column.label),
      ...filteredRecords.map((record) => config.columns.map((column) => valueText(column.get(record)))),
    ]
    const csv = csvRows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${type.toLocaleLowerCase().replaceAll(' ', '-')}-report.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="reports-feature">
      <header className="rpt-hero">
        <div><span className="rpt-eyebrow">Reporting Center</span><h1>Reports</h1><p>Filter live records, review a report preview, and print or export the current result set.</p></div>
        <div className="rpt-scope"><span>Report scope</span><strong>{filters.campus || 'All Campuses'}</strong></div>
      </header>

      <section className="rpt-panel">
        <div className="rpt-panel-title"><span className="rpt-icon"><SlidersHorizontal size={18} /></span><div><h2>Build a report</h2><p>Choose the report type and refine records with filters.</p></div></div>
        <div className="rpt-filter-grid">
          <label>Report type<select value={type} onChange={(event) => { setType(event.target.value as ReportType); setFilters(initialFilters) }}>{reportTypes.map((option) => <option key={option}>{option}</option>)}</select></label>
          <label>Campus<select value={filters.campus} onChange={(event) => updateFilters({ campus: event.target.value })}><option>All Campuses</option>{campuses.map((campus) => <option key={campus}>{campus}</option>)}</select></label>
          {type !== 'User Activity' && <label>Laboratory<select value={filters.laboratory} onChange={(event) => updateFilters({ laboratory: event.target.value })}><option value="">All Laboratories</option>{laboratoryOptions.map((option) => <option key={option}>{option}</option>)}</select></label>}
          <label>{type === 'User Activity' ? 'Activity' : 'Status'}<select value={filters.status} onChange={(event) => updateFilters({ status: event.target.value })}><option value="">{type === 'User Activity' ? 'All Activities' : 'All Statuses'}</option>{statuses[type].map((status) => <option key={status}>{status}</option>)}</select></label>
          <label>Report period<select value={filters.period} onChange={(event) => updateFilters({ period: event.target.value })}>{periodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          {type === 'Maintenance' && <label>Technician<select value={filters.technician} onChange={(event) => updateFilters({ technician: event.target.value })}><option value="">All Technicians</option>{technicianOptions.map((option) => <option key={option}>{option}</option>)}</select></label>}
          {type === 'Maintenance' && <label>Issue type<select value={filters.issueType} onChange={(event) => updateFilters({ issueType: event.target.value })}><option value="">All Issue Types</option>{issueOptions.map((option) => <option key={option}>{option}</option>)}</select></label>}
          {filters.period === 'custom' && <div className="rpt-date-range">
            <label>From<input type="date" value={filters.dateFrom} onChange={(event) => updateFilters({ dateFrom: event.target.value })} /></label>
            <label>To<input type="date" value={filters.dateTo} onChange={(event) => updateFilters({ dateTo: event.target.value })} /></label>
          </div>}
          <label className="rpt-search-label">Search<div className="rpt-search"><Search size={16} /><input type="search" value={filters.search} onChange={(event) => updateFilters({ search: event.target.value })} placeholder="Search matching records" /></div></label>
          <div className="rpt-filter-actions"><button type="button" className="rpt-button rpt-button-soft" onClick={clearFilters}><RotateCcw size={15} /> Reset</button></div>
        </div>
      </section>

      <section className="rpt-panel rpt-preview" id="rpt-print-area">
        <div className="rpt-preview-heading">
          <div><span className="rpt-eyebrow">Preview</span><h2>{config.title}</h2><p>{loading ? 'Updating preview…' : `${restricted ? `${restricted.total} total records` : `${filteredRecords.length} matching records`}${filters.campus ? ` · ${filters.campus}` : ''}`}</p></div>
          <div className="rpt-export-actions">
            <button type="button" className="rpt-button rpt-button-soft" onClick={exportCsv} disabled={loading || !filteredRecords.length}><Download size={16} /> Export CSV</button>
            <button type="button" className="rpt-button rpt-button-primary" onClick={() => window.print()} disabled={loading || !filteredRecords.length}><Printer size={16} /> Print / PDF</button>
          </div>
        </div>

        {restricted ? (
          <div className="rpt-restricted"><TriangleAlert size={20} /><div><strong>Detailed records are restricted</strong><p>Access to individual rows is not available for {restricted.campus}. The API reports {restricted.total} matching records.</p></div></div>
        ) : (
          <>
            {!error && <div className="rpt-summary-grid">{reportSummary.map(([label, value]) => <article key={label}><span>{label}</span><strong>{value.toLocaleString()}</strong></article>)}</div>}
            {error && <p className="rpt-error" role="alert">{error}</p>}
            <div className="rpt-table-scroll">
              <table className="rpt-table">
                <thead><tr>{config.columns.map((column) => <th key={column.label}>{column.label}</th>)}</tr></thead>
                <tbody>
                  {loading && <tr><td className="rpt-empty" colSpan={config.columns.length}><LoaderCircle className="rpt-spin" size={18} /> Loading report data…</td></tr>}
                  {!loading && !error && rows.map((row, index) => <tr key={String(row.id || row.reportId || `${page}-${index}`)}>{config.columns.map((column) => <td key={column.label}>{formatValue(column.get(row))}</td>)}</tr>)}
                  {!loading && !error && rows.length === 0 && <tr><td className="rpt-empty" colSpan={config.columns.length}><FileText size={20} />No records match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
            {!loading && filteredRecords.length > 0 && <footer className="rpt-pagination">
              <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filteredRecords.length)} of {filteredRecords.length}</span>
              <div><label>Rows<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><span>Page {page} of {pageCount}</span><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)}>Next</button></div>
            </footer>}
          </>
        )}
      </section>
      <p className="rpt-footnote"><CalendarDays size={14} /> Report data is read from the existing campus-scoped reporting API.</p>
    </main>
  )
}

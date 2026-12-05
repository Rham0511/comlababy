import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, CircleAlert, Eye, LoaderCircle, RotateCcw, Search, Wrench } from 'lucide-react'
import './technician-accomplishments.css'

type TechReport = {
  id: number | string
  reportId?: string
  technicianName?: string
  campusId?: string
  reportDate?: string
  reportType?: string
  status?: string
  summary?: string
  equipmentArea?: string
  reportedIssue?: string
  inspectionFindings?: string
  partsMaterialsUsed?: string
  workPerformed?: string
  outcomeVerification?: string
  timeStarted?: string
  timeCompleted?: string
  recommendations?: string
  reviewComments?: string
  maintenancePerformed?: number
  equipmentIssuesCount?: number
  newEquipmentAdded?: number
  equipmentRetired?: number
  inventoryCheckCompleted?: boolean | number
}

type Details = Record<string, string>

const reportFields: [keyof TechReport, string][] = [
  ['equipmentArea', 'Equipment / area'],
  ['reportedIssue', 'Reported issue or assigned task'],
  ['inspectionFindings', 'Inspection findings'],
  ['partsMaterialsUsed', 'Parts or materials used'],
  ['workPerformed', 'Work performed'],
  ['outcomeVerification', 'Outcome and verification'],
]

function parseSummary(summary: string | undefined): Details {
  const keys = [...reportFields.map(([key]) => key), 'timeStarted', 'timeCompleted'] as string[]
  const result: Details = Object.fromEntries(keys.map((key) => [key, '']))
  const labels = new Map<string, string>([
    ...reportFields.map(([key, label]) => [label.toLowerCase(), String(key)] as [string, string]),
    ['started', 'timeStarted'], ['time started', 'timeStarted'],
    ['completed', 'timeCompleted'], ['time completed', 'timeCompleted'],
  ])
  let activeKey = ''
  const loose: string[] = []
  for (const line of String(summary || '').split(/\r\n|\r|\n/)) {
    const inline = line.match(/^\s*([^:]+?)\s*:\s*(.*)$/)
    const heading = line.match(/^\s*([^:]+?)\s*:?\s*$/)
    const key = labels.get((inline?.[1] || heading?.[1] || '').trim().toLowerCase())
    if (key) {
      activeKey = key
      if (inline?.[2]) result[key] += `${result[key] ? '\n' : ''}${inline[2]}`
    } else if (activeKey) result[activeKey] += `${result[activeKey] ? '\n' : ''}${line}`
    else if (line.trim()) loose.push(line)
  }
  if (!result.workPerformed.trim() && loose.length) result.workPerformed = loose.join('\n').trim()
  return result
}

function detailsFor(report: TechReport): Details {
  const parsed = parseSummary(report.summary)
  return Object.fromEntries([...reportFields.map(([key]) => key), 'timeStarted', 'timeCompleted'].map((key) => [
    key,
    String(report[key as keyof TechReport] ?? '').trim() || parsed[key] || '',
  ]))
}

function hasValue(value: unknown) {
  const text = String(value ?? '').trim()
  return Boolean(text) && !['n/a', 'na'].includes(text.toLowerCase())
}

function typeLabel(value: string | undefined) {
  return ({ maintenance: 'Maintenance / repair', weekly: 'Weekly report', incident: 'Incident', audit: 'Audit' }[String(value || '').toLowerCase()] || 'Work report')
}

function formatReportDate(value: string | undefined) {
  if (!value) return 'Date not set'
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTime(value: string) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})(?:\s*([ap]m))?$/i)
  if (!match) return value
  let hour = Number(match[1])
  const suffix = match[3]?.toUpperCase()
  if (suffix) return `${hour}:${match[2]} ${suffix}`
  const ampm = hour >= 12 ? 'PM' : 'AM'
  hour = hour % 12 || 12
  return `${hour}:${match[2]} ${ampm}`
}

async function loadReports() {
  const response = await fetch('/api/equipment-enhancements/reports', {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })
  const payload = await response.json().catch(() => ({})) as { reports?: TechReport[]; message?: string }
  if (!response.ok) throw new Error(payload.message || `Unable to load reports (HTTP ${response.status}).`)
  return Array.isArray(payload.reports) ? payload.reports : []
}

export default function TechnicianAccomplishmentsPage() {
  const [reports, setReports] = useState<TechReport[]>([])
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('reportId') || '')
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try { setReports(await loadReports()) }
    catch (loadError) { setReports([]); setError(loadError instanceof Error ? loadError.message : 'Unable to load reports.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    let active = true
    void loadReports()
      .then((loadedReports) => { if (active) setReports(loadedReports) })
      .catch((loadError: unknown) => {
        if (active) {
          setReports([])
          setError(loadError instanceof Error ? loadError.message : 'Unable to load reports.')
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    const handleWorkspaceRefresh = () => void refresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refresh])

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return reports.filter((report) => {
      const reportStatus = String(report.status || 'draft').toLowerCase()
      const reportType = String(report.reportType || 'weekly').toLowerCase()
      const searchText = `${report.id} ${report.reportId || ''} ${report.technicianName || ''} ${report.campusId || ''} ${report.summary || ''} ${reportType}`.toLowerCase()
      return (status === 'all' || reportStatus === status) && (type === 'all' || reportType === type) && (!term || searchText.includes(term))
    })
  }, [reports, query, status, type])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function updateSearch(value: string) { setQuery(value); setPage(1) }
  function updateStatus(value: string) { setStatus(value); setPage(1) }
  function updateType(value: string) { setType(value); setPage(1) }

  useEffect(() => {
    const linkedReportId = new URLSearchParams(window.location.search).get('reportId')
    if (!linkedReportId || !reports.length) return
    const linked = reports.find((report) => String(report.id) === linkedReportId || String(report.reportId) === linkedReportId)
    if (!linked) return
    const timer = window.setTimeout(() => {
      const element = document.getElementById(`tech-report-${CSS.escape(String(linked.id))}`)
      const details = element?.querySelector('details')
      if (details instanceof HTMLDetailsElement) details.open = true
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 60)
    const url = new URL(window.location.href)
    url.searchParams.delete('reportId')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    return () => window.clearTimeout(timer)
  }, [reports])

  return (
    <main className="technician-accomplishments-feature">
      <header className="tac-hero">
        <div><span className="tac-eyebrow">Read-only workspace</span><h1>Technician Accomplishments</h1><p>Review and verify completed tasks submitted by technicians at your campus.</p></div>
        <span className="tac-hero-icon"><Eye size={21} /></span>
      </header>

      <section className="tac-panel" aria-label="Technician accomplishment reports">
        <div className="tac-toolbar">
          <div className="tac-title"><div><h2>Submitted reports</h2><p>{loading ? 'Loading reports…' : `${filtered.length} report${filtered.length === 1 ? '' : 's'} available to view`}</p></div></div>
          <div className="tac-filters">
            <label className="tac-search"><Search size={16} /><input type="search" value={query} onChange={(event) => updateSearch(event.target.value)} placeholder="Search technician or work" aria-label="Search technician or work" /></label>
            <label>Report type<select value={type} onChange={(event) => updateType(event.target.value)}><option value="all">All report types</option><option value="maintenance">Maintenance / repair</option><option value="weekly">Weekly report</option><option value="incident">Incident</option><option value="audit">Audit</option></select></label>
            <label>Status<select value={status} onChange={(event) => updateStatus(event.target.value)}><option value="all">All statuses</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="reviewed">Reviewed</option><option value="draft">Draft</option></select></label>
            <button type="button" className="tac-refresh" onClick={() => void refresh()} disabled={loading} aria-label="Refresh reports" title="Refresh reports"><RotateCcw className={loading ? 'tac-spin' : ''} size={17} /></button>
          </div>
        </div>

        {error && <div className="tac-alert" role="alert"><CircleAlert size={18} />{error}</div>}
        <div className="tac-reports">
          {loading && <div className="tac-empty"><LoaderCircle className="tac-spin" size={18} />Loading reports…</div>}
          {!loading && !error && !pageRows.length && <div className="tac-empty">{reports.length ? 'No reports match these filters.' : 'No technician accomplishments have been submitted yet.'}</div>}
          {!loading && pageRows.map((report) => {
            const details = detailsFor(report)
            const equipment = details.equipmentArea
            const issue = details.reportedIssue
            const summary = String(report.summary || 'No work summary provided.').replace(/\s+/g, ' ').trim()
            const preview = hasValue(equipment) || hasValue(issue) ? [equipment, issue].filter(hasValue).join(' · ') : summary
            const statusClass = ['approved', 'reviewed'].includes(String(report.status || '').toLowerCase()) ? 'is-positive' : ''
            const hasMetricDetails = String(report.reportType || '').toLowerCase() !== 'maintenance'
            const visibleDetails = reportFields.filter(([key]) => hasValue(details[String(key)]))
            const times = [['timeStarted', 'Started'], ['timeCompleted', 'Completed']].filter(([key]) => hasValue(details[key]))
            return (
              <article className="tac-report" key={report.id} id={`tech-report-${String(report.id)}`}>
                <div className="tac-report-top">
                  <div className="tac-person"><strong>{report.technicianName || 'Technician'}</strong><span>{report.campusId || 'Campus not set'} · {formatReportDate(report.reportDate)}</span></div>
                  <p className="tac-preview" title={preview}>{preview.length > 150 ? `${preview.slice(0, 147)}…` : preview || 'Work details available'}</p>
                  <div className="tac-badges"><span>{typeLabel(report.reportType)}</span><span className={statusClass}>{report.status || 'draft'}</span></div>
                </div>
                <details className="tac-details">
                  <summary><ChevronDown size={16} /> View accomplishment</summary>
                  <div className="tac-detail-body">
                    <p className="tac-report-id">Report: <strong>{report.reportId || 'Not assigned'}</strong></p>
                    {visibleDetails.length ? <div className="tac-detail-grid">{visibleDetails.map(([key, label]) => <div key={key} className={key === 'workPerformed' || key === 'outcomeVerification' ? 'tac-detail-wide' : ''}><span>{label}</span><p>{details[String(key)]}</p></div>)}</div> : <p className="tac-empty tac-no-details">No work details provided.</p>}
                    {times.length > 0 && <div className="tac-time-row">{times.map(([key, label]) => <span key={key}><strong>{label}:</strong> {formatTime(details[key])}</span>)}</div>}
                    {hasMetricDetails && <div className="tac-metrics"><span><Wrench size={14} /> Maintenance: <strong>{Number(report.maintenancePerformed || 0)}</strong></span><span>Issues handled: <strong>{Number(report.equipmentIssuesCount || 0)}</strong></span><span>Equipment added: <strong>{Number(report.newEquipmentAdded || 0)}</strong></span><span>Equipment retired: <strong>{Number(report.equipmentRetired || 0)}</strong></span><span>Inventory: <strong>{report.inventoryCheckCompleted ? 'Complete' : 'Not completed'}</strong></span></div>}
                    {hasValue(report.recommendations) && <div className="tac-note"><span>Technician recommendations</span><p>{report.recommendations}</p></div>}
                    {hasValue(report.reviewComments) && <div className="tac-note"><span>Administrator notes</span><p>{report.reviewComments}</p></div>}
                  </div>
                </details>
              </article>
            )
          })}
        </div>

        {filtered.length > 0 && <footer className="tac-pagination">
          <span>Showing {Math.min((currentPage - 1) * pageSize + 1, filtered.length)}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}</span>
          <div><label>Show<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label><button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage <= 1}>Previous</button><span>Page {currentPage} of {pageCount}</span><button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage >= pageCount}>Next</button></div>
        </footer>}
      </section>
    </main>
  )
}

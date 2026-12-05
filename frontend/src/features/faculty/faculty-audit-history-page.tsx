import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock3, FileClock, Search, X } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyMetric, FacultyStatus } from './faculty-ui'
import { facultyText, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type HistoryType = 'borrow' | 'equipment' | 'assignments' | 'attendance'

type HistoryEntry = Record<string, unknown> & {
  id?: number | string
  recordId?: number | string
  equipmentId?: string | number
  equipmentAssetId?: string
  equipmentName?: string
  equipmentCode?: string
  serialNumber?: string
  actionType?: string
  actionDescription?: string
  performedByName?: string
  borrowerName?: string
  scannerName?: string
  studentName?: string
  subject?: string
  actionTimestamp?: string
  borrowDate?: string
  created_at?: string
  date?: string
  timeIn?: string
  status?: string
  purpose?: string
  remarks?: string
}

const historyOptions: { value: HistoryType; label: string }[] = [
  { value: 'borrow', label: 'Borrow history' },
  { value: 'equipment', label: 'Equipment activity' },
  { value: 'assignments', label: 'Assignment history' },
  { value: 'attendance', label: 'Attendance history' },
]

function initialHistoryType(): HistoryType {
  const requested = new URLSearchParams(window.location.search).get('view')
  if (requested === 'equipment' || requested === 'assignments' || requested === 'attendance') return requested
  return 'borrow'
}

function recordsFrom(value: unknown, key?: string) {
  const source = key && isFacultyRecord(value) ? value[key] : value
  return Array.isArray(source) ? source.filter(isFacultyRecord) as HistoryEntry[] : []
}

function entryDate(entry: HistoryEntry, type: HistoryType) {
  if (type === 'equipment' || type === 'assignments') return entry.actionTimestamp
  if (type === 'attendance') return entry.date || entry.recordedAt
  return entry.created_at || entry.borrowDate
}

function entryName(entry: HistoryEntry, type: HistoryType) {
  if (type === 'attendance') return facultyText(entry.subject, 'Laboratory attendance')
  return facultyText(entry.equipmentName || entry.equipmentCode || entry.equipmentAssetId || entry.equipmentId, 'Activity')
}

function entryActor(entry: HistoryEntry, type: HistoryType) {
  if (type === 'attendance') return facultyText(entry.studentName, 'Student')
  if (type === 'borrow') return facultyText(entry.borrowerName, 'Faculty member')
  return facultyText(entry.performedByName || entry.scannerName, 'System')
}

function entryStatus(entry: HistoryEntry, type: HistoryType) {
  if (type === 'equipment' || type === 'assignments') return facultyText(entry.actionType, 'Activity').replaceAll('_', ' ')
  return facultyText(entry.status, 'Recorded')
}

function formatHistoryDate(value: unknown) {
  const date = new Date(String(value || ''))
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export default function FacultyAuditHistoryPage() {
  const [historyType, setHistoryType] = useState<HistoryType>(initialHistoryType)
  const [borrowRecords, setBorrowRecords] = useState<HistoryEntry[]>([])
  const [equipmentEvents, setEquipmentEvents] = useState<HistoryEntry[]>([])
  const [assignmentEvents, setAssignmentEvents] = useState<HistoryEntry[]>([])
  const [attendanceEvents, setAttendanceEvents] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [selectedEntry, setSelectedEntry] = useState<HistoryEntry | null>(null)
  const [scheduleId] = useState(() => new URLSearchParams(window.location.search).get('scheduleId') || '')
  const pageSize = 7

  useEffect(() => {
    let active = true
    const attendanceUrl = scheduleId
      ? `/api/faculty/attendance-history?scheduleId=${encodeURIComponent(scheduleId)}`
      : '/api/faculty/attendance-history'
    void Promise.allSettled([
      requestFacultyJson<unknown>('/api/borrow-records'),
      requestFacultyJson<unknown>('/api/equipment-scan-history'),
      requestFacultyJson<unknown>('/api/faculty/assignment-history'),
      requestFacultyJson<unknown>(attendanceUrl),
    ]).then(([borrowResult, equipmentResult, assignmentResult, attendanceResult]) => {
      if (!active) return
      const failures: string[] = []
      if (borrowResult.status === 'fulfilled') setBorrowRecords(recordsFrom(borrowResult.value).filter((entry) => entry.isMyRequest))
      else failures.push(getFacultyErrorMessage(borrowResult.reason))
      if (equipmentResult.status === 'fulfilled') setEquipmentEvents(recordsFrom(equipmentResult.value, 'data'))
      else failures.push(getFacultyErrorMessage(equipmentResult.reason))
      if (assignmentResult.status === 'fulfilled') setAssignmentEvents(recordsFrom(assignmentResult.value, 'history'))
      else failures.push(getFacultyErrorMessage(assignmentResult.reason))
      if (attendanceResult.status === 'fulfilled') setAttendanceEvents(recordsFrom(attendanceResult.value, 'attendance'))
      else failures.push(getFacultyErrorMessage(attendanceResult.reason))
      setError(failures.join(' '))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshVersion, scheduleId])

  useEffect(() => {
    const handleRefresh = () => {
      setLoading(true)
      setError('')
      setRefreshVersion((version) => version + 1)
    }
    window.addEventListener('comlab:faculty-refresh', handleRefresh)
    return () => window.removeEventListener('comlab:faculty-refresh', handleRefresh)
  }, [])

  const sourceEntries: HistoryEntry[] = historyType === 'borrow'
    ? borrowRecords
    : historyType === 'equipment'
      ? equipmentEvents
      : historyType === 'assignments'
        ? assignmentEvents
        : attendanceEvents
  const filteredEntries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return sourceEntries.filter((entry) => {
      const date = new Date(String(entryDate(entry, historyType) || ''))
      if (dateFrom && !Number.isNaN(date.getTime()) && date < new Date(`${dateFrom}T00:00:00`)) return false
      if (dateTo && !Number.isNaN(date.getTime()) && date > new Date(`${dateTo}T23:59:59`)) return false
      if (status !== 'all' && entryStatus(entry, historyType).toLowerCase() !== status) return false
      return !term || [
        entryName(entry, historyType), entryActor(entry, historyType), entry.serialNumber,
        entry.actionDescription, entry.purpose, entry.remarks, entryStatus(entry, historyType),
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    }).sort((left, right) => new Date(String(entryDate(right, historyType) || 0)).getTime()
      - new Date(String(entryDate(left, historyType) || 0)).getTime())
  }, [dateFrom, dateTo, historyType, search, sourceEntries, status])
  const pageCount = Math.max(1, Math.ceil(filteredEntries.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageEntries = filteredEntries.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const latest = [...sourceEntries].sort((left, right) => new Date(String(entryDate(right, historyType) || 0)).getTime()
    - new Date(String(entryDate(left, historyType) || 0)).getTime())[0]
  const statusOptions = [...new Set(sourceEntries.map((entry) => entryStatus(entry, historyType).toLowerCase()).filter(Boolean))]

  function changeHistoryType(value: HistoryType) {
    setHistoryType(value)
    setPage(1)
    const url = new URL(window.location.href)
    if (value === 'borrow') url.searchParams.delete('view')
    else url.searchParams.set('view', value)
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  return (
    <main className="faculty-feature faculty-history-page">
      {error && <FacultyAlert>{error}</FacultyAlert>}
      <FacultyCard
        title="Activity log"
        bodyClassName="faculty-card-body faculty-history-card-body"
      >
        <div className="faculty-filter-row faculty-history-filters">
          <div className="faculty-search-wrap"><Search size={15} aria-hidden="true" /><input className="faculty-search-input" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search equipment, person, or action…" aria-label="Search history" /></div>
          <label className="faculty-field"><span>History type</span><select value={historyType} onChange={(event) => changeHistoryType(event.target.value as HistoryType)}>{historyOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>
          <label className="faculty-field"><span>Status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option>{statusOptions.map((item) => <option value={item} key={item}>{item.replace(/\b\w/g, (letter) => letter.toUpperCase())}</option>)}</select></label>
          <label className="faculty-field"><span>From</span><input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setPage(1) }} max={dateTo || undefined} /></label>
          <label className="faculty-field"><span>To</span><input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setPage(1) }} min={dateFrom || undefined} /></label>
        </div>
        <div className="faculty-metric-grid faculty-history-summary">
          <FacultyMetric label="Events in this view" value={loading ? '—' : sourceEntries.length} icon={<FileClock size={16} />} />
          <FacultyMetric label="Latest item" value={loading ? '—' : latest ? entryName(latest, historyType) : '—'} icon={<Clock3 size={16} />} />
          <FacultyMetric label="Latest activity" value={loading ? '—' : latest ? formatHistoryDate(entryDate(latest, historyType)) : '—'} icon={<Clock3 size={16} />} />
        </div>
        {loading && <FacultyLoading label="Loading account history…" />}
        {!loading && pageEntries.length === 0 && <FacultyEmpty>No history entries match these filters.</FacultyEmpty>}
        {!loading && pageEntries.length > 0 && (
          <>
            <div className="faculty-table-wrap">
              <table className="faculty-table faculty-history-table">
                <thead><tr><th>History / item</th><th>User</th><th>Date & time</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {pageEntries.map((entry, index) => (
                    <tr key={String(entry.id || entry.recordId || `${historyType}-${index}`)}>
                      <td><strong>{entryName(entry, historyType)}</strong><small>{facultyText(entry.serialNumber || entry.equipmentId || entry.subject)}</small></td>
                      <td>{entryActor(entry, historyType)}</td>
                      <td>{formatHistoryDate(entryDate(entry, historyType))}</td>
                      <td><FacultyStatus value={entryStatus(entry, historyType)} /></td>
                      <td><button className="faculty-button" type="button" onClick={() => setSelectedEntry(entry)}>Info</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="faculty-pagination">
              <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredEntries.length)} of {filteredEntries.length} entries</span>
              <div className="faculty-inline-actions"><button className="faculty-button" type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1}><ChevronLeft size={14} /> Previous</button><span>Page {currentPage} of {pageCount}</span><button className="faculty-button" type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage >= pageCount}>Next <ChevronRight size={14} /></button></div>
            </footer>
          </>
        )}
      </FacultyCard>

      {selectedEntry && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedEntry(null) }}>
          <section className="faculty-modal faculty-history-modal" role="dialog" aria-modal="true" aria-labelledby="faculty-history-detail-title">
            <header className="faculty-modal-header">
              <div className="faculty-history-modal-heading">
                <span className="admin-section-kicker">{historyOptions.find((option) => option.value === historyType)?.label}</span>
                <h3 id="faculty-history-detail-title">{entryName(selectedEntry, historyType)}</h3>
              </div>
              <button className="faculty-button" type="button" aria-label="Close activity details" onClick={() => setSelectedEntry(null)}><X size={15} /></button>
            </header>
            <div className="faculty-modal-body faculty-history-modal-body">
              <dl className="faculty-history-detail-grid">
                <div><dt>Equipment / record</dt><dd>{facultyText(selectedEntry.equipmentCode || selectedEntry.equipmentId || selectedEntry.recordId, '—')}</dd></div>
                <div><dt>Person</dt><dd>{entryActor(selectedEntry, historyType)}</dd></div>
                <div><dt>Date &amp; time</dt><dd>{formatHistoryDate(entryDate(selectedEntry, historyType))}</dd></div>
                {selectedEntry.timeIn && <div><dt>Time in</dt><dd>{facultyText(selectedEntry.timeIn)}</dd></div>}
                {facultyText(selectedEntry.laboratoryRoom) && <div><dt>Laboratory</dt><dd>{facultyText(selectedEntry.laboratoryRoom)}</dd></div>}
                <div><dt>Status / action</dt><dd><FacultyStatus value={entryStatus(selectedEntry, historyType)} /></dd></div>
              </dl>
              {(selectedEntry.actionDescription || selectedEntry.purpose || selectedEntry.remarks) && (
                <div className="faculty-history-context">
                  {selectedEntry.actionDescription && <section><h4>Details</h4><p>{facultyText(selectedEntry.actionDescription)}</p></section>}
                  {selectedEntry.purpose && <section><h4>Purpose</h4><p>{facultyText(selectedEntry.purpose)}</p></section>}
                  {selectedEntry.remarks && <section><h4>Notes</h4><p>{facultyText(selectedEntry.remarks)}</p></section>}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

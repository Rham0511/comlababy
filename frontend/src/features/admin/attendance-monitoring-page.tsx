import { useEffect, useState } from 'react'
import { CalendarDays, Check, Clock3, Download, Eye, RefreshCw, Search, Users, X } from 'lucide-react'

type AttendanceSession = {
  id: string | number
  subject: string
  instructor: string
  time: string
  laboratoryRoom: string
  campus: string
  createdAt: string
  totalStudents: number
  present: number
  absent: number
  late: number
  status: string
}

type AttendanceRow = {
  studentId: string
  fullName: string
  status: string
  timeIn: string
  pcStationSetId: string
  remarks: string
}

type AttendanceDetails = {
  schedule: AttendanceSession
  summary: {
    total: number
    present: number
    absent: number
    late: number
    attendancePercentage: number
  }
  rows: AttendanceRow[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readText(value: unknown, fallback = '') {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

function readCount(value: unknown) {
  const count = Number(value)
  if (!Number.isFinite(count) || count < 0) throw new Error('The server returned an invalid attendance count.')
  return count
}

async function requestJson(url: string) {
  const response = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  const contentType = response.headers.get('content-type') || ''
  const payload: unknown = contentType.includes('application/json')
    ? await response.json()
    : null
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Attendance request failed (HTTP ${response.status}).`
    throw new Error(message)
  }
  return payload
}

function parseSession(value: unknown): AttendanceSession {
  if (!isRecord(value) || (typeof value.id !== 'string' && typeof value.id !== 'number')) {
    throw new Error('The server returned an invalid attendance session.')
  }
  return {
    id: value.id,
    subject: readText(value.subject, '—'),
    instructor: readText(value.instructor, '—'),
    time: readText(value.time, '—'),
    laboratoryRoom: readText(value.laboratoryRoom, '—'),
    campus: readText(value.campus, '—'),
    createdAt: readText(value.createdAt),
    totalStudents: readCount(value.totalStudents),
    present: readCount(value.present),
    absent: readCount(value.absent),
    late: readCount(value.late),
    status: readText(value.status, 'Unknown'),
  }
}

function parseDetails(value: unknown): AttendanceDetails {
  if (!isRecord(value) || !isRecord(value.schedule) || !isRecord(value.summary) || !Array.isArray(value.rows)) {
    throw new Error('The server returned invalid attendance details.')
  }
  const summary = {
    total: readCount(value.summary.total),
    present: readCount(value.summary.present),
    absent: readCount(value.summary.absent),
    late: readCount(value.summary.late),
    attendancePercentage: readCount(value.summary.attendancePercentage),
  }
  const scheduleId = value.schedule.id
  if (typeof scheduleId !== 'string' && typeof scheduleId !== 'number') {
    throw new Error('The server returned an invalid attendance schedule.')
  }
  const schedule = value.schedule
  return {
    schedule: {
      id: scheduleId,
      subject: readText(schedule.subject, '—'),
      instructor: readText(schedule.instructor, '—'),
      time: [schedule.startTime, schedule.endTime].map((part) => readText(part)).filter(Boolean).join(' – '),
      laboratoryRoom: readText(schedule.laboratoryRoom, '—'),
      campus: readText(schedule.campus, '—'),
      createdAt: readText(schedule.createdAt),
      totalStudents: summary.total,
      present: summary.present,
      absent: summary.absent,
      late: summary.late,
      status: 'Completed',
    },
    summary,
    rows: value.rows.map((row) => {
      if (!isRecord(row)) throw new Error('The server returned an invalid attendance record.')
      return {
        studentId: readText(row.studentId, '—'),
        fullName: readText(row.fullName, '—'),
        status: readText(row.status, 'Not Yet Recorded'),
        timeIn: readText(row.timeIn, '—'),
        pcStationSetId: readText(row.pcStationSetId, '—'),
        remarks: readText(row.remarks),
      }
    }),
  }
}

function dateKey(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function statusStyle(status: string) {
  const value = status.toLowerCase()
  if (value === 'present') return 'bg-emerald-100 text-emerald-800'
  if (value === 'late') return 'bg-amber-100 text-amber-800'
  if (value === 'absent') return 'bg-red-100 text-red-800'
  if (value === 'requires review' || value === 'id required') return 'bg-violet-100 text-violet-800'
  return 'bg-slate-100 text-slate-700'
}

function AttendanceMonitoringPage() {
  const [sessions, setSessions] = useState<AttendanceSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [campus, setCampus] = useState('')
  const [laboratory, setLaboratory] = useState('')
  const [date, setDate] = useState('')
  const [selectedId, setSelectedId] = useState<string | number | null>(null)
  const [details, setDetails] = useState<AttendanceDetails | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [detailSearch, setDetailSearch] = useState('')
  const [exporting, setExporting] = useState(false)

  async function loadSessions() {
    setError('')
    setLoading(true)
    try {
      const payload = await requestJson('/api/attendance-sessions')
      if (!Array.isArray(payload)) throw new Error('The server returned invalid attendance sessions.')
      setSessions(payload.map(parseSession))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load attendance sessions.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadSessions()
  }, [])

  useEffect(() => {
    if (selectedId === null) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedId])

  async function openDetails(id: string | number) {
    setSelectedId(id)
    setDetails(null)
    setDetailError('')
    setDetailSearch('')
    setDetailLoading(true)
    try {
      setDetails(parseDetails(await requestJson(`/api/attendance-sessions/${encodeURIComponent(String(id))}`)))
    } catch (reason) {
      setDetailError(reason instanceof Error ? reason.message : 'Unable to load attendance details.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function exportExcel() {
    if (selectedId === null) return
    setDetailError('')
    setExporting(true)
    try {
      const response = await fetch(
        `/api/attendance-sessions/${encodeURIComponent(String(selectedId))}/export?format=excel`,
        { cache: 'no-store', credentials: 'same-origin' },
      )
      if (!response.ok) {
        const message = await response.text()
        throw new Error(message || `Export failed (HTTP ${response.status}).`)
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `attendance-${selectedId}.xlsx`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (reason) {
      setDetailError(reason instanceof Error ? reason.message : 'Unable to export attendance.')
    } finally {
      setExporting(false)
    }
  }

  const filteredSessions = sessions.filter((session) => {
    const query = search.trim().toLocaleLowerCase()
    const searchable = `${session.subject} ${session.laboratoryRoom} ${session.instructor} ${session.time}`.toLocaleLowerCase()
    return (!query || searchable.includes(query))
      && (!campus || session.campus === campus)
      && (!laboratory || session.laboratoryRoom === laboratory)
      && (!date || dateKey(session.createdAt) === date)
  })

  const today = dateKey(new Date().toISOString())
  const todaySessions = sessions.filter((session) => dateKey(session.createdAt) === today)
  const totals = todaySessions.reduce((summary, session) => ({
    sessions: summary.sessions + 1,
    present: summary.present + session.present,
    absent: summary.absent + session.absent,
    late: summary.late + session.late,
  }), { sessions: 0, present: 0, absent: 0, late: 0 })

  const campuses = [...new Set(sessions.map((session) => session.campus).filter((value) => value && value !== '—'))].sort()
  const laboratories = [...new Set(sessions.map((session) => session.laboratoryRoom).filter((value) => value && value !== '—'))].sort()
  const filteredRows = details?.rows.filter((row) =>
    `${row.studentId} ${row.fullName} ${row.status}`.toLocaleLowerCase().includes(detailSearch.trim().toLocaleLowerCase()),
  ) || []

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 text-xs font-bold uppercase tracking-[.15em] text-emerald-700">Attendance</p>
          <h2 className="m-0 mt-1 text-2xl font-bold text-slate-900">Attendance sessions</h2>
          <p className="mb-0 mt-1 text-sm text-slate-500">Review class attendance by campus, laboratory, and date.</p>
        </div>
        <button
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          disabled={loading}
          onClick={() => void loadSessions()}
          type="button"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </header>

      {error && <p className="m-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}

      <section aria-label="Today's attendance summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Sessions today', value: totals.sessions, icon: CalendarDays },
          { label: 'Present today', value: totals.present, icon: Check },
          { label: 'Absent today', value: totals.absent, icon: Users },
          { label: 'Late today', value: totals.late, icon: Clock3 },
        ].map(({ label, value, icon: Icon }) => (
          <article className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" key={label}>
            <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon aria-hidden="true" className="size-5" /></span>
            <div><p className="m-0 text-sm text-slate-500">{label}</p><p className="m-0 mt-1 text-2xl font-bold text-slate-900">{value}</p></div>
          </article>
        ))}
      </section>

      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-[minmax(14rem,1fr)_repeat(3,minmax(10rem,.65fr))]">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-slate-500">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">Search attendance sessions</span>
          <input className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none" onChange={(event) => setSearch(event.target.value)} placeholder="Search subject or instructor" value={search} />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Campus
          <select className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" onChange={(event) => setCampus(event.target.value)} value={campus}>
            <option value="">All campuses</option>{campuses.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Laboratory
          <select className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" onChange={(event) => setLaboratory(event.target.value)} value={laboratory}>
            <option value="">All laboratories</option>{laboratories.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          Date
          <input className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" onChange={(event) => setDate(event.target.value)} type="date" value={date} />
        </label>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h3 className="m-0 text-base font-bold text-slate-900">Completed attendance sessions</h3>
          <p className="m-0 text-sm text-slate-500" aria-live="polite">{filteredSessions.length} session{filteredSessions.length === 1 ? '' : 's'}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>{['Subject', 'Laboratory', 'Instructor', 'Date', 'Attendance', 'Status', ''].map((label) => <th className="px-4 py-3 font-semibold" key={label || 'action'}>{label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td className="px-4 py-10 text-center text-slate-500" colSpan={7}>Loading attendance sessions…</td></tr>
              ) : filteredSessions.length === 0 ? (
                <tr><td className="px-4 py-10 text-center text-slate-500" colSpan={7}>No attendance sessions match your filters.</td></tr>
              ) : filteredSessions.map((session) => (
                <tr className="hover:bg-slate-50/80" key={session.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{session.subject}</td>
                  <td className="px-4 py-3 text-slate-600">{session.laboratoryRoom}<span className="block text-xs text-slate-400">{session.campus}</span></td>
                  <td className="px-4 py-3 text-slate-600">{session.instructor}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(session.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-slate-800">{session.present + session.absent + session.late} students</span>
                    <span className="mt-1 flex gap-2 text-xs"><span className="text-emerald-700">P: {session.present}</span><span className="text-amber-700">L: {session.late}</span><span className="text-red-700">A: {session.absent}</span></span>
                  </td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(session.status)}`}>{session.status}</span></td>
                  <td className="px-4 py-3">
                    <button className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50" onClick={() => void openDetails(session.id)} type="button">
                      <Eye aria-hidden="true" className="size-3.5" /> View attendance
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selectedId !== null && (
        <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null) }}>
          <section aria-labelledby="attendanceDetailsTitle" aria-modal="true" className="my-auto grid max-h-[90vh] w-full max-w-5xl grid-rows-[auto_1fr] overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog">
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
              <div>
                <p className="m-0 text-xs font-bold uppercase tracking-wide text-emerald-700">Attendance details</p>
                <h2 className="m-0 mt-1 text-xl font-bold text-slate-900" id="attendanceDetailsTitle">{details?.schedule.subject || 'Loading session…'}</h2>
                {details && <p className="mb-0 mt-1 text-sm text-slate-500">{[details.schedule.instructor, details.schedule.laboratoryRoom, details.schedule.campus].filter(Boolean).join(' · ')}</p>}
              </div>
              <button aria-label="Close attendance details" className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={() => setSelectedId(null)} type="button"><X aria-hidden="true" className="size-5" /></button>
            </header>
            <div className="overflow-y-auto p-5">
              {detailError && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{detailError}</p>}
              {detailLoading ? <p className="py-12 text-center text-sm text-slate-500" role="status">Loading attendance details…</p> : details && (
                <div className="grid gap-4">
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      ['Students', details.summary.total],
                      ['Present', details.summary.present],
                      ['Late', details.summary.late],
                      ['Absent', details.summary.absent],
                    ].map(([label, value]) => <div className="rounded-xl border border-slate-200 bg-slate-50 p-3" key={label}><p className="m-0 text-xs font-semibold text-slate-500">{label}</p><p className="m-0 mt-1 text-xl font-bold text-slate-900">{value}</p></div>)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex min-h-10 min-w-56 flex-1 items-center gap-2 rounded-lg border border-slate-300 px-3 text-slate-500">
                      <Search aria-hidden="true" className="size-4 shrink-0" /><span className="sr-only">Search students</span>
                      <input className="min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none" onChange={(event) => setDetailSearch(event.target.value)} placeholder="Search student ID or name" value={detailSearch} />
                    </label>
                    <button className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-emerald-200 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-60" disabled={exporting || details.rows.length === 0} onClick={() => void exportExcel()} type="button">
                      <Download aria-hidden="true" className="size-4" /> {exporting ? 'Exporting…' : 'Export Excel'}
                    </button>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[650px] border-collapse text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{['Student ID', 'Full name', 'Status', 'Time in', 'PC set'].map((label) => <th className="px-4 py-3 font-semibold" key={label}>{label}</th>)}</tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.length ? filteredRows.map((row, index) => (
                          <tr key={`${row.studentId}-${row.fullName}-${index}`}>
                            <td className="px-4 py-3 text-slate-500">{row.studentId}</td>
                            <td className="px-4 py-3 font-medium text-slate-900">{row.fullName}</td>
                            <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(row.status)}`}>{row.status}</span></td>
                            <td className="px-4 py-3 text-slate-600">{row.timeIn}</td>
                            <td className="px-4 py-3 text-slate-600">{row.pcStationSetId}</td>
                          </tr>
                        )) : <tr><td className="px-4 py-10 text-center text-slate-500" colSpan={5}>No students match your search.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default AttendanceMonitoringPage

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, ClipboardList, HandHelping, Monitor } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyMetric, FacultyStatus } from './faculty-ui'
import { facultyText, formatFacultyDate, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type FacultySchedule = Record<string, unknown> & {
  id?: string | number
  subject?: string
  dayOfWeek?: string
  startTime?: string
  endTime?: string
  laboratoryRoom?: string
  section?: string
  yearLevel?: string
  isOwnSchedule?: boolean
}

type FacultyAssignment = Record<string, unknown> & {
  id?: string | number
  equipmentId?: string
  name?: string
  laboratoryRoom?: string
  location?: string
  assignedAt?: string
}

type FacultyBorrowRecord = Record<string, unknown> & {
  id?: string | number
  equipmentId?: string
  equipmentName?: string
  status?: string
  borrowDate?: string
  created_at?: string
  createdAt?: string
  isMyRequest?: boolean
}

const scheduleDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function toRecords<T extends Record<string, unknown>>(value: unknown): T[] {
  return Array.isArray(value) ? value.filter(isFacultyRecord) as T[] : []
}

function displayTime(value: unknown) {
  const raw = facultyText(value)
  if (!raw) return ''
  const [hours, minutes] = raw.split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return raw
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function scheduleTimeValue(value: unknown) {
  const match = facultyText(value).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i)
  if (!match) return Number.MAX_SAFE_INTEGER
  let hours = Number(match[1])
  const minutes = Number(match[2])
  if (minutes > 59) return Number.MAX_SAFE_INTEGER
  const meridiem = match[3]?.toUpperCase()
  if (meridiem) {
    if (hours < 1 || hours > 12) return Number.MAX_SAFE_INTEGER
    hours = (hours % 12) + (meridiem === 'PM' ? 12 : 0)
  }
  if (hours > 23) return Number.MAX_SAFE_INTEGER
  return hours * 60 + minutes
}

export default function FacultyDashboardPage() {
  const [schedules, setSchedules] = useState<FacultySchedule[]>([])
  const [assignments, setAssignments] = useState<FacultyAssignment[]>([])
  const [borrowRecords, setBorrowRecords] = useState<FacultyBorrowRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      requestFacultyJson<unknown>('/api/laboratory-schedules'),
      requestFacultyJson<unknown>('/api/faculty/assigned-equipment'),
      requestFacultyJson<unknown>('/api/borrow-records'),
    ]).then(([scheduleResult, assignmentResult, borrowResult]) => {
      if (!active) return
      const failures: string[] = []
      if (scheduleResult.status === 'fulfilled') {
        setSchedules(toRecords<FacultySchedule>(scheduleResult.value))
      } else {
        failures.push(getFacultyErrorMessage(scheduleResult.reason))
      }
      if (assignmentResult.status === 'fulfilled') {
        const payload = assignmentResult.value
        setAssignments(isFacultyRecord(payload) ? toRecords<FacultyAssignment>(payload.assignments) : [])
      } else {
        failures.push(getFacultyErrorMessage(assignmentResult.reason))
      }
      if (borrowResult.status === 'fulfilled') {
        setBorrowRecords(toRecords<FacultyBorrowRecord>(borrowResult.value))
      } else {
        failures.push(getFacultyErrorMessage(borrowResult.reason))
      }
      setError(failures.join(' '))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [refreshVersion])

  useEffect(() => {
    const handleRefresh = () => {
      setLoading(true)
      setError('')
      setRefreshVersion((version) => version + 1)
    }
    window.addEventListener('comlab:faculty-refresh', handleRefresh)
    return () => window.removeEventListener('comlab:faculty-refresh', handleRefresh)
  }, [])

  const myRequests = useMemo(() => borrowRecords
    .filter((record) => record.isMyRequest)
    .sort((left, right) => new Date(String(right.created_at || right.createdAt || right.borrowDate || 0)).getTime()
      - new Date(String(left.created_at || left.createdAt || left.borrowDate || 0)).getTime()), [borrowRecords])
  const activeBorrowCount = myRequests.filter((record) => ['borrowed', 'in use'].includes(facultyText(record.status).toLowerCase())).length
  const mySchedules = schedules
    .filter((schedule) => schedule.isOwnSchedule)
    .sort((left, right) => {
      const leftDay = scheduleDays.findIndex((day) => day.toLowerCase() === facultyText(left.dayOfWeek).toLowerCase())
      const rightDay = scheduleDays.findIndex((day) => day.toLowerCase() === facultyText(right.dayOfWeek).toLowerCase())
      const dayDifference = (leftDay < 0 ? scheduleDays.length : leftDay)
        - (rightDay < 0 ? scheduleDays.length : rightDay)
      return dayDifference || scheduleTimeValue(left.startTime) - scheduleTimeValue(right.startTime)
    })
    .slice(0, 4)

  return (
    <main className="faculty-feature">
      {error && <FacultyAlert>{error}</FacultyAlert>}
      <div className="faculty-metric-grid faculty-dashboard-metrics">
        <a aria-label="View my borrow requests" className="faculty-dashboard-metric-link" href="/faculty-my-requests">
          <FacultyMetric label="Active borrowings" value={loading ? '—' : activeBorrowCount} icon={<HandHelping size={17} />} />
        </a>
        <a aria-label="View my assigned equipment" className="faculty-dashboard-metric-link" href="/faculty-mir-items">
          <FacultyMetric label="My MR items" value={loading ? '—' : assignments.length} icon={<Monitor size={17} />} />
        </a>
        <a aria-label="View my requests" className="faculty-dashboard-metric-link" href="/faculty-my-requests">
          <FacultyMetric label="My requests" value={loading ? '—' : myRequests.length} icon={<ClipboardList size={17} />} />
        </a>
      </div>

      <div className="faculty-two-column faculty-dashboard-columns">
        <FacultyCard
          title="Recent requests"
          description="Track the latest equipment requests you submitted."
          actions={<a className="faculty-button" href="/faculty-my-requests">View all <ArrowRight size={14} /></a>}
        >
          {loading && <FacultyLoading label="Loading your requests…" />}
          {!loading && myRequests.length === 0 && <FacultyEmpty>No equipment requests yet. You can start one from Borrow Equipment.</FacultyEmpty>}
          {!loading && myRequests.length > 0 && (
            <div className="faculty-table-wrap">
              <table className="faculty-table">
                <thead><tr><th>Equipment</th><th>Status</th><th>Requested</th></tr></thead>
                <tbody>
                  {myRequests.slice(0, 5).map((record) => (
                    <tr key={String(record.id)}>
                      <td><strong>{facultyText(record.equipmentName, 'Equipment')}</strong><small>{facultyText(record.equipmentId)}</small></td>
                      <td><FacultyStatus value={record.status} /></td>
                      <td>{formatFacultyDate(record.created_at || record.createdAt || record.borrowDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </FacultyCard>

        <FacultyCard
          title="Equipment assigned to you"
          description="Review the items currently under your accountability."
          actions={<div className="faculty-inline-actions"><a className="faculty-button" href="/faculty-mir-items">View all MR items <ArrowRight size={14} /></a><a className="faculty-button" href="/faculty-audit-history?view=assignments">Assignment history</a></div>}
        >
          {loading && <FacultyLoading label="Loading assigned equipment…" />}
          {!loading && assignments.length === 0 && <FacultyEmpty>No equipment is currently assigned to your account.</FacultyEmpty>}
          {!loading && assignments.length > 0 && (
            <div className="faculty-table-wrap">
              <table className="faculty-table">
                <thead><tr><th>Equipment</th><th>Location</th><th>Assigned</th></tr></thead>
                <tbody>
                  {assignments.slice(0, 6).map((item) => (
                    <tr key={String(item.assignmentId || item.id || item.equipmentId)}>
                      <td><strong>{facultyText(item.name, 'Equipment')}</strong><small>{facultyText(item.equipmentId)}</small></td>
                      <td>{facultyText(item.laboratoryRoom || item.location, 'Location not listed')}</td>
                      <td>{formatFacultyDate(item.assignedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </FacultyCard>
      </div>

      <FacultyCard
        title="My laboratory schedule"
        description="A quick look at classes assigned to you."
        actions={<a className="faculty-button" href="/faculty-laboratory-schedules">View schedule <ArrowRight size={14} /></a>}
      >
        {loading && <FacultyLoading label="Loading your schedule…" />}
        {!loading && mySchedules.length === 0 && <FacultyEmpty>No assigned classes are available right now.</FacultyEmpty>}
        {!loading && mySchedules.length > 0 && (
          <div className="faculty-list faculty-dashboard-schedule-list">
            {mySchedules.map((schedule) => (
              <a
                className="faculty-list-row faculty-schedule-preview"
                href={`/faculty-laboratory-schedules${schedule.id === undefined ? '' : `?scheduleId=${encodeURIComponent(String(schedule.id))}`}`}
                aria-label={`View details for ${facultyText(schedule.subject, 'Laboratory class')}`}
                key={String(schedule.id)}
              >
                <span className="faculty-icon-box"><CalendarDays size={16} /></span>
                <div className="faculty-list-row-main">
                  <strong>{facultyText(schedule.subject, 'Laboratory class')}</strong>
                  <span>{[facultyText(schedule.yearLevel), facultyText(schedule.section)].filter(Boolean).join(' · ') || 'Section not specified'} · {facultyText(schedule.laboratoryRoom, 'Laboratory not listed')}</span>
                  <span>{facultyText(schedule.dayOfWeek)} · {displayTime(schedule.startTime)}–{displayTime(schedule.endTime)}</span>
                </div>
                <span className="faculty-schedule-preview-end">
                  <FacultyStatus value={schedule.status || 'Confirmed'} />
                  <ArrowRight size={15} aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        )}
      </FacultyCard>
    </main>
  )
}

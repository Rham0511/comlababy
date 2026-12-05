import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowRight, Clock3, Monitor, Package, Wrench } from 'lucide-react'
import {
  requestStudentJson,
  studentErrorMessage,
  studentField,
  studentFormatDate,
  studentRecords,
  studentText,
  type StudentRecord,
} from './student-api'
import { StudentEmpty, StudentLoading, StudentMetric, StudentNotice, StudentPanel, StudentPageHeading, StudentStatus } from './student-ui'

type DashboardData = {
  assignment: StudentRecord | null
  usage: StudentRecord[]
  sessions: StudentRecord[]
  borrows: StudentRecord[]
  reports: StudentRecord[]
}

function getDuration(record: StudentRecord) {
  const raw = Number(studentField(record, 'durationMinutes', 'duration'))
  if (!Number.isFinite(raw) || raw < 0) return '—'
  const minutes = Math.round(raw)
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours ? `${hours}h ${remainder}m` : `${remainder}m`
}

function isActiveReport(record: StudentRecord) {
  return !['resolved', 'cancelled', 'rejected', 'closed'].includes(
    studentText(record.status).toLocaleLowerCase(),
  )
}

export default function StudentDashboardPage({ userId }: { userId: string }) {
  const [data, setData] = useState<DashboardData>({
    assignment: null,
    usage: [],
    sessions: [],
    borrows: [],
    reports: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [asOf] = useState(() => Date.now())

  const loadDashboard = useCallback(async () => {
    const results = await Promise.allSettled([
      requestStudentJson<StudentRecord>(`/api/equipment/current-assignment/${encodeURIComponent(userId)}`),
      requestStudentJson<unknown>(`/api/equipment/usage-history/${encodeURIComponent(userId)}`),
      requestStudentJson<unknown>('/api/pc-stations/my-sessions'),
      requestStudentJson<unknown>('/api/borrow-records'),
      requestStudentJson<unknown>('/api/maintenance?mine=true'),
    ])
    const next: DashboardData = {
      assignment: results[0].status === 'fulfilled' && results[0].value.hasAssignment === true
        ? (results[0].value.assignment as StudentRecord | null)
        : null,
      usage: results[1].status === 'fulfilled' ? studentRecords(results[1].value, ['usageHistory', 'records', 'data']) : [],
      sessions: results[2].status === 'fulfilled' ? studentRecords(results[2].value, ['sessions', 'data']) : [],
      borrows: results[3].status === 'fulfilled' ? studentRecords(results[3].value) : [],
      reports: results[4].status === 'fulfilled' ? studentRecords(results[4].value) : [],
    }
    const failures = results
      .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      .map((result) => studentErrorMessage(result.reason))
    setData(next)
    if (failures.length) setError(`Some dashboard data could not be loaded: ${failures.join(' ')}`)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void loadDashboard()
    const refresh = () => {
      setLoading(true)
      setError('')
      void loadDashboard()
    }
    window.addEventListener('comlab:student-refresh', refresh)
    return () => window.removeEventListener('comlab:student-refresh', refresh)
  }, [loadDashboard])

  const sessions30Days = data.usage.filter((record) => {
    const started = new Date(String(studentField(record, 'usageStartTime', 'startedAt', 'createdAt') || '')).getTime()
    return Number.isFinite(started) && started >= asOf - 30 * 24 * 60 * 60 * 1000
  }).length
  const borrowed = data.borrows.filter((record) =>
    ['borrowed', 'overdue'].includes(studentText(studentField(record, 'effectiveStatus', 'status')).toLocaleLowerCase()),
  ).length
  const activeReports = data.reports.filter(isActiveReport).length
  const recentUsage = [...data.usage].sort((a, b) =>
    new Date(String(studentField(b, 'usageStartTime', 'startedAt', 'createdAt') || '')).getTime() -
    new Date(String(studentField(a, 'usageStartTime', 'startedAt', 'createdAt') || '')).getTime(),
  ).slice(0, 6)
  const assignmentName = data.assignment
    ? studentText(studentField(data.assignment, 'pcSetId', 'equipmentName'), 'Assigned')
    : '—'

  return (
    <div className="student-workspace">
      <StudentPageHeading
        eyebrow="Student portal"
        title="Dashboard"
      />
      {error && <StudentNotice tone="warning">{error}</StudentNotice>}
      <div className="student-metric-grid">
        <StudentMetric
          detail={data.assignment ? studentText(studentField(data.assignment, 'laboratoryRoom', 'location'), 'Current assignment') : 'No active assignment'}
          href="/my-pc-station"
          icon={<Monitor size={18} />}
          label="PC Station"
          value={assignmentName}
        />
        <StudentMetric
          detail="Currently checked out"
          href="/student/borrow-equipment#borrow-requests"
          icon={<Package size={18} />}
          label="Borrowed"
          value={loading ? '—' : borrowed}
        />
        <StudentMetric
          detail="Open or being reviewed"
          href="/student-report-equipment#my-reports"
          icon={<Wrench size={18} />}
          label="Reported issues"
          value={loading ? '—' : activeReports}
        />
        <StudentMetric
          detail="PC station sessions"
          href="/student-audit-history"
          icon={<Clock3 size={18} />}
          label="Sessions · 30 days"
          value={loading ? '—' : sessions30Days}
        />
      </div>
      <StudentPanel
        action={<a className="student-text-link" href="/student-audit-history">View all activity <ArrowRight size={15} /></a>}
        description="Your latest PC station usage."
        title="Recent activity"
      >
        {loading ? <StudentLoading label="Loading your activity…" /> : recentUsage.length ? (
          <div className="student-table-wrap">
            <table className="student-table">
              <thead><tr><th>Station</th><th>Activity</th><th>Started</th><th>Ended</th><th>Duration</th></tr></thead>
              <tbody>
                {recentUsage.map((record, index) => {
                  const ended = studentField(record, 'usageEndTime', 'endedAt')
                  const station = studentText(studentField(record, 'setName', 'stationName', 'pcSetId', 'equipmentName'), 'PC station')
                  return (
                    <tr key={String(studentField(record, 'usageLogId', 'id') || `${station}-${index}`)}>
                      <td><strong>{station}</strong></td>
                      <td><StudentStatus value={ended ? 'Completed' : 'Active'} /></td>
                      <td>{studentFormatDate(studentField(record, 'usageStartTime', 'startedAt'), true)}</td>
                      <td>{studentFormatDate(ended, true)}</td>
                      <td>{getDuration(record)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <StudentEmpty
            description="Your PC station sessions will appear here after you scan in."
            title="No recent PC sessions"
          />
        )}
        {data.sessions.length > 0 && (
          <p className="student-inline-note"><Activity size={14} /> {data.sessions.length} active PC station session{data.sessions.length === 1 ? '' : 's'} <a href="/my-pc-station">Manage sessions</a></p>
        )}
      </StudentPanel>
    </div>
  )
}

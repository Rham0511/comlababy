import { useCallback, useEffect, useMemo, useState } from 'react'
import { Clock3, LogOut, Monitor, RefreshCw } from 'lucide-react'
import {
  requestStudentJson,
  studentErrorMessage,
  studentField,
  studentFormatDate,
  studentRecords,
  studentText,
  type StudentRecord,
} from './student-api'
import { StudentEmpty, StudentLoading, StudentNotice, StudentPanel, StudentPageHeading, StudentStatus } from './student-ui'

function getDuration(record: StudentRecord) {
  const raw = Number(studentField(record, 'durationMinutes', 'duration'))
  if (!Number.isFinite(raw) || raw < 0) return '—'
  const minutes = Math.round(raw)
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function getCountdown(expiresAt: unknown, now: number) {
  const timestamp = new Date(String(expiresAt || '')).getTime()
  if (!Number.isFinite(timestamp)) return 'Time unavailable'
  const seconds = Math.max(0, Math.ceil((timestamp - now) / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
}

export default function StudentPCStationPage({ userId }: { userId: string }) {
  const [sessions, setSessions] = useState<StudentRecord[]>([])
  const [history, setHistory] = useState<StudentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [busyStation, setBusyStation] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const loadData = useCallback(async () => {
    const results = await Promise.allSettled([
      requestStudentJson<unknown>('/api/pc-stations/my-sessions'),
      requestStudentJson<unknown>(`/api/equipment/usage-history/${encodeURIComponent(userId)}`),
    ])
    if (results[0].status === 'fulfilled') {
      setSessions(studentRecords(results[0].value, ['sessions', 'data']))
    }
    if (results[1].status === 'fulfilled') {
      setHistory(studentRecords(results[1].value, ['usageHistory', 'records', 'data']))
    }
    const failures = results
      .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      .map((result) => studentErrorMessage(result.reason))
    if (failures.length) setError(failures.join(' '))
    setLoading(false)
  }, [userId])

  useEffect(() => {
    void loadData()
    const refresh = () => {
      setLoading(true)
      setError('')
      setMessage('')
      void loadData()
    }
    window.addEventListener('comlab:student-refresh', refresh)
    window.addEventListener('comlab:student-pc-session-updated', refresh)
    return () => {
      window.removeEventListener('comlab:student-refresh', refresh)
      window.removeEventListener('comlab:student-pc-session-updated', refresh)
    }
  }, [loadData])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const sortedHistory = useMemo(() => [...history].sort((a, b) =>
    new Date(String(studentField(b, 'usageStartTime', 'startedAt', 'createdAt') || '')).getTime() -
    new Date(String(studentField(a, 'usageStartTime', 'startedAt', 'createdAt') || '')).getTime(),
  ), [history])

  async function endSession(session: StudentRecord) {
    const setId = studentText(studentField(session, 'setId', 'pcSetId'))
    if (!setId || !window.confirm(`End your session at ${studentText(studentField(session, 'stationName', 'setName'), setId)}?`)) return
    setBusyStation(setId)
    setError('')
    setMessage('')
    try {
      const result = await requestStudentJson<{ message?: string }>('/api/pc-stations/my-sessions/logout', {
        method: 'POST',
        body: JSON.stringify({ setId }),
      })
      setMessage(result.message || 'PC station session ended.')
      await loadData()
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to end this PC station session.'))
    } finally {
      setBusyStation('')
    }
  }

  return (
    <div className="student-workspace">
      <StudentPageHeading
        action={<button className="student-button is-secondary" disabled={loading} onClick={() => void loadData()} type="button"><RefreshCw size={15} /> Refresh</button>}
        eyebrow="Student workspace"
        title="My PC Station"
      />
      {error && <StudentNotice tone="error">{error}</StudentNotice>}
      {message && <StudentNotice tone="success">{message}</StudentNotice>}
      <StudentPanel
        title="Active sessions"
      >
        {loading ? <StudentLoading label="Loading your PC station sessions…" /> : sessions.length ? (
          <div className="student-session-grid">
            {sessions.map((session) => {
              const setId = studentText(studentField(session, 'setId', 'pcSetId'))
              const name = studentText(studentField(session, 'stationName', 'setName', 'setId'), 'PC station')
              return (
                <article className="student-session-card" key={setId || name}>
                  <div className="student-session-icon"><Monitor size={19} /></div>
                  <div className="student-session-copy">
                    <span className="student-session-overline">PC station</span>
                    <h4>{name}</h4>
                    <p>{studentText(studentField(session, 'location', 'displayLocation'), setId || 'Location not set')}</p>
                    <span>Started {studentFormatDate(studentField(session, 'startedAt'), true)}</span>
                    <span className="student-session-countdown"><Clock3 size={13} /> Session limit: 3 hours · {getCountdown(session.expiresAt, now)} remaining</span>
                  </div>
                  <button
                    className="student-button is-danger"
                    disabled={busyStation === setId}
                    onClick={() => void endSession(session)}
                    type="button"
                  >
                    <LogOut size={15} /> {busyStation === setId ? 'Ending…' : 'End session'}
                  </button>
                </article>
              )
            })}
          </div>
        ) : (
          <StudentEmpty
            description="Scan a PC station QR code to start a session. Your active station will appear here."
            title="No active PC station session"
          />
        )}
      </StudentPanel>
      <StudentPanel
        description="Your recent PC station sign-ins and usage durations."
        title="Usage history"
      >
        {loading ? <StudentLoading label="Loading usage history…" /> : sortedHistory.length ? (
          <div className="student-table-wrap">
            <table className="student-table">
              <thead><tr><th>Station</th><th>Started</th><th>Ended</th><th>Duration</th><th>Status</th></tr></thead>
              <tbody>
                {sortedHistory.map((record, index) => {
                  const ended = studentField(record, 'usageEndTime', 'endedAt')
                  const station = studentText(studentField(record, 'setName', 'stationName', 'pcSetId', 'equipmentName'), 'PC station')
                  return (
                    <tr key={String(studentField(record, 'usageLogId', 'id') || `${station}-${index}`)}>
                      <td><strong>{station}</strong><small>{studentText(studentField(record, 'location', 'laboratoryRoom'))}</small></td>
                      <td>{studentFormatDate(studentField(record, 'usageStartTime', 'startedAt'), true)}</td>
                      <td>{studentFormatDate(ended, true)}</td>
                      <td>{getDuration(record)}</td>
                      <td><StudentStatus value={ended ? 'Completed' : 'Active'} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <StudentEmpty description="Completed sessions will be listed here." title="No usage history yet" />
        )}
      </StudentPanel>
    </div>
  )
}

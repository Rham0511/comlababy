import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Search, ShieldCheck } from 'lucide-react'
import {
  requestStudentJson,
  studentErrorMessage,
  studentText,
  type StudentRecord,
} from './student-api'
import { StudentEmpty, StudentLoading, StudentNotice, StudentPanel, StudentPageHeading } from './student-ui'

type ActivityCategory = 'pc-station' | 'all' | 'access' | 'profile' | 'scans' | 'borrow' | 'reports' | 'security'
type StudentActivity = {
  id: string
  action: string
  module: string
  details: string
  timestamp: string
  source: 'audit' | 'pc' | 'scan'
}

const pageSize = 25
const categories: { id: ActivityCategory; label: string; title: string; description: string }[] = [
  { id: 'pc-station', label: 'PC Logs', title: 'PC station logs', description: 'Sign-ins and sign-outs at your PC workstations.' },
  { id: 'all', label: 'All Activity', title: 'All student activity', description: 'Your account activity, item scans, requests, and PC sessions.' },
  { id: 'access', label: 'System Access', title: 'System access', description: 'Sign-ins and sign-outs from your ComLab account.' },
  { id: 'profile', label: 'Profile Updates', title: 'Profile updates', description: 'Changes saved to your student profile.' },
  { id: 'scans', label: 'Item QR Scans', title: 'Item QR scans', description: 'Equipment QR codes scanned by your account.' },
  { id: 'borrow', label: 'Borrowing', title: 'Borrowing activity', description: 'Borrow requests, approvals, returns, and QR handoffs.' },
  { id: 'reports', label: 'Issue Reports', title: 'Issue reports', description: 'Maintenance and equipment issues reported by you.' },
  { id: 'security', label: 'Account Security', title: 'Account security', description: 'Email verification, password resets, and other security events.' },
]

function toActivityRecords(value: unknown): StudentRecord[] {
  if (Array.isArray(value)) return value.filter((item): item is StudentRecord =>
    typeof item === 'object' && item !== null && !Array.isArray(item),
  )
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
  const record = value as StudentRecord
  const data = record.data
  return Array.isArray(data) ? data.filter((item): item is StudentRecord =>
    typeof item === 'object' && item !== null && !Array.isArray(item),
  ) : []
}

function toTimestampKey(value: unknown) {
  const date = new Date(String(value || ''))
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  return year && month && day ? `${year}-${month}-${day}` : ''
}

function getVisibleDetails(entry: StudentActivity) {
  let details = entry.details.trim()
  const action = entry.action.toLocaleLowerCase()
  if (entry.module === 'Authentication' && action === 'login') {
    details = details.match(/^User (.+?) logged in successfully\.?$/i)?.[1] || details
  } else if (entry.module === 'Authentication' && action === 'logout') {
    details = details.match(/^User (.+?) logged out\.?$/i)?.[1] || details
  } else if (action.includes('cancel')) {
    details = details.replace(/^(?:Student|User .+?|Technician) cancel(?:led|ed)\s+/i, '')
  } else if (action.includes('created')) {
    details = details.replace(/^(?:Maintenance request|Issue report) created\s+(?:for\s+)?/i, '')
  }
  return details
}

function shouldShowModule(entry: StudentActivity) {
  const module = entry.module.toLocaleLowerCase()
  const action = entry.action.toLocaleLowerCase()
  if (entry.source === 'pc' || entry.source === 'scan') return false
  if (['authentication', 'pc station', 'equipment'].includes(module)) return false
  if (module === 'maintenance monitoring' && /maintenance|request|report|issue/.test(action)) return false
  if (module === 'borrow management' && /borrow|return/.test(action)) return false
  if (module === 'user management' && /profile|user updated/.test(action)) return false
  return Boolean(entry.module)
}

async function fetchAuditCategory(category: string): Promise<StudentActivity[]> {
  const params = new URLSearchParams({ scope: 'student-activity', category, exportAll: 'true', pageSize: '5000' })
  const payload = await requestStudentJson<unknown>(`/api/audit-logs?${params}`)
  const records = toActivityRecords(payload)
  return records.map((entry) => ({
    id: `audit-${studentText(entry.id)}`,
    action: studentText(entry.action, 'Activity'),
    module: studentText(entry.module, 'ComLab'),
    details: studentText(entry.description, studentText(entry.module, 'Activity recorded')),
    timestamp: studentText(entry.createdAt),
    source: 'audit',
  }))
}

async function fetchPcEntries(): Promise<StudentActivity[]> {
  const params = new URLSearchParams({ scope: 'pc-station', exportAll: 'true', pageSize: '5000' })
  const payload = await requestStudentJson<unknown>(`/api/audit-logs?${params}`)
  return toActivityRecords(payload).map((entry) => {
    const description = studentText(entry.description)
    const match = description.match(/PC station (.+?) \(([^)]+)\)/i)
    const stationName = match?.[1] || 'PC station'
    const stationId = studentText(entry.resourceId, match?.[2] || '')
    return {
      id: `pc-${studentText(entry.id)}`,
      action: `PC ${studentText(entry.action, 'activity').toLocaleLowerCase()}`,
      module: 'PC station',
      details: `${stationName}${stationId ? ` (${stationId})` : ''}`,
      timestamp: studentText(entry.createdAt),
      source: 'pc' as const,
    }
  })
}

async function fetchScanEntries(): Promise<StudentActivity[]> {
  const payload = await requestStudentJson<unknown>('/api/equipment-scan-history')
  return toActivityRecords(payload)
    .filter((entry) => entry.actionType === 'equipment_scanned')
    .map((entry) => ({
      id: `scan-${studentText(entry.id)}`,
      action: 'Item QR scanned',
      module: 'Equipment',
      details: studentText(entry.equipmentName)
        ? `${studentText(entry.equipmentName)}${studentText(entry.equipmentAssetId) ? ` (${studentText(entry.equipmentAssetId)})` : ''}`
        : studentText(entry.actionDescription, 'Equipment QR code scanned'),
      timestamp: studentText(entry.actionTimestamp),
      source: 'scan',
    }))
}

async function loadCategory(category: ActivityCategory): Promise<StudentActivity[]> {
  let entries: StudentActivity[]
  if (category === 'scans') {
    entries = await fetchScanEntries()
  } else if (category === 'pc-station') {
    entries = await fetchPcEntries()
  } else if (category === 'all') {
    const [audits, scans, pcEntries] = await Promise.all([
      fetchAuditCategory('all'),
      fetchScanEntries(),
      fetchPcEntries(),
    ])
    entries = [...audits, ...scans, ...pcEntries]
  } else {
    entries = await fetchAuditCategory(category)
  }
  return entries.sort((left, right) =>
    new Date(right.timestamp || 0).getTime() - new Date(left.timestamp || 0).getTime(),
  )
}

export default function StudentAuditHistoryPage() {
  const [category, setCategory] = useState<ActivityCategory>('pc-station')
  const [entries, setEntries] = useState<StudentActivity[]>([])
  const [query, setQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)
  const cache = useRef(new Map<ActivityCategory, StudentActivity[]>())
  const selectedCategory = categories.find((item) => item.id === category) || categories[0]

  const loadActiveCategory = useCallback(async (force = false) => {
    const currentRequestId = ++requestId.current
    try {
      const cached = !force ? cache.current.get(category) : undefined
      const nextEntries = await (cached ? Promise.resolve(cached) : loadCategory(category))
      if (currentRequestId !== requestId.current) return
      cache.current.set(category, nextEntries)
      setEntries(nextEntries)
    } catch (requestError) {
      if (currentRequestId !== requestId.current) return
      setEntries([])
      setError(studentErrorMessage(requestError, 'Unable to load your audit history.'))
    } finally {
      if (currentRequestId === requestId.current) setLoading(false)
    }
  }, [category])

  useEffect(() => {
    void loadActiveCategory()
    const refresh = () => {
      cache.current.delete(category)
      setLoading(true)
      setError('')
      void loadActiveCategory(true)
    }
    window.addEventListener('comlab:student-refresh', refresh)
    return () => {
      requestId.current += 1
      window.removeEventListener('comlab:student-refresh', refresh)
    }
  }, [category, loadActiveCategory])

  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo)
  const filtered = useMemo(() => {
    if (invalidDateRange) return []
    const term = query.trim().toLocaleLowerCase()
    return entries.filter((entry) => {
      const searchable = `${entry.action} ${entry.module} ${entry.details}`.toLocaleLowerCase()
      if (term && !searchable.includes(term)) return false
      const dateKey = toTimestampKey(entry.timestamp)
      if (dateFrom && (!dateKey || dateKey < dateFrom)) return false
      if (dateTo && (!dateKey || dateKey > dateTo)) return false
      return true
    })
  }, [entries, query, dateFrom, dateTo, invalidDateRange])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pageEntries = filtered.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="student-workspace">
      <StudentPageHeading
        description="Review your account access, equipment activity, requests, and PC station sessions."
        eyebrow="Private to your account"
        title="Audit history"
      />
      {error && <StudentNotice tone="error">{error}</StudentNotice>}
      {invalidDateRange && <StudentNotice tone="warning">The start date must be on or before the end date.</StudentNotice>}
      <StudentPanel className="student-audit-panel">
        <div className="student-audit-controls">
          <label className="student-filter student-audit-category">
            <span>Activity type</span>
            <select onChange={(event) => {
              setPage(1)
              setLoading(true)
              setError('')
              setCategory(event.target.value as ActivityCategory)
            }} value={category}>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="student-search"><Search size={16} /><input onChange={(event) => { setPage(1); setQuery(event.target.value) }} placeholder="Search activity or details" value={query} /></label>
          <label className="student-filter student-date-filter"><span>From</span><input max={dateTo || undefined} onChange={(event) => { setPage(1); setDateFrom(event.target.value) }} type="date" value={dateFrom} /></label>
          <label className="student-filter student-date-filter"><span>To</span><input min={dateFrom || undefined} onChange={(event) => { setPage(1); setDateTo(event.target.value) }} type="date" value={dateTo} /></label>
        </div>
        <div className="student-audit-heading">
          <div className="student-audit-icon"><ShieldCheck size={18} /></div>
          <div><h3>{selectedCategory.title}</h3><p>{selectedCategory.description}</p></div>
          <span><Activity size={14} /> {filtered.length} activities</span>
        </div>
        {loading ? <StudentLoading label="Loading your activity…" /> : pageEntries.length ? (
          <div className="student-table-wrap">
            <table className="student-table student-audit-table">
              <thead><tr><th>Activity</th><th>Details</th><th>Date & time</th></tr></thead>
              <tbody>
                {pageEntries.map((entry) => {
                  const action = entry.action.toLocaleLowerCase()
                  const actionTone = action.includes('login') ? 'is-good' : action.includes('logout') ? 'is-neutral' : ''
                  const actionIcon = entry.source === 'scan' ? '⌗' : action.includes('login') ? '↗' : action.includes('logout') ? '↙' : '•'
                  return (
                    <tr key={entry.id}>
                      <td><span className={`student-audit-action ${actionTone}`}><span aria-hidden="true">{actionIcon}</span>{entry.action}</span></td>
                      <td><strong>{getVisibleDetails(entry)}</strong>{shouldShowModule(entry) && <small>{entry.module}</small>}</td>
                      <td><time dateTime={entry.timestamp || undefined}>{studentFormatAuditDate(entry.timestamp)}</time></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <StudentEmpty
            description={error ? undefined : 'Activity recorded for this category will appear here.'}
            title={error ? 'Unable to display activity' : 'No activity matches these filters'}
          />
        )}
        <div className="student-pagination">
          <span>{filtered.length ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} of ${filtered.length} activities` : 'No activity found'}</span>
          <div><button disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous</button><span>Page {page} of {pageCount}</span><button disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button">Next</button></div>
        </div>
      </StudentPanel>
    </div>
  )
}

function studentFormatAuditDate(value: unknown) {
  const date = new Date(String(value || ''))
  return Number.isNaN(date.getTime()) ? 'Date not recorded' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

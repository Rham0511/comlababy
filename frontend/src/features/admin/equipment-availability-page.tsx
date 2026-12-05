import { useCallback, useEffect, useMemo, useState } from 'react'
import { Boxes, Building2, Clock3, RefreshCw, Search, X } from 'lucide-react'
import FacilitiesSectionNav from './facilities-section-nav'
import './equipment-availability.css'

type AvailabilityItem = {
  databaseId: number
  equipmentId: string
  serialNumber: string
  name: string
  category: string
  laboratoryRoom: string
  campus: string
  status: string
  availability: string
  availabilityReason: string
  hasCurrentAccountability: boolean
  timesBorrowed: number
}

type BorrowHistoryEntry = {
  id: number
  borrowerName: string
  borrowerType: string
  borrowDate: string
  borrowStartTime: string
  returnDate: string
  returnTime: string
  expectedReturnDate: string
  expectedReturnTime: string
  status: string
  condition: string
  purpose: string
  remarks: string
}

type HistoryData = {
  equipment: { equipmentId: string; name: string; laboratoryRoom: string; campus: string }
  summary: { totalBorrowed: number; returned: number; overdue: number; lost: number }
  history: BorrowHistoryEntry[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return fallback
}

function number(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })
  if (response.status === 401) window.location.replace('/login')
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(response.redirected
      ? 'Your session may have expired. Sign in again and retry.'
      : `The server returned an unexpected response (HTTP ${response.status}).`)
  }
  const payload: unknown = await response.json()
  if (!response.ok) {
    throw new Error(isRecord(payload)
      ? text(payload.error, 'The request could not be completed.')
      : 'The request could not be completed.')
  }
  return payload
}

function parseItem(value: unknown): AvailabilityItem | null {
  if (!isRecord(value) || !text(value.equipmentId)) return null
  return {
    databaseId: number(value.databaseId),
    equipmentId: text(value.equipmentId),
    serialNumber: text(value.serialNumber),
    name: text(value.name, 'Equipment'),
    category: text(value.category, 'Uncategorized'),
    laboratoryRoom: text(value.laboratoryRoom, 'Unassigned laboratory'),
    campus: text(value.campus),
    status: text(value.status, 'Unknown'),
    availability: text(value.availability, 'UNAVAILABLE').toUpperCase(),
    availabilityReason: text(value.availabilityReason),
    hasCurrentAccountability: Boolean(value.hasCurrentAccountability),
    timesBorrowed: number(value.timesBorrowed),
  }
}

function formatDate(value: string, time?: string) {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T${time || '00:00'}`)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', ...(time ? { timeStyle: 'short' as const } : {}) }).format(parsed)
}

function AvailabilityHistory({
  equipmentId,
  onClose,
}: {
  equipmentId: string
  onClose: () => void
}) {
  const [data, setData] = useState<HistoryData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    void fetchJson(`/api/equipment-availability/${encodeURIComponent(equipmentId)}/history`)
      .then((payload) => {
        if (!active) return
        if (!isRecord(payload) || !isRecord(payload.equipment) || !isRecord(payload.summary) || !Array.isArray(payload.history)) {
          throw new Error('The borrowing history response was invalid.')
        }
        setData({
          equipment: {
            equipmentId: text(payload.equipment.equipmentId),
            name: text(payload.equipment.name, 'Equipment'),
            laboratoryRoom: text(payload.equipment.laboratoryRoom),
            campus: text(payload.equipment.campus),
          },
          summary: {
            totalBorrowed: number(payload.summary.totalBorrowed),
            returned: number(payload.summary.returned),
            overdue: number(payload.summary.overdue),
            lost: number(payload.summary.lost),
          },
          history: payload.history.filter(isRecord).map((entry) => ({
            id: number(entry.id),
            borrowerName: text(entry.borrowerName, 'Unknown borrower'),
            borrowerType: text(entry.borrowerType),
            borrowDate: text(entry.borrowDate),
            borrowStartTime: text(entry.borrowStartTime),
            returnDate: text(entry.returnDate),
            returnTime: text(entry.returnTime),
            expectedReturnDate: text(entry.expectedReturnDate),
            expectedReturnTime: text(entry.expectedReturnTime),
            status: text(entry.status, 'Unknown'),
            condition: text(entry.condition),
            purpose: text(entry.purpose),
            remarks: text(entry.remarks),
          })),
        })
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load borrowing history.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [equipmentId])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="ea-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="ea-history-title" aria-modal="true" className="ea-modal" role="dialog">
        <header className="ea-modal-header">
          <div>
            <span className="ea-eyebrow">EQUIPMENT RECORD</span>
            <h2 id="ea-history-title">Borrowing history</h2>
            <p>{data ? `${data.equipment.name} · ${data.equipment.equipmentId} · ${data.equipment.laboratoryRoom || 'Laboratory not specified'}` : equipmentId}</p>
          </div>
          <button aria-label="Close borrowing history" className="ea-icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        <div className="ea-modal-content">
          {loading ? <p className="ea-state">Loading borrowing history…</p> : error ? <p className="ea-state is-error" role="alert">{error}</p> : (
            <>
              <div className="ea-history-stats">
                {[
                  ['Total borrowed', data?.summary.totalBorrowed],
                  ['Returned', data?.summary.returned],
                  ['Overdue', data?.summary.overdue],
                  ['Lost', data?.summary.lost],
                ].map(([label, value]) => <div className="ea-stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}
              </div>
              {data?.history.length ? (
                <div className="ea-table-wrap">
                  <table className="ea-history-table">
                    <thead><tr><th>Borrower</th><th>Type</th><th>Borrowed</th><th>Returned</th><th>Status</th></tr></thead>
                    <tbody>{data.history.map((entry) => (
                      <tr key={entry.id}>
                        <td>{entry.borrowerName}</td>
                        <td>{entry.borrowerType || '—'}</td>
                        <td>{formatDate(entry.borrowDate, entry.borrowStartTime)}</td>
                        <td>{entry.returnDate ? formatDate(entry.returnDate, entry.returnTime) : '—'}</td>
                        <td><span className={`ea-badge ${entry.status.toLowerCase().replace(/[\s_]+/g, '-')}`}>{entry.status}</span></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <p className="ea-state">No borrowing history for this equipment.</p>}
            </>
          )}
        </div>
        <footer className="ea-modal-footer"><button className="ea-button ea-button-secondary" onClick={onClose} type="button">Close</button></footer>
      </section>
    </div>
  )
}

function EquipmentAvailabilityPage() {
  const [items, setItems] = useState<AvailabilityItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [laboratory, setLaboratory] = useState('')
  const [status, setStatus] = useState('')
  const [availability, setAvailability] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [historyEquipmentId, setHistoryEquipmentId] = useState('')

  const fetchAvailability = useCallback(async () => {
    const context = await fetchJson('/api/admin/context')
    if (!isRecord(context) || !isRecord(context.user) || !['admin', 'administrator'].includes(text(context.user.role).toLowerCase())) {
      throw new Error('Administrator access is required to view equipment availability.')
    }
    const payload = await fetchJson('/api/equipment-availability')
    if (!Array.isArray(payload)) throw new Error('The equipment availability response was invalid.')
    const parsed = payload.map(parseItem).filter((item): item is AvailabilityItem => item !== null)
    if (parsed.length !== payload.length) throw new Error('The equipment availability response contained invalid records.')
    return parsed
  }, [])

  const refreshAvailability = useCallback(async () => {
    setRefreshing(true)
    setError('')
    try {
      const parsed = await fetchAvailability()
      setItems(parsed)
      setExpanded(new Set(parsed.map((item) => `${item.laboratoryRoom}::${item.category}`)))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load equipment availability.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [fetchAvailability])

  useEffect(() => {
    let active = true
    void fetchAvailability()
      .then((parsed) => {
        if (active) {
          setItems(parsed)
          setExpanded(new Set(parsed.map((item) => `${item.laboratoryRoom}::${item.category}`)))
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Unable to load equipment availability.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchAvailability])
  useEffect(() => {
    const handleAdminRefresh = () => { void refreshAvailability() }
    window.addEventListener('comlab:admin-refresh', handleAdminRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleAdminRefresh)
  }, [refreshAvailability])

  const laboratories = useMemo(
    () => [...new Set(items.map((item) => item.laboratoryRoom).filter((room) => room !== 'Unassigned laboratory'))].sort(),
    [items],
  )
  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    return items.filter((item) => (
      (!query || `${item.name} ${item.equipmentId} ${item.category} ${item.serialNumber} ${item.laboratoryRoom}`.toLowerCase().includes(query)) &&
      (!laboratory || item.laboratoryRoom === laboratory) &&
      (!status || item.status === status) &&
      (!availability || item.availability === availability)
    ))
  }, [availability, items, laboratory, search, status])
  const counts = filteredItems.reduce((summary, item) => {
    summary[item.availability === 'AVAILABLE' ? 'available' : item.availability === 'BORROWED' ? 'borrowed' : 'unavailable'] += 1
    return summary
  }, { available: 0, borrowed: 0, unavailable: 0 })
  const groups = useMemo(() => {
    const grouped = new Map<string, Map<string, AvailabilityItem[]>>()
    filteredItems.forEach((item) => {
      if (!grouped.has(item.laboratoryRoom)) grouped.set(item.laboratoryRoom, new Map())
      const categories = grouped.get(item.laboratoryRoom)!
      if (!categories.has(item.category)) categories.set(item.category, [])
      categories.get(item.category)!.push(item)
    })
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([room, categories]) => ({
      room,
      categories: [...categories.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([category, records]) => ({
        key: `${room}::${category}`,
        category,
        records: [...records].sort((a, b) => b.timesBorrowed - a.timesBorrowed || a.equipmentId.localeCompare(b.equipmentId, undefined, { numeric: true })),
      })),
    }))
  }, [filteredItems])

  const activeFilters = Number(Boolean(laboratory)) + Number(Boolean(status)) + Number(Boolean(availability))
  const clearFilters = () => {
    setLaboratory('')
    setStatus('')
    setAvailability('')
  }

  return (
    <section className="equipment-availability-feature">
      <header className="ea-overview">
        <div className="ea-overview-copy">
          <span className="ea-eyebrow"><Boxes size={14} /> FACILITIES MANAGEMENT</span>
          <h2>Equipment across laboratories</h2>
          <p>Review current availability and borrowing activity within your campus.</p>
        </div>
        <div className="ea-overview-actions">
          <a className="ea-button ea-button-secondary" href="/maintenance-monitoring">Maintenance</a>
          <a className="ea-button ea-button-primary" href="/borrow-equipment?workflow=pending">Borrow requests</a>
          <button aria-label="Refresh equipment availability" className="ea-button ea-button-secondary" disabled={refreshing} onClick={() => void refreshAvailability()} type="button">
            <RefreshCw className={refreshing ? 'ea-spin' : ''} size={16} /><span>Refresh</span>
          </button>
        </div>
      </header>

      <FacilitiesSectionNav active="availability" />

      <section aria-label="Availability summary" className="ea-overview-stats facilities-summary-grid">
        {[
          ['Matching', loading ? '—' : filteredItems.length],
          ['Available', loading ? '—' : counts.available],
          ['Borrowed', loading ? '—' : counts.borrowed],
          ['Unavailable', loading ? '—' : counts.unavailable],
        ].map(([label, value]) => <div className="ea-stat facilities-summary-card" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </section>

      <section aria-label="Equipment availability" className="ea-panel">
        <div className="ea-toolbar facilities-filter-row">
          <label className="ea-search">
            <Search aria-hidden="true" size={17} />
            <input onChange={(event) => setSearch(event.target.value)} placeholder="Search equipment name, ID, category…" type="search" value={search} />
          </label>
          <label className="ea-filter">
            <span>Laboratory</span>
            <select onChange={(event) => setLaboratory(event.target.value)} value={laboratory}>
              <option value="">All laboratories</option>
              {laboratories.map((room) => <option key={room} value={room}>{room}</option>)}
            </select>
          </label>
          <label className="ea-filter">
            <span>Status</span>
            <select onChange={(event) => setStatus(event.target.value)} value={status}>
              <option value="">All statuses</option>
              {[...new Set(items.map((item) => item.status))].sort().map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="ea-filter">
            <span>Availability</span>
            <select onChange={(event) => setAvailability(event.target.value)} value={availability}>
              <option value="">All availability</option>
              <option value="AVAILABLE">Available</option>
              <option value="BORROWED">Borrowed</option>
              <option value="UNAVAILABLE">Unavailable</option>
            </select>
          </label>
          {activeFilters > 0 && <button className="ea-clear-button" onClick={clearFilters} type="button">Clear filters <span>{activeFilters}</span></button>}
        </div>
        {error && <div className="ea-alert" role="alert"><span>{error}</span><button onClick={() => void refreshAvailability()} type="button">Try again</button></div>}
        {loading ? <p className="ea-state">Loading equipment availability…</p> : error ? null : filteredItems.length === 0 ? (
          <p className="ea-state">{items.length ? 'No equipment matches these filters.' : 'No equipment records are available for this campus.'}</p>
        ) : groups.map(({ room, categories }) => (
          <section aria-label={room} className="ea-laboratory" key={room}>
            <h3><Building2 size={17} /> {room}<span>{categories.reduce((total, category) => total + category.records.length, 0)}</span></h3>
            {categories.map((group) => {
              const isOpen = expanded.has(group.key)
              return (
                <section className="ea-category" key={group.key}>
                  <button aria-expanded={isOpen} className="ea-category-toggle" onClick={() => setExpanded((previous) => {
                    const next = new Set(previous)
                    if (next.has(group.key)) next.delete(group.key)
                    else next.add(group.key)
                    return next
                  })} type="button">
                    <span><Boxes size={16} /> {group.category}<small>{group.records.length}</small></span><span>{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && <div className="ea-table-wrap">
                    <table className="ea-table">
                      <thead><tr><th>Equipment ID</th><th>Equipment name</th><th>Status</th><th>Availability</th><th>Borrowed</th><th>History</th></tr></thead>
                      <tbody>{group.records.map((item) => (
                        <tr key={item.equipmentId}>
                          <td className="ea-id">{item.equipmentId}</td>
                          <td><strong>{item.name}</strong>{item.serialNumber && <small>Serial {item.serialNumber}</small>}</td>
                          <td>{item.status}</td>
                          <td><span className={`ea-badge ${item.availability.toLowerCase()}`} title={item.availabilityReason}>{item.availability}</span></td>
                          <td>{item.timesBorrowed}</td>
                          <td><button className="ea-history-button" onClick={() => setHistoryEquipmentId(item.equipmentId)} type="button"><Clock3 size={15} /> View history</button></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>}
                </section>
              )
            })}
          </section>
        ))}
        <footer className="ea-results" role="status">{loading ? 'Loading…' : `Showing ${filteredItems.length} of ${items.length} equipment`}</footer>
      </section>
      {historyEquipmentId && <AvailabilityHistory equipmentId={historyEquipmentId} onClose={() => setHistoryEquipmentId('')} />}
    </section>
  )
}

export default EquipmentAvailabilityPage

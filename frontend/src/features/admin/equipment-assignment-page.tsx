import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownUp,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Filter,
  History,
  LoaderCircle,
  MapPin,
  Search,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import PortalShell, { type PortalUser } from './portal-shell'
import FacilitiesSectionNav from './facilities-section-nav'
import './equipment-assignment.css'

type AssignmentFaculty = {
  id: number
  name: string
  email: string
  campus: string
}

type EquipmentAssignment = {
  id: number
  equipmentId: string
  name: string
  category: string
  serialNumber: string
  campus: string
  laboratoryRoom: string
  location: string
  status: string
  condition: string
  accountableFaculty: AssignmentFaculty | null
}

type AssignmentHistoryEntry = {
  id: number
  faculty: { name: string; email: string } | null
  assignedBy: { name: string; email: string } | null
  unassignedBy: { name: string; email: string } | null
  assignedAt: string
  unassignedAt: string | null
  remarks: string
  unassignmentRemarks: string
}

type AssignmentHistory = {
  equipment: { equipmentId: string; name: string }
  history: AssignmentHistoryEntry[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return fallback
}

function finiteNumber(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : Number.NaN
}

function parseFaculty(value: unknown): AssignmentFaculty | null {
  if (!isRecord(value)) return null
  const id = finiteNumber(value.id)
  if (!Number.isInteger(id) || id <= 0) return null
  return {
    id,
    name: text(value.name, 'Faculty member'),
    email: text(value.email),
    campus: text(value.campus),
  }
}

function parseEquipment(value: unknown): EquipmentAssignment | null {
  if (!isRecord(value)) return null
  const id = finiteNumber(value.id)
  if (!Number.isInteger(id) || id <= 0 || !text(value.equipmentId)) return null
  return {
    id,
    equipmentId: text(value.equipmentId),
    name: text(value.name, 'Equipment'),
    category: text(value.category),
    serialNumber: text(value.serialNumber),
    campus: text(value.campus),
    laboratoryRoom: text(value.laboratoryRoom),
    location: text(value.location),
    status: text(value.status, 'Unknown'),
    condition: text(value.condition, 'Not specified'),
    accountableFaculty: parseFaculty(value.accountableFaculty),
  }
}

function parsePortalUser(value: unknown): PortalUser | null {
  if (!isRecord(value) || !isRecord(value.user)) return null
  const user = value.user
  if (typeof user.name !== 'string' || typeof user.email !== 'string' || typeof user.role !== 'string') return null
  return {
    name: user.name,
    email: user.email,
    role: user.role,
    photo: typeof user.photo === 'string' ? user.photo : null,
    campus: typeof user.campus === 'string' ? user.campus : null,
  }
}

async function fetchJson(url: string, options: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (response.status === 401) window.location.replace('/login')
  if (response.status === 204) return {}
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(response.redirected
      ? 'Your session may have expired. Sign in again and retry.'
      : `The server returned an unexpected response (HTTP ${response.status}).`)
  }
  const payload: unknown = await response.json()
  if (!response.ok) {
    const message = isRecord(payload)
      ? text(payload.error, text(payload.message, 'The request could not be completed.'))
      : 'The request could not be completed.'
    throw new Error(message)
  }
  return payload
}

function formatDateTime(value: string) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function campusKey(value: string) {
  return value.trim().toLowerCase().replace(/\s*campus\s*$/, '').replace(/\s+/g, ' ')
}

function statusClass(value: string) {
  const status = value.toLowerCase().replace(/[\s_-]+/g, '-')
  if (['serviceable', 'ready-to-use', 'active'].includes(status)) return 'is-good'
  if (['in-use'].includes(status)) return 'is-info'
  if (['under-maintenance', 'maintenance', 'for-repair', 'unserviceable'].includes(status)) return 'is-warning'
  if (['lost', 'missing', 'for-disposal'].includes(status)) return 'is-danger'
  return 'is-muted'
}

function displayLocation(item: EquipmentAssignment) {
  const place = item.location || item.laboratoryRoom
  return [place, item.campus].filter(Boolean).join(' · ') || 'Not specified'
}

function assignmentError(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  children,
  wide = false,
  closeDisabled = false,
}: {
  title: string
  subtitle: string
  icon: ReactNode
  onClose: () => void
  children: ReactNode
  wide?: boolean
  closeDisabled?: boolean
}) {
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    const focusableSelector = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    const focusableElements = () => dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
      : []
    focusableElements()[0]?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !closeDisabled) {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const elements = focusableElements()
      if (!elements.length) {
        event.preventDefault()
        return
      }
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeDisabled, onClose])

  return (
    <div
      className="fa-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabled) onClose()
      }}
    >
      <section
        ref={dialogRef}
        aria-labelledby="fa-dialog-title"
        aria-describedby="fa-dialog-description"
        aria-modal="true"
        className={`fa-dialog${wide ? ' fa-dialog-wide' : ''}`}
        role="dialog"
      >
        <header className="fa-dialog-header">
          <div className="fa-dialog-heading">
            <span className="fa-dialog-icon">{icon}</span>
            <div>
              <h2 id="fa-dialog-title">{title}</h2>
              <p id="fa-dialog-description">{subtitle}</p>
            </div>
          </div>
          <button
            aria-label="Close dialog"
            className="fa-icon-button"
            disabled={closeDisabled}
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

function AssignmentHistoryDialog({
  equipment,
  onClose,
}: {
  equipment: EquipmentAssignment
  onClose: () => void
}) {
  const [history, setHistory] = useState<AssignmentHistory | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void fetchJson(`/api/equipment-assignments/${equipment.id}/history`)
      .then((payload) => {
        if (!isRecord(payload) || !Array.isArray(payload.history) || !isRecord(payload.equipment)) {
          throw new Error('The assignment history response was invalid.')
        }
        const entries: AssignmentHistoryEntry[] = payload.history.map((entry) => {
          if (!isRecord(entry)) throw new Error('The assignment history response was invalid.')
          const faculty = isRecord(entry.faculty)
            ? { name: text(entry.faculty.name, 'Faculty member'), email: text(entry.faculty.email) }
            : null
          const assignedBy = isRecord(entry.assignedBy)
            ? { name: text(entry.assignedBy.name, 'Administrator'), email: text(entry.assignedBy.email) }
            : null
          const unassignedBy = isRecord(entry.unassignedBy)
            ? { name: text(entry.unassignedBy.name, 'Administrator'), email: text(entry.unassignedBy.email) }
            : null
          return {
            id: finiteNumber(entry.id),
            faculty,
            assignedBy,
            unassignedBy,
            assignedAt: text(entry.assignedAt),
            unassignedAt: text(entry.unassignedAt),
            remarks: text(entry.remarks),
            unassignmentRemarks: text(entry.unassignmentRemarks),
          }
        })
        if (active) {
          setHistory({
            equipment: {
              equipmentId: text(payload.equipment.equipmentId, equipment.equipmentId),
              name: text(payload.equipment.name, equipment.name),
            },
            history: entries,
          })
          setLoading(false)
        }
      })
      .catch((requestError: unknown) => {
        if (!active) return
        setError(assignmentError(requestError))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [equipment.equipmentId, equipment.id, equipment.name])

  return (
    <Dialog
      icon={<History size={19} />}
      onClose={onClose}
      subtitle={`${equipment.equipmentId} · ${equipment.name}`}
      title="Assignment history"
      wide
    >
      <div className="fa-dialog-body">
        {loading ? (
          <div className="fa-dialog-state"><LoaderCircle className="fa-spin" size={20} /> Loading history…</div>
        ) : error ? (
          <div className="fa-inline-alert" role="alert">{error}</div>
        ) : history?.history.length ? (
          <ol className="fa-history-list">
            {history.history.map((entry) => (
              <li className="fa-history-entry" key={entry.id}>
                <span className={`fa-history-marker${entry.unassignedAt ? ' is-ended' : ''}`}>
                  {entry.unassignedAt ? <X size={14} /> : <Check size={14} />}
                </span>
                <div className="fa-history-content">
                  <div className="fa-history-title-row">
                    <strong>{entry.unassignedAt ? 'Assignment ended' : 'Assigned to faculty'}</strong>
                    <time>{formatDateTime(entry.assignedAt)}</time>
                  </div>
                  <p>{entry.faculty?.name || 'Faculty member unavailable'}</p>
                  {entry.faculty?.email && <span>{entry.faculty.email}</span>}
                  {entry.assignedBy?.name && <small>Assigned by {entry.assignedBy.name}</small>}
                  {entry.remarks && <blockquote>{entry.remarks}</blockquote>}
                  {entry.unassignedAt && (
                    <div className="fa-history-ended">
                      <strong>Unassigned {formatDateTime(entry.unassignedAt)}</strong>
                      {entry.unassignedBy?.name && <span>by {entry.unassignedBy.name}</span>}
                      {entry.unassignmentRemarks && <blockquote>{entry.unassignmentRemarks}</blockquote>}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="fa-dialog-empty">
            <Clock3 size={22} />
            <strong>No assignment history yet</strong>
            <span>Changes to this equipment’s accountable faculty will appear here.</span>
          </div>
        )}
        <footer className="fa-dialog-footer">
          <button className="fa-button fa-button-secondary" onClick={onClose} type="button">Close</button>
        </footer>
      </div>
    </Dialog>
  )
}

function EquipmentAssignmentPage({ embedded = false }: { embedded?: boolean }) {
  const [user, setUser] = useState<PortalUser | null>(null)
  const [authError, setAuthError] = useState('')
  const [equipment, setEquipment] = useState<EquipmentAssignment[]>([])
  const [faculty, setFaculty] = useState<AssignmentFaculty[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null)
  const [search, setSearch] = useState('')
  const [assignmentFilter, setAssignmentFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [facultyFilter, setFacultyFilter] = useState('all')
  const [campusFilter, setCampusFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())
  const [bulkFacultyId, setBulkFacultyId] = useState('')
  const [draftFacultyIds, setDraftFacultyIds] = useState<Record<number, string>>({})
  const [savingIds, setSavingIds] = useState<Set<number>>(() => new Set())
  const [bulkAssigning, setBulkAssigning] = useState(false)
  const [bulkProgress, setBulkProgress] = useState({ completed: 0, total: 0 })
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [historyEquipment, setHistoryEquipment] = useState<EquipmentAssignment | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(() => (
    window.matchMedia('(max-width: 760px)').matches ? 5 : 12
  ))
  const selectPageRef = useRef<HTMLInputElement>(null)

  const loadAssignments = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const payload = await fetchJson('/api/equipment-assignments')
      if (!isRecord(payload) || !Array.isArray(payload.equipment) || !Array.isArray(payload.faculty)) {
        throw new Error('The equipment assignment response was invalid.')
      }
      const parsedEquipment = payload.equipment
        .map(parseEquipment)
        .filter((item): item is EquipmentAssignment => item !== null)
      const parsedFaculty = payload.faculty
        .map(parseFaculty)
        .filter((person): person is AssignmentFaculty => person !== null)
      if (parsedEquipment.length !== payload.equipment.length || parsedFaculty.length !== payload.faculty.length) {
        throw new Error('The equipment assignment response contained invalid records.')
      }
      setEquipment(parsedEquipment)
      setFaculty(parsedFaculty)
      setSelectedIds((previous) => new Set([...previous].filter((id) => parsedEquipment.some((item) => item.id === id))))
      setDraftFacultyIds({})
      setLoaded(true)
      return true
    } catch (requestError) {
      setLoadError(assignmentError(requestError))
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void fetchJson('/api/admin/context')
      .then((payload) => {
        if (!active) return
        const parsedUser = parsePortalUser(payload)
        if (!parsedUser) throw new Error('The administrator profile response was invalid.')
        setUser(parsedUser)
        return loadAssignments()
      })
      .catch((requestError: unknown) => {
        if (active) setAuthError(assignmentError(requestError))
      })
    return () => {
      active = false
    }
  }, [loadAssignments])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)')
    const updatePageSize = () => setPageSize(query.matches ? 5 : 12)
    query.addEventListener('change', updatePageSize)
    return () => query.removeEventListener('change', updatePageSize)
  }, [])

  const categories = useMemo(
    () => [...new Set(equipment.map((item) => item.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [equipment],
  )
  const campuses = useMemo(
    () => [...new Set(equipment.map((item) => item.campus).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [equipment],
  )
  const assignedCount = equipment.filter((item) => item.accountableFaculty).length
  const unassignedCount = equipment.length - assignedCount

  const filteredEquipment = useMemo(() => {
    const query = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return equipment.filter((item) => {
      if (assignmentFilter === 'assigned' && !item.accountableFaculty) return false
      if (assignmentFilter === 'unassigned' && item.accountableFaculty) return false
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (facultyFilter !== 'all' && String(item.accountableFaculty?.id || '') !== facultyFilter) return false
      if (campusFilter !== 'all' && item.campus !== campusFilter) return false
      const searchable = [
        item.equipmentId,
        item.name,
        item.category,
        item.serialNumber,
        item.status,
        item.condition,
        item.location,
        item.laboratoryRoom,
        item.campus,
        item.accountableFaculty?.name || '',
        item.accountableFaculty?.email || '',
      ].join(' ').toLowerCase()
      return query.every((term) => searchable.includes(term))
    })
  }, [assignmentFilter, campusFilter, categoryFilter, equipment, facultyFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredEquipment.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageItems = filteredEquipment.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const pageSelectedCount = pageItems.filter((item) => selectedIds.has(item.id)).length
  const isPageSelected = pageItems.length > 0 && pageSelectedCount === pageItems.length
  const selectedEquipment = equipment.filter((item) => selectedIds.has(item.id))
  const selectedCampusKeys = new Set(selectedEquipment.map((item) => campusKey(item.campus)))
  const hasMixedCampuses = selectedCampusKeys.size > 1
  const bulkFacultyOptions = faculty.filter((person) => (
    selectedEquipment.length === 0 || selectedEquipment.every((item) => (
      Boolean(item.campus && person.campus) && campusKey(item.campus) === campusKey(person.campus)
    ))
  ))
  const selectedBulkFaculty = faculty.find((person) => String(person.id) === bulkFacultyId) || null
  const isBulkFacultyCompatible = !!selectedBulkFaculty && selectedEquipment.length > 0
    && selectedEquipment.every((item) => (
      Boolean(item.campus && selectedBulkFaculty.campus)
      && campusKey(item.campus) === campusKey(selectedBulkFaculty.campus)
    ))

  useEffect(() => {
    if (selectPageRef.current) {
      selectPageRef.current.indeterminate = pageSelectedCount > 0 && !isPageSelected
    }
  }, [isPageSelected, pageSelectedCount])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    const succeeded = await loadAssignments()
    setRefreshing(false)
    if (succeeded) setNotice({ kind: 'success', text: 'Assignment records are up to date.' })
  }, [loadAssignments])

  useEffect(() => {
    const handleWorkspaceRefresh = () => void refresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refresh])

  const applySummaryFilter = (value: string) => {
    setSearch('')
    setAssignmentFilter(value)
    setCategoryFilter('all')
    setFacultyFilter('all')
    setCampusFilter('all')
    setSelectedIds(new Set())
    setBulkFacultyId('')
    setPage(1)
  }

  const toggleCurrentPage = (checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      pageItems.forEach((item) => {
        if (checked) next.add(item.id)
        else next.delete(item.id)
      })
      return next
    })
  }

  const toggleEquipment = (id: number, checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const saveRowAssignment = async (item: EquipmentAssignment) => {
    const currentFacultyId = String(item.accountableFaculty?.id || '')
    const nextFacultyId = draftFacultyIds[item.id] ?? currentFacultyId
    if (nextFacultyId === currentFacultyId) return

    setSavingIds((previous) => new Set(previous).add(item.id))
    setNotice(null)
    try {
      const payload = await fetchJson(`/api/equipment-assignments/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facultyId: nextFacultyId ? Number(nextFacultyId) : null }),
      })
      if (isRecord(payload) && payload.success === false) {
        throw new Error(text(payload.error, 'The assignment could not be saved.'))
      }
      const nextFaculty = faculty.find((person) => String(person.id) === nextFacultyId) || null
      setEquipment((previous) => previous.map((record) => (
        record.id === item.id ? { ...record, accountableFaculty: nextFaculty } : record
      )))
      setDraftFacultyIds((previous) => {
        const next = { ...previous }
        delete next[item.id]
        return next
      })
      setNotice({
        kind: 'success',
        text: nextFaculty ? `${item.equipmentId} assigned to ${nextFaculty.name}.` : `Assignment removed from ${item.equipmentId}.`,
      })
    } catch (requestError) {
      setNotice({ kind: 'error', text: `${item.equipmentId}: ${assignmentError(requestError)}` })
    } finally {
      setSavingIds((previous) => {
        const next = new Set(previous)
        next.delete(item.id)
        return next
      })
    }
  }

  const assignSelectedEquipment = async () => {
    if (!selectedBulkFaculty || !isBulkFacultyCompatible || bulkAssigning) return
    const ids = selectedEquipment.map((item) => item.id)
    const successfulIds: number[] = []
    const failures: string[] = []
    setBulkAssigning(true)
    setBulkProgress({ completed: 0, total: ids.length })
    setNotice(null)

    for (let index = 0; index < ids.length; index += 1) {
      const id = ids[index]
      const item = selectedEquipment.find((record) => record.id === id)
      try {
        const payload = await fetchJson(`/api/equipment-assignments/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ facultyId: selectedBulkFaculty.id }),
        })
        if (isRecord(payload) && payload.success === false) {
          throw new Error(text(payload.error, 'The assignment could not be saved.'))
        }
        successfulIds.push(id)
      } catch (requestError) {
        failures.push(`${item?.equipmentId || id}: ${assignmentError(requestError)}`)
      }
      setBulkProgress({ completed: index + 1, total: ids.length })
    }

    const successfulSet = new Set(successfulIds)
    setEquipment((previous) => previous.map((item) => (
      successfulSet.has(item.id) ? { ...item, accountableFaculty: selectedBulkFaculty } : item
    )))
    setSelectedIds((previous) => new Set([...previous].filter((id) => !successfulSet.has(id))))
    setBulkFacultyId('')
    setBulkAssigning(false)
    setBulkConfirmOpen(false)
    setNotice(failures.length
      ? {
          kind: 'error',
          text: `${successfulIds.length} assigned; ${failures.length} failed. ${failures.slice(0, 3).join(' · ')}${failures.length > 3 ? ` · and ${failures.length - 3} more` : ''}`,
        }
      : { kind: 'success', text: `${successfulIds.length} equipment item${successfulIds.length === 1 ? '' : 's'} assigned to ${selectedBulkFaculty.name}.` })
  }

  const clearFilters = () => {
    setSearch('')
    setAssignmentFilter('all')
    setCategoryFilter('all')
    setFacultyFilter('all')
    setCampusFilter('all')
    setPage(1)
  }

  if (!user) {
    return (
      <div className="facilities-assignment-page">
        {authError ? (
          <div className="fa-state-card" role="alert">
            <ShieldCheck size={25} />
            <h1>Administrator access required</h1>
            <p>{authError}</p>
            <a className="fa-button fa-button-primary" href="/login">Sign in</a>
          </div>
        ) : (
          <div className="fa-state-card">
            <LoaderCircle className="fa-spin" size={25} />
            <h1>Verifying administrator access…</h1>
          </div>
        )}
      </div>
    )
  }

  const content = (
    <>
      <div className="facilities-assignment-page">
        <header className="fa-page-heading">
          <div>
            <div className="fa-eyebrow"><Boxes size={14} /> FACILITIES MANAGEMENT</div>
            <h1>Equipment assignment</h1>
            <p>Assign accountable faculty to equipment and review assignment history.</p>
          </div>
          <button
            className="fa-button fa-button-secondary fa-refresh-button"
            disabled={loading}
            onClick={() => void refresh()}
            type="button"
          >
            <ArrowDownUp className={refreshing ? 'fa-spin' : ''} size={16} />
            Refresh
          </button>
        </header>

        <FacilitiesSectionNav active="assignment" />

        {notice && (
          <div className={`fa-notice is-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
            <span>{notice.kind === 'success' ? <Check size={17} /> : notice.kind === 'error' ? <X size={17} /> : <Filter size={17} />}</span>
            <p>{notice.text}</p>
            <button aria-label="Dismiss message" onClick={() => setNotice(null)} type="button"><X size={16} /></button>
          </div>
        )}
        {loadError && loaded && (
          <div className="fa-notice is-error" role="alert">
            <span><X size={17} /></span><p>Could not refresh assignment records: {loadError}</p>
            <button aria-label="Dismiss message" onClick={() => setLoadError('')} type="button"><X size={16} /></button>
          </div>
        )}

        <section aria-label="Assignment overview" className="fa-summary-grid facilities-summary-grid">
          <button
            aria-pressed={assignmentFilter === 'all'}
            className={`fa-summary-card facilities-summary-card${assignmentFilter === 'all' ? ' is-active' : ''}`}
            onClick={() => applySummaryFilter('all')}
            type="button"
          >
            <span className="fa-summary-icon is-green"><Boxes size={19} /></span>
            <span className="fa-summary-copy"><small>Total equipment</small><strong>{equipment.length}</strong></span>
            <span className="fa-summary-hint">View all</span>
          </button>
          <button
            aria-pressed={assignmentFilter === 'assigned'}
            className={`fa-summary-card facilities-summary-card${assignmentFilter === 'assigned' ? ' is-active' : ''}`}
            onClick={() => applySummaryFilter('assigned')}
            type="button"
          >
            <span className="fa-summary-icon is-blue"><CircleCheck size={19} /></span>
            <span className="fa-summary-copy"><small>Assigned</small><strong>{assignedCount}</strong></span>
            <span className="fa-summary-hint">Filter</span>
          </button>
          <button
            aria-pressed={assignmentFilter === 'unassigned'}
            className={`fa-summary-card facilities-summary-card${assignmentFilter === 'unassigned' ? ' is-active' : ''}`}
            onClick={() => applySummaryFilter('unassigned')}
            type="button"
          >
            <span className="fa-summary-icon is-amber"><UserRound size={19} /></span>
            <span className="fa-summary-copy"><small>Unassigned</small><strong>{unassignedCount}</strong></span>
            <span className="fa-summary-hint">Needs action</span>
          </button>
          <button
            className={`fa-summary-card facilities-summary-card${facultyFilter !== 'all' ? ' is-active' : ''}`}
            onClick={() => {
              setAssignmentFilter('all')
              setFacultyFilter('all')
              setPage(1)
              document.getElementById('fa-faculty-filter')?.focus()
            }}
            type="button"
          >
            <span className="fa-summary-icon is-violet"><UsersRound size={19} /></span>
            <span className="fa-summary-copy"><small>Faculty available</small><strong>{faculty.length}</strong></span>
            <span className="fa-summary-hint">Choose faculty</span>
          </button>
        </section>

        <section aria-label="Search and filter assignments" className="fa-filter-card">
          <div className="fa-filter-heading">
            <div>
              <h2>Equipment records</h2>
              <p>Search and filter inventory before assigning accountability.</p>
            </div>
            <span className="fa-result-count">{filteredEquipment.length} result{filteredEquipment.length === 1 ? '' : 's'}</span>
          </div>
          <div className="fa-filter-grid facilities-filter-row">
            <label className="fa-search-field">
              <span className="fa-visually-hidden">Search equipment</span>
              <Search aria-hidden="true" size={18} />
              <input
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                placeholder="Search equipment, serial, location, or faculty…"
                type="search"
                value={search}
              />
              {search && <button aria-label="Clear search" onClick={() => setSearch('')} type="button"><X size={15} /></button>}
            </label>
            <label className="fa-filter-field">
              <span>Assignment status</span>
              <select onChange={(event) => {
                setAssignmentFilter(event.target.value)
                setPage(1)
              }} value={assignmentFilter}>
                <option value="all">All assignments</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </label>
            <label className="fa-filter-field">
              <span>Equipment type</span>
              <select onChange={(event) => {
                setCategoryFilter(event.target.value)
                setPage(1)
              }} value={categoryFilter}>
                <option value="all">All types</option>
                {categories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="fa-filter-field">
              <span>Accountable faculty</span>
              <select id="fa-faculty-filter" onChange={(event) => {
                setFacultyFilter(event.target.value)
                setPage(1)
              }} value={facultyFilter}>
                <option value="all">All faculty</option>
                {faculty.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </label>
            {campuses.length > 1 && (
              <label className="fa-filter-field">
                <span>Campus</span>
                <select onChange={(event) => {
                  setCampusFilter(event.target.value)
                  setPage(1)
                }} value={campusFilter}>
                  <option value="all">All campuses</option>
                  {campuses.map((campus) => <option key={campus} value={campus}>{campus}</option>)}
                </select>
              </label>
            )}
            <button className="fa-clear-filters" onClick={clearFilters} type="button">Clear filters</button>
          </div>
        </section>

        <section aria-label="Bulk assignment" className={`fa-bulk-toolbar${selectedIds.size ? ' has-selection' : ''}`}>
          <div className="fa-bulk-summary">
            <span className="fa-bulk-icon"><UsersRound size={18} /></span>
            <span>
              <strong>{selectedIds.size ? `${selectedIds.size} selected` : 'Select equipment to assign in bulk'}</strong>
              <small>{selectedIds.size ? 'Selections are retained when you change pages or filters.' : 'Use the checkboxes to choose multiple records.'}</small>
            </span>
          </div>
          <div className="fa-bulk-actions">
            <label className="fa-filter-field fa-bulk-select">
              <span className="fa-visually-hidden">Assign selected equipment to faculty</span>
              <select
                disabled={!selectedIds.size || bulkAssigning || loading}
                onChange={(event) => setBulkFacultyId(event.target.value)}
                value={bulkFacultyId}
              >
                <option value="">Choose faculty to assign…</option>
                {bulkFacultyOptions.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}{person.campus ? ` · ${person.campus}` : ''}</option>
                ))}
              </select>
            </label>
            <button
              className="fa-button fa-button-primary"
              disabled={!selectedIds.size || !isBulkFacultyCompatible || bulkAssigning || loading}
              onClick={() => setBulkConfirmOpen(true)}
              type="button"
            >
              <UserRound size={16} />
              Assign selected
            </button>
            <button
              className="fa-button fa-button-secondary"
              disabled={!selectedIds.size || bulkAssigning}
              onClick={() => {
                setSelectedIds(new Set())
                setBulkFacultyId('')
              }}
              type="button"
            >
              Clear selection
            </button>
          </div>
          {hasMixedCampuses && (
            <p className="fa-bulk-warning" role="status">Select equipment from one campus at a time for bulk assignment.</p>
          )}
        </section>

        <section aria-label="Equipment assignment list" className="fa-table-card">
          {!loaded && loading ? (
            <div className="fa-table-state"><LoaderCircle className="fa-spin" size={24} /><strong>Loading assignment records…</strong></div>
          ) : !loaded && loadError ? (
            <div className="fa-table-state is-error" role="alert">
              <ShieldCheck size={24} />
              <strong>Unable to load equipment assignments</strong>
              <p>{loadError}</p>
              <button className="fa-button fa-button-primary" onClick={() => void loadAssignments()} type="button">Try again</button>
            </div>
          ) : filteredEquipment.length === 0 ? (
            <div className="fa-table-state">
              <Search size={24} />
              <strong>{equipment.length ? 'No matching equipment' : 'No equipment records found'}</strong>
              <p>{equipment.length ? 'Try adjusting your search or filters.' : 'There are no equipment records available for assignment.'}</p>
              {equipment.length > 0 && <button className="fa-button fa-button-secondary" onClick={clearFilters} type="button">Clear filters</button>}
            </div>
          ) : (
            <>
              <div className="fa-table-scroll">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th className="fa-check-column">
                        <input
                          aria-label="Select all equipment on this page"
                          checked={isPageSelected}
                          onChange={(event) => toggleCurrentPage(event.target.checked)}
                          ref={selectPageRef}
                          type="checkbox"
                        />
                      </th>
                      <th>Equipment</th>
                      <th>Location</th>
                      <th>Status &amp; condition</th>
                      <th>Current accountable faculty</th>
                      <th>Assign faculty</th>
                      <th><span className="fa-visually-hidden">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageItems.map((item) => {
                      const savedFacultyId = String(item.accountableFaculty?.id || '')
                      const draftFacultyId = draftFacultyIds[item.id] ?? savedFacultyId
                      const isSaving = savingIds.has(item.id)
                      const rowFacultyOptions = faculty.filter((person) => (
                        item.campus && person.campus && campusKey(item.campus) === campusKey(person.campus)
                      ))
                      const hasDraftChanged = draftFacultyId !== savedFacultyId
                      return (
                        <tr key={item.id}>
                          <td className="fa-check-column">
                            <input
                              aria-label={`Select ${item.equipmentId}`}
                              checked={selectedIds.has(item.id)}
                              disabled={bulkAssigning}
                              onChange={(event) => toggleEquipment(item.id, event.target.checked)}
                              type="checkbox"
                            />
                          </td>
                          <td>
                            <div className="fa-equipment-cell">
                              <strong>{item.name}</strong>
                              <span className="fa-equipment-code">{item.equipmentId}</span>
                              <small>{[item.category, item.serialNumber ? `SN ${item.serialNumber}` : ''].filter(Boolean).join(' · ') || 'No category or serial recorded'}</small>
                            </div>
                          </td>
                          <td>
                            <div className="fa-location-cell">
                              <MapPin size={14} />
                              <span>{displayLocation(item)}</span>
                            </div>
                          </td>
                          <td>
                            <div className="fa-status-cell">
                              <span className={`fa-status-pill ${statusClass(item.status)}`}>{item.status}</span>
                              <small>{item.condition}</small>
                            </div>
                          </td>
                          <td>
                            {item.accountableFaculty ? (
                              <div className="fa-current-faculty">
                                <span className="fa-person-avatar">{item.accountableFaculty.name.slice(0, 1).toUpperCase()}</span>
                                <span><strong>{item.accountableFaculty.name}</strong><small>{item.accountableFaculty.email || 'Faculty member'}</small></span>
                              </div>
                            ) : (
                              <span className="fa-unassigned-pill">Not assigned</span>
                            )}
                          </td>
                          <td>
                            <div className="fa-row-assign">
                              <label className="fa-visually-hidden" htmlFor={`fa-assign-${item.id}`}>Assign faculty to {item.equipmentId}</label>
                              <select
                                disabled={isSaving || bulkAssigning || loading}
                                id={`fa-assign-${item.id}`}
                                onChange={(event) => setDraftFacultyIds((previous) => ({ ...previous, [item.id]: event.target.value }))}
                                value={draftFacultyId}
                              >
                                <option value="">Not assigned</option>
                                {rowFacultyOptions.map((person) => (
                                  <option key={person.id} value={person.id}>{person.name}</option>
                                ))}
                                {item.accountableFaculty && !rowFacultyOptions.some((person) => person.id === item.accountableFaculty?.id) && (
                                  <option value={item.accountableFaculty.id}>{item.accountableFaculty.name}</option>
                                )}
                              </select>
                              <button
                                aria-label={`Save assignment for ${item.equipmentId}`}
                                className="fa-row-save"
                                disabled={!hasDraftChanged || isSaving || bulkAssigning}
                                onClick={() => void saveRowAssignment(item)}
                                title={hasDraftChanged ? 'Save assignment' : 'No changes to save'}
                                type="button"
                              >
                                {isSaving ? <LoaderCircle className="fa-spin" size={16} /> : <Check size={16} />}
                              </button>
                            </div>
                          </td>
                          <td className="fa-row-history-cell">
                            <button
                              aria-label={`View assignment history for ${item.equipmentId}`}
                              className="fa-history-button"
                              disabled={bulkAssigning}
                              onClick={() => setHistoryEquipment(item)}
                              title="Assignment history"
                              type="button"
                            >
                              <History size={17} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <footer className="fa-pagination">
                <span>Showing <strong>{filteredEquipment.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredEquipment.length)}</strong> of <strong>{filteredEquipment.length}</strong></span>
                <div className="fa-pagination-controls">
                  <button
                    aria-label="Previous page"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(Math.max(1, currentPage - 1))}
                    type="button"
                  ><ChevronLeft size={17} /></button>
                  <span>Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong></span>
                  <button
                    aria-label="Next page"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                    type="button"
                  ><ChevronRight size={17} /></button>
                </div>
              </footer>
            </>
          )}
        </section>

        {bulkConfirmOpen && selectedBulkFaculty && (
          <Dialog
            closeDisabled={bulkAssigning}
            icon={<ShieldCheck size={19} />}
            onClose={() => setBulkConfirmOpen(false)}
            subtitle="Review the bulk assignment before saving."
            title="Confirm bulk assignment"
          >
            <div className="fa-dialog-body">
              <div className="fa-confirm-callout">
                <strong>{selectedEquipment.length} equipment item{selectedEquipment.length === 1 ? '' : 's'}</strong>
                <span>will be assigned to <b>{selectedBulkFaculty.name}</b>{selectedBulkFaculty.campus ? ` · ${selectedBulkFaculty.campus}` : ''}.</span>
              </div>
              <ul className="fa-confirm-preview">
                {selectedEquipment.slice(0, 5).map((item) => <li key={item.id}><span>{item.equipmentId}</span>{item.name}</li>)}
                {selectedEquipment.length > 5 && <li className="fa-preview-more">and {selectedEquipment.length - 5} more selected…</li>}
              </ul>
              {hasMixedCampuses && <div className="fa-inline-alert" role="alert">Bulk assignments must be limited to equipment from one campus.</div>}
              {bulkAssigning && (
                <div aria-live="polite" className="fa-progress-line">
                  <LoaderCircle className="fa-spin" size={17} />
                  Assigning {bulkProgress.completed} of {bulkProgress.total}…
                </div>
              )}
              <footer className="fa-dialog-footer">
                <button className="fa-button fa-button-secondary" disabled={bulkAssigning} onClick={() => setBulkConfirmOpen(false)} type="button">Cancel</button>
                <button
                  className="fa-button fa-button-primary"
                  disabled={bulkAssigning || !isBulkFacultyCompatible}
                  onClick={() => void assignSelectedEquipment()}
                  type="button"
                >
                  {bulkAssigning ? <LoaderCircle className="fa-spin" size={16} /> : <Check size={16} />}
                  {bulkAssigning ? 'Assigning…' : `Assign ${selectedEquipment.length} items`}
                </button>
              </footer>
            </div>
          </Dialog>
        )}

        {historyEquipment && (
          <AssignmentHistoryDialog equipment={historyEquipment} key={historyEquipment.id} onClose={() => setHistoryEquipment(null)} />
        )}
      </div>
    </>
  )
  return embedded ? content : (
    <PortalShell
      activeHref="/page/facilities"
      onRefresh={() => void refresh()}
      refreshing={refreshing}
      role="admin"
      title="Facilities & Inventory"
      user={user}
    >
      {content}
    </PortalShell>
  )
}

export default EquipmentAssignmentPage

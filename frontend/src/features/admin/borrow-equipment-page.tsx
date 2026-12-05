import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Eye,
  HandHelping,
  History,
  LoaderCircle,
  PackageCheck,
  Search,
  X,
} from 'lucide-react'
import FacilitiesSectionNav from './facilities-section-nav'
import './borrow-equipment.css'

type BorrowRecord = {
  id: number | string
  borrowerName: string
  borrowerType: string
  equipmentId: string
  equipmentName: string
  equipmentType: string
  borrowDate: string
  borrowStartTime: string
  expectedReturnDate: string
  expectedReturnTime: string
  returnDate: string
  returnTime: string
  createdAt: string
  created_at: string
  updatedAt: string
  updated_at: string
  status: string
  effectiveStatus: string
  quantity: number
  condition: string
  purpose: string
  remarks: string
  rejectionReason: string
  returnRequestedAt: string
  processedBy: string
  departmentInfo: string
  instructorName: string
  campus: string
  currentBorrowerName: string
  takenOverFrom: string
  takenOverBy: string
}

type Workflow = 'pending' | 'active' | 'borrow-history' | 'transfer-history' | 'returned' | 'rejected' | 'cancelled'
type FilterDropdownOption = { value: string; label: string; count?: number }
type DialogState =
  | { kind: 'details'; record: BorrowRecord }
  | { kind: 'history'; record: BorrowRecord }
  | { kind: 'reject'; record: BorrowRecord }
  | { kind: 'release'; record: BorrowRecord }
  | { kind: 'return'; record: BorrowRecord }
  | null

type HistoryEntry = {
  id: number
  eventType: string
  description: string
  processedBy: string
  remarks: string
  created_at: string
  createdAt: string
}

const workflows: { id: Workflow; label: string; description: string }[] = [
  { id: 'pending', label: 'Pending requests', description: 'Review new borrow requests, then approve or reject them.' },
  { id: 'active', label: 'Active borrow', description: 'Track checked-out equipment, due dates, and borrower return requests.' },
  { id: 'borrow-history', label: 'Borrow history', description: 'Review completed borrow requests and their outcomes.' },
  { id: 'transfer-history', label: 'Transfer history', description: 'Review equipment handoffs and current holders.' },
  { id: 'returned', label: 'Returned items', description: 'Review completed returns, condition, and receiving staff.' },
  { id: 'rejected', label: 'Rejected requests', description: 'Review requests declined by an administrator.' },
  { id: 'cancelled', label: 'Cancelled requests', description: 'Review requests cancelled by their requesters.' },
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return fallback
}

function number(value: unknown, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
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
    throw new Error(isRecord(payload)
      ? text(payload.error, text(payload.message, 'The request could not be completed.'))
      : 'The request could not be completed.')
  }
  return payload
}

function parseBorrowRecord(value: unknown): BorrowRecord | null {
  if (!isRecord(value)) return null
  const rawId = value.id
  const id = typeof rawId === 'string'
    ? rawId.trim()
    : typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0
      ? rawId
      : ''
  if (!id) return null
  return {
    id,
    borrowerName: text(value.borrowerName, 'Unknown borrower'),
    borrowerType: text(value.borrowerType, text(value.requesterRole)),
    equipmentId: text(value.equipmentId, '—'),
    equipmentName: text(value.equipmentName, 'Equipment'),
    equipmentType: text(value.equipmentType),
    borrowDate: text(value.borrowDate),
    borrowStartTime: text(value.borrowStartTime),
    expectedReturnDate: text(value.expectedReturnDate),
    expectedReturnTime: text(value.expectedReturnTime),
    returnDate: text(value.returnDate),
    returnTime: text(value.returnTime),
    createdAt: text(value.createdAt),
    created_at: text(value.created_at),
    updatedAt: text(value.updatedAt),
    updated_at: text(value.updated_at),
    status: text(value.status, 'Unknown'),
    effectiveStatus: text(value.effectiveStatus),
    quantity: number(value.quantity, 1),
    condition: text(value.condition),
    purpose: text(value.purpose),
    remarks: text(value.remarks),
    rejectionReason: text(value.rejectionReason),
    returnRequestedAt: text(value.returnRequestedAt),
    processedBy: text(value.processedBy),
    departmentInfo: text(value.departmentInfo, text(value.department)),
    instructorName: text(value.instructorName, text(value.instructor_name)),
    campus: text(value.campus),
    currentBorrowerName: text(value.currentBorrowerName),
    takenOverFrom: text(value.takenOverFrom),
    takenOverBy: text(value.takenOverBy),
  }
}

function normalizedStatus(record: BorrowRecord) {
  return record.status.trim().toLowerCase()
}

function displayStatus(record: BorrowRecord) {
  const status = normalizedStatus(record)
  if (status === 'returned' && (record.takenOverFrom || record.takenOverBy)) return 'Transferred'
  if (status === 'returned') return 'Returned'
  if (status === 'cancelled' || status === 'canceled') return 'Cancelled'
  if (status === 'pending replacement') return 'Pending Replacement'
  if (status === 'pending') return 'Pending'
  if (status === 'approved') return 'Approved'
  if (status === 'rejected') return 'Rejected'
  if (status === 'lost') return 'Lost'
  if (record.effectiveStatus.toLowerCase() === 'overdue') return 'Overdue'
  if (record.expectedReturnDate) {
    const due = new Date(`${record.expectedReturnDate.slice(0, 10)}T${(record.expectedReturnTime || '23:59').slice(0, 5)}:00`)
    if (!Number.isNaN(due.getTime()) && due < new Date()) return 'Overdue'
  }
  return record.status
}

function displayDate(value: string, time?: string) {
  if (!value) return '—'
  const parsed = new Date(`${value.slice(0, 10)}T${time || '00:00'}`)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', ...(time ? { timeStyle: 'short' as const } : {}) }).format(parsed)
}

function recordDateForWorkflow(record: BorrowRecord, workflow: Workflow) {
  if (workflow === 'pending') return record.createdAt || record.created_at || record.borrowDate
  if (workflow === 'returned' || workflow === 'borrow-history' || workflow === 'transfer-history') {
    return record.returnDate || record.updatedAt || record.updated_at || record.createdAt || record.created_at
  }
  if (workflow === 'rejected' || workflow === 'cancelled') return record.updatedAt || record.updated_at || record.createdAt || record.created_at
  return record.borrowDate
}

function matchesWorkflow(record: BorrowRecord, workflow: Workflow) {
  const status = normalizedStatus(record)
  const shown = displayStatus(record)
  if (workflow === 'pending') return status === 'pending' || status === 'approved'
  if (workflow === 'active') return status === 'borrowed'
  if (workflow === 'borrow-history') return ['returned', 'rejected', 'cancelled', 'canceled', 'pending replacement', 'lost'].includes(status) && shown !== 'Transferred'
  if (workflow === 'transfer-history') return shown === 'Transferred'
  if (workflow === 'returned') return shown === 'Returned'
  if (workflow === 'rejected') return status === 'rejected'
  return status === 'cancelled' || status === 'canceled'
}

function statusClass(value: string) {
  const normalized = value.toLowerCase().replace(/[\s_]+/g, '-')
  if (['borrowed', 'returned', 'approved', 'transferred'].includes(normalized)) return 'is-positive'
  if (['pending', 'overdue', 'pending-replacement'].includes(normalized)) return 'is-warning'
  if (['rejected', 'cancelled', 'lost'].includes(normalized)) return 'is-danger'
  return 'is-muted'
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="be-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-labelledby="be-dialog-title" aria-modal="true" className="be-dialog" role="dialog">
        <header className="be-dialog-header">
          <div><h2 id="be-dialog-title">{title}</h2></div>
          <button aria-label="Close dialog" className="be-icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}

function BorrowDetails({ record, onHistory }: { record: BorrowRecord; onHistory: () => void }) {
  const details: [string, string][] = [
    ['Borrower', record.borrowerName],
    ['Borrower type', record.borrowerType || '—'],
    ['Department / college', record.departmentInfo || '—'],
    ['Instructor', record.instructorName || '—'],
    ['Equipment', `${record.equipmentName} (${record.equipmentId})`],
    ['Quantity', String(record.quantity)],
    ['Campus', record.campus || '—'],
    ['Borrow date', displayDate(record.borrowDate, record.borrowStartTime)],
    ['Expected return', displayDate(record.expectedReturnDate, record.expectedReturnTime)],
    ['Actual return', record.returnDate ? displayDate(record.returnDate, record.returnTime) : '—'],
    ['Purpose', record.purpose || '—'],
    ['Condition', record.condition || '—'],
    ['Status', displayStatus(record)],
    ['Remarks', record.rejectionReason || record.remarks || '—'],
  ]
  return (
    <div className="be-dialog-content">
      <div className="be-detail-grid">{details.map(([label, value]) => <div className="be-detail" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
      <footer className="be-dialog-footer">
        <button className="be-button be-button-secondary" onClick={onHistory} type="button"><History size={15} /> View record history</button>
      </footer>
    </div>
  )
}

function BorrowHistory({ record }: { record: BorrowRecord }) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void fetchJson(`/api/borrow-records/${encodeURIComponent(record.id)}/history`)
      .then((payload) => {
        if (!active) return
        if (!Array.isArray(payload)) throw new Error('The borrow history response was invalid.')
        setEntries(payload.filter(isRecord).map((entry) => ({
          id: number(entry.id),
          eventType: text(entry.eventType, 'Record updated'),
          description: text(entry.description, text(entry.eventType, 'Record updated')),
          processedBy: text(entry.processedBy),
          remarks: text(entry.remarks),
          created_at: text(entry.created_at),
          createdAt: text(entry.createdAt),
        })))
      })
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load record history.'))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [record.id])

  return (
    <div className="be-dialog-content">
      <p className="be-history-intro">{record.borrowerName} · {record.equipmentName} · Record #{record.id}</p>
      {loading ? <p className="be-state"><LoaderCircle className="be-spin" size={18} /> Loading history…</p> : error ? <p className="be-state is-error" role="alert">{error}</p> : entries.length ? (
        <ol className="be-timeline">{entries.map((entry) => (
          <li key={entry.id}>
            <span className="be-timeline-marker"><Clock3 size={14} /></span>
            <div><strong>{entry.description}</strong><time>{displayDate(entry.created_at || entry.createdAt)}</time>
              {entry.processedBy && <small>Processed by {entry.processedBy}</small>}
              {entry.remarks && <p>{entry.remarks}</p>}
            </div>
          </li>
        ))}</ol>
      ) : <p className="be-state">No history events are available for this record.</p>}
    </div>
  )
}

function FilterDropdown({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: FilterDropdownOption[]
  onChange: (value: string) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const selectedIndex = Math.max(options.findIndex((option) => option.value === value), 0)
  const selectedOption = options[selectedIndex]
  const labelId = `${id}-label`
  const valueId = `${id}-value`
  const listboxId = `${id}-listbox`

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  useEffect(() => {
    if (isOpen) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, id, isOpen])

  function chooseOption(index: number) {
    const option = options[index]
    if (!option) return
    onChange(option.value)
    setIsOpen(false)
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!isOpen) {
        setActiveIndex(selectedIndex)
        setIsOpen(true)
        return
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((index) => Math.min(options.length - 1, Math.max(0, index + direction)))
      return
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setActiveIndex(event.key === 'Home' ? 0 : options.length - 1)
      setIsOpen(true)
      return
    }
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      setIsOpen(false)
      return
    }
    if (event.key === 'Tab' && isOpen) {
      setIsOpen(false)
      return
    }
    if ((event.key === 'Enter' || event.key === ' ') && isOpen) {
      event.preventDefault()
      chooseOption(activeIndex)
    }
  }

  return (
    <div className="be-filter-field">
      <span id={labelId}>{label}</span>
      <div className={`be-custom-select${isOpen ? ' is-open' : ''}`} ref={rootRef}>
        <button
          aria-activedescendant={isOpen ? `${id}-option-${activeIndex}` : undefined}
          aria-controls={listboxId}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-labelledby={`${labelId} ${valueId}`}
          className="be-select-trigger"
          id={id}
          onClick={() => {
            if (isOpen) {
              setIsOpen(false)
            } else {
              setActiveIndex(selectedIndex)
              setIsOpen(true)
            }
          }}
          onKeyDown={handleKeyDown}
          type="button"
        >
          <span className="be-select-value" id={valueId}>
            <span>{selectedOption.label}</span>
            {selectedOption.count !== undefined && <span className="be-select-count">{selectedOption.count}</span>}
          </span>
          <ChevronDown aria-hidden="true" className="be-select-chevron" size={16} />
        </button>
        <div aria-labelledby={labelId} className="be-select-menu" id={listboxId} role="listbox" hidden={!isOpen}>
          {options.map((option, index) => {
            const isSelected = option.value === value
            const isActive = index === activeIndex
            return (
              <div
                aria-selected={isSelected}
                className={`be-select-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                id={`${id}-option-${index}`}
                key={option.value}
                onClick={() => chooseOption(index)}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                role="option"
              >
                <span>{option.label}</span>
                <span className="be-select-option-meta">
                  {option.count !== undefined && <span className="be-select-count">{option.count}</span>}
                  {isSelected && <Check aria-hidden="true" size={15} />}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function BorrowEquipmentPage() {
  const [records, setRecords] = useState<BorrowRecord[]>([])
  const [userName, setUserName] = useState('Admin')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ message: string; isError: boolean } | null>(null)
  const [workflow, setWorkflow] = useState<Workflow>(() => {
    const query = new URLSearchParams(window.location.search)
    const requested = query.get('workflow')
    if (workflows.some((item) => item.id === requested)) return requested as Workflow
    const status = query.get('status')?.toLowerCase()
    if (status === 'borrowed') return 'active'
    if (status === 'returned') return 'returned'
    if (status === 'transferred') return 'transfer-history'
    if (status === 'rejected') return 'rejected'
    if (status === 'cancelled') return 'cancelled'
    return 'pending'
  })
  const [selectedStatus, setSelectedStatus] = useState(() => new URLSearchParams(window.location.search).get('status') || '')
  const [search, setSearch] = useState('')
  const [borrowerType, setBorrowerType] = useState('all')
  const [dateFilter, setDateFilter] = useState('')
  const [pageSize, setPageSize] = useState(() => window.matchMedia('(max-width: 720px)').matches ? 8 : 6)
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [busyId, setBusyId] = useState<BorrowRecord['id'] | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [returnCondition, setReturnCondition] = useState('Good')
  const [returnRemarks, setReturnRemarks] = useState('')
  const processedNotificationId = useRef('')

  const fetchRecords = useCallback(async () => {
      const context = await fetchJson('/api/admin/context')
      if (!isRecord(context) || !isRecord(context.user) || !['admin', 'administrator'].includes(text(context.user.role).toLowerCase())) {
        throw new Error('Administrator access is required to manage borrow records.')
      }
      const payload = await fetchJson('/api/borrow-records')
      if (!Array.isArray(payload)) throw new Error('The borrow records response was invalid.')
      const parsed = payload.map(parseBorrowRecord).filter((record): record is BorrowRecord => record !== null)
      if (parsed.length !== payload.length) throw new Error('The borrow records response contained invalid records.')
      return { userName: text(context.user.name, 'Admin'), records: parsed }
  }, [])

  const refreshRecords = useCallback(async () => {
    setRefreshing(true)
    setLoadError('')
    try {
      const result = await fetchRecords()
      setUserName(result.userName)
      setRecords(result.records)
    } catch (requestError) {
      setLoadError(requestError instanceof Error ? requestError.message : 'Unable to load borrow records.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [fetchRecords])

  useEffect(() => {
    let active = true
    void fetchRecords()
      .then((result) => {
        if (active) {
          setUserName(result.userName)
          setRecords(result.records)
        }
      })
      .catch((requestError: unknown) => {
        if (active) setLoadError(requestError instanceof Error ? requestError.message : 'Unable to load borrow records.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchRecords])

  useEffect(() => {
    if (loading || refreshing || loadError || processedNotificationId.current) return
    const url = new URL(window.location.href)
    const requestedRecordId = url.searchParams.get('borrowRecordId')
    if (!requestedRecordId) return
    processedNotificationId.current = requestedRecordId
    const record = records.find((item) => String(item.id) === requestedRecordId)
    if (!record) {
      setNotice({ message: 'This borrow notification no longer has an available record.', isError: true })
      url.searchParams.delete('borrowRecordId')
    } else {
      const status = normalizedStatus(record)
      const nextWorkflow: Workflow = status === 'pending' || status === 'approved' ? 'pending'
        : status === 'borrowed' ? 'active'
          : displayStatus(record) === 'Transferred' ? 'transfer-history'
            : status === 'rejected' ? 'rejected'
              : ['cancelled', 'canceled'].includes(status) ? 'cancelled'
                : 'returned'
      setWorkflow(nextWorkflow)
      setPage(1)
      setDialog({ kind: 'details', record })
      url.searchParams.delete('borrowRecordId')
      url.searchParams.set('workflow', nextWorkflow)
      url.searchParams.delete('status')
    }
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [loading, loadError, records, refreshing])
  useEffect(() => {
    const handleAdminRefresh = () => { void refreshRecords() }
    window.addEventListener('comlab:admin-refresh', handleAdminRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleAdminRefresh)
  }, [refreshRecords])
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(null), 5200)
    return () => window.clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)')
    const updatePageSize = () => setPageSize(query.matches ? 8 : 6)
    query.addEventListener('change', updatePageSize)
    return () => query.removeEventListener('change', updatePageSize)
  }, [])

  const filteredRecords = useMemo(() => records.filter((record) => {
    if (!matchesWorkflow(record, workflow)) return false
    if (selectedStatus.toLowerCase() === 'return requested' && !record.returnRequestedAt) return false
    if (selectedStatus && selectedStatus.toLowerCase() !== 'return requested' &&
      displayStatus(record).toLowerCase() !== selectedStatus.toLowerCase() &&
      normalizedStatus(record) !== selectedStatus.toLowerCase()) return false
    if (borrowerType !== 'all' && record.borrowerType.toLowerCase() !== borrowerType.toLowerCase()) return false
    if (dateFilter && recordDateForWorkflow(record, workflow).slice(0, 10) !== dateFilter) return false
    const query = search.trim().toLowerCase()
    if (!query) return true
    return [
      record.borrowerName,
      record.borrowerType,
      record.equipmentId,
      record.equipmentName,
      record.equipmentType,
      record.campus,
      record.departmentInfo,
      record.purpose,
      displayStatus(record),
    ].join(' ').toLowerCase().includes(query)
  }), [borrowerType, dateFilter, records, search, selectedStatus, workflow])

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const pendingCount = records.filter((record) => normalizedStatus(record) === 'pending').length
  const approvedCount = records.filter((record) => normalizedStatus(record) === 'approved').length
  const activeCount = records.filter((record) => normalizedStatus(record) === 'borrowed').length
  const overdueCount = records.filter((record) => normalizedStatus(record) === 'borrowed' && displayStatus(record) === 'Overdue').length
  const returnedCount = records.filter((record) => displayStatus(record) === 'Returned').length
  const rejectedCount = records.filter((record) => normalizedStatus(record) === 'rejected').length
  const transferCount = records.filter((record) => displayStatus(record) === 'Transferred').length
  const returnRequestedCount = records.filter((record) => normalizedStatus(record) === 'borrowed' && Boolean(record.returnRequestedAt)).length
  const workflowCounts = useMemo(
    () => new Map(workflows.map((item) => [item.id, records.filter((record) => matchesWorkflow(record, item.id)).length] as const)),
    [records],
  )
  const currentWorkflow = workflows.find((item) => item.id === workflow)!

  function showMessage(message: string, isError = false) {
    setNotice({ message, isError })
  }

  async function runMutation(record: BorrowRecord, endpoint: string, body: Record<string, unknown>, successMessage: string) {
    setBusyId(record.id)
    try {
      await fetchJson(`/api/borrow-records/${encodeURIComponent(record.id)}/${endpoint}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      setDialog(null)
      setRejectReason('')
      setReturnRemarks('')
      showMessage(successMessage)
      await refreshRecords()
    } catch (requestError) {
      showMessage(requestError instanceof Error ? requestError.message : 'The request could not be completed.', true)
    } finally {
      setBusyId(null)
    }
  }

  function openReject(record: BorrowRecord) {
    setRejectReason('')
    setDialog({ kind: 'reject', record })
  }

  function submitReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || dialog.kind !== 'reject' || !rejectReason.trim()) return
    void runMutation(dialog.record, 'reject', { reason: rejectReason.trim() }, 'Borrow request rejected.')
  }

  function submitReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || dialog.kind !== 'return') return
    void runMutation(dialog.record, 'return', {
      condition: returnCondition,
      remarks: returnRemarks.trim(),
      processedBy: userName,
    }, 'Equipment return recorded.')
  }

  const columns = workflow === 'pending'
    ? ['Borrower', 'Requested equipment', 'Request date', 'Status', 'Actions']
    : workflow === 'active'
      ? ['Borrower', 'Equipment', 'Borrow date', 'Expected return', 'Status', 'Actions']
      : workflow === 'transfer-history'
        ? ['Transferred from', 'Current holder', 'Equipment', 'Transfer date', 'Reason', 'Actions']
        : workflow === 'returned'
          ? ['Borrower', 'Equipment', 'Borrow date', 'Returned date', 'Condition', 'Received by', 'Actions']
          : ['Borrower', 'Equipment', 'Borrow date', workflow === 'borrow-history' ? 'Completed date' : 'Updated date', workflow === 'rejected' ? 'Reason' : 'Status', 'Actions']

  function renderCells(record: BorrowRecord) {
    const badge = <span className={`be-badge ${statusClass(displayStatus(record))}`} key="status">{displayStatus(record)}</span>
    const equipment = <span className="be-equipment-cell" key="equipment"><strong>{record.equipmentName}</strong><small>{record.equipmentId}</small></span>
    const view = <button aria-label={`View ${record.borrowerName} borrow record`} className="be-icon-button" key="view" onClick={() => setDialog({ kind: 'details', record })} title="View details" type="button"><Eye size={16} /></button>
    const actionButtons = (items: ReactNode[]) => <div className="be-row-actions" key="actions">{view}{items}</div>
    if (workflow === 'pending') {
      const status = normalizedStatus(record)
      return [
        <span className="be-borrower-cell" key="borrower"><strong>{record.borrowerName}</strong><small>{record.borrowerType || '—'}</small></span>,
        equipment,
        displayDate(record.createdAt || record.created_at || record.borrowDate),
        badge,
        actionButtons(status === 'pending' ? [
          <button aria-label="Approve request" className="be-icon-button is-success" disabled={busyId === record.id} key="approve" onClick={() => void runMutation(record, 'approve', { processedBy: userName }, 'Borrow request approved.')} title="Approve request" type="button"><Check size={16} /></button>,
          <button aria-label="Reject request" className="be-icon-button is-danger" disabled={busyId === record.id} key="reject" onClick={() => openReject(record)} title="Reject request" type="button"><X size={16} /></button>,
        ] : [<button className="be-button be-button-primary" disabled={busyId === record.id} key="release" onClick={() => setDialog({ kind: 'release', record })} type="button"><HandHelping size={15} /> Release</button>]),
      ]
    }
    if (workflow === 'active') {
      return [
        <span className="be-borrower-cell" key="borrower"><strong>{record.borrowerName}</strong><small>{record.borrowerType || '—'}</small></span>,
        equipment,
        displayDate(record.borrowDate, record.borrowStartTime),
        <span key="expected-return">{displayDate(record.expectedReturnDate, record.expectedReturnTime)}{record.expectedReturnTime && <small className="be-cell-subline">{record.expectedReturnTime}</small>}</span>,
        <span key="status">{badge}{record.returnRequestedAt && <small className="be-return-request">Return requested</small>}</span>,
        actionButtons([<button className="be-button be-button-primary" disabled={busyId === record.id} key="return" onClick={() => {
          setReturnCondition('Good')
          setReturnRemarks('')
          setDialog({ kind: 'return', record })
        }} type="button"><PackageCheck size={15} /> Return</button>]),
      ]
    }
    if (workflow === 'transfer-history') {
      return [
        record.borrowerName,
        record.currentBorrowerName || record.takenOverBy || '—',
        equipment,
        displayDate(record.returnDate || record.borrowDate),
        record.remarks || 'Equipment turnover',
        actionButtons([]),
      ]
    }
    if (workflow === 'returned') {
      return [
        record.borrowerName,
        equipment,
        displayDate(record.borrowDate),
        displayDate(record.returnDate),
        record.condition || '—',
        record.processedBy || '—',
        actionButtons([]),
      ]
    }
    return [
      record.borrowerName,
      equipment,
      displayDate(record.borrowDate),
      displayDate(recordDateForWorkflow(record, workflow)),
      workflow === 'rejected' ? record.rejectionReason || record.remarks || '—' : badge,
      actionButtons([]),
    ]
  }

  return (
    <section className="borrow-equipment-feature">
      <header className="be-page-header">
        <div>
          <span className="be-eyebrow"><HandHelping size={14} /> EQUIPMENT CHECKOUT</span>
          <h2>Borrow management</h2>
          <p>Review requests, track active loans, and manage equipment returns.</p>
        </div>
        <button className="be-button be-button-secondary" disabled={refreshing} onClick={() => void refreshRecords()} type="button">
          <span className={refreshing ? 'be-spin' : ''}><Clock3 size={16} /></span> Refresh
        </button>
      </header>

      <FacilitiesSectionNav active="borrowed" />

      <section className="be-summary-grid facilities-summary-grid" aria-label="Borrow workflow summary">
        {((workflow === 'pending' ? [
          ['Pending review', pendingCount, 'is-warning', 'pending', 'Pending'],
          ['Awaiting release', approvedCount, 'is-info', 'pending', 'Approved'],
          ['Currently borrowed', activeCount, 'is-success', 'active', ''],
          ['Rejected', rejectedCount, 'is-danger', 'rejected', 'Rejected'],
        ] : workflow === 'active' ? [
          ['Currently borrowed', activeCount, 'is-success', 'active', ''],
          ['Overdue', overdueCount, 'is-danger', 'active', 'Overdue'],
          ['Return requested', returnRequestedCount, 'is-info', 'active', 'Return Requested'],
          ['Pending requests', pendingCount, 'is-warning', 'pending', 'Pending'],
        ] : [
          ['In this workflow', records.filter((record) => matchesWorkflow(record, workflow)).length, 'is-info', workflow, ''],
          ['Returned', returnedCount, 'is-success', 'returned', ''],
          ['Transfers', transferCount, 'is-transfer', 'transfer-history', ''],
          ['Active borrow', activeCount, 'is-warning', 'active', ''],
        ]) as [string, number, string, string, string][]).map(([label, value, tone, target, statusFilter]) => (
          <button aria-pressed={workflow === target && selectedStatus === statusFilter} className={`be-summary-card facilities-summary-card ${tone}`} key={label} onClick={() => {
            if (workflows.some((item) => item.id === target)) {
              setWorkflow(target as Workflow)
            }
            setSelectedStatus(statusFilter)
            setPage(1)
          }} type="button"><span>{label}</span><strong>{loading ? '—' : value}</strong></button>
        ))}
      </section>

      <section className="be-record-panel">
        <div className="be-panel-heading">
          <div><h3>{currentWorkflow.label}</h3><p>{currentWorkflow.description}</p></div>
          <span className="be-record-count">{filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'}</span>
        </div>
        <div className="be-filters facilities-filter-row">
          <label className="be-search">
            <Search size={17} />
            <input onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search borrower, equipment, ID…" type="search" value={search} />
          </label>
          <FilterDropdown
            id="be-borrower-type-filter"
            label="Borrower type"
            onChange={(value) => { setBorrowerType(value); setPage(1) }}
            options={[
              { value: 'all', label: 'All types' },
              ...['Student', 'Instructor', 'Faculty', 'Staff', 'Technician', 'Authorized Personnel'].map((label) => ({ value: label, label })),
            ]}
            value={borrowerType}
          />
          <FilterDropdown
            id="be-workflow-select"
            label="Workflow"
            onChange={(value) => {
              const nextWorkflow = workflows.find((item) => item.id === value)
              if (!nextWorkflow) return
              setWorkflow(nextWorkflow.id)
              setSelectedStatus('')
              setPage(1)
            }}
            options={workflows.map((item) => ({
              value: item.id,
              label: item.label,
              count: workflowCounts.get(item.id) ?? 0,
            }))}
            value={workflow}
          />
          <label className="be-filter-field"><span>Workflow date</span><input onChange={(event) => { setDateFilter(event.target.value); setPage(1) }} type="date" value={dateFilter} /></label>
        </div>
        {loadError && <div className="be-alert" role="alert"><CircleAlert size={17} /><span>{loadError}</span><button onClick={() => void refreshRecords()} type="button">Try again</button></div>}
        <div className="be-table-wrap">
          <table className="be-table">
            <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td className="be-table-state" colSpan={columns.length}><LoaderCircle className="be-spin" size={19} /> Loading borrow records…</td></tr>
                : loadError ? <tr><td className="be-table-state is-error" colSpan={columns.length}>Borrow records could not be loaded.</td></tr>
                  : pageRecords.length ? pageRecords.map((record) => <tr key={record.id}>{renderCells(record).map((cell, index) => <td key={`${record.id}-${index}`}>{cell}</td>)}</tr>)
                    : <tr><td className="be-table-state" colSpan={columns.length}><span className="be-empty-icon"><History size={22} /></span><strong>No matching records</strong><small>{search || borrowerType !== 'all' || dateFilter ? 'Try adjusting the filters.' : `There are no ${currentWorkflow.label.toLowerCase()} to show.`}</small></td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="be-pagination">
          <span>Showing {filteredRecords.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredRecords.length)} of {filteredRecords.length}</span>
          <div>
            <button aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} type="button"><ChevronLeft size={17} /></button>
            <span>Page {currentPage} of {totalPages}</span>
            <button aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} type="button"><ChevronRight size={17} /></button>
          </div>
        </footer>
      </section>
      {notice && <div className={`be-toast${notice.isError ? ' is-error' : ''}`} role={notice.isError ? 'alert' : 'status'}>{notice.isError ? <CircleAlert size={17} /> : <Check size={17} />}{notice.message}<button aria-label="Dismiss notification" onClick={() => setNotice(null)} type="button"><X size={15} /></button></div>}

      {dialog?.kind === 'details' && <Dialog onClose={() => setDialog(null)} title={`Borrow record #${dialog.record.id}`}><BorrowDetails record={dialog.record} onHistory={() => setDialog({ kind: 'history', record: dialog.record })} /></Dialog>}
      {dialog?.kind === 'history' && <Dialog onClose={() => setDialog(null)} title="Borrow record history"><BorrowHistory record={dialog.record} /></Dialog>}
      {dialog?.kind === 'reject' && <Dialog onClose={() => setDialog(null)} title="Reject borrow request">
        <form className="be-dialog-content" onSubmit={submitReject}>
          <p className="be-confirm-copy">Reject {dialog.record.borrowerName}’s request for <strong>{dialog.record.equipmentName}</strong>? Record a reason for the decision.</p>
          <label className="be-form-field"><span>Reason for rejection</span><textarea autoFocus onChange={(event) => setRejectReason(event.target.value)} required rows={3} value={rejectReason} /></label>
          <footer className="be-dialog-footer"><button className="be-button be-button-secondary" onClick={() => setDialog(null)} type="button">Cancel</button><button className="be-button be-button-danger" disabled={!rejectReason.trim() || busyId === dialog.record.id} type="submit">{busyId === dialog.record.id ? 'Saving…' : 'Reject request'}</button></footer>
        </form>
      </Dialog>}
      {dialog?.kind === 'release' && <Dialog onClose={() => setDialog(null)} title="Confirm equipment release">
        <div className="be-dialog-content">
          <p className="be-confirm-copy">Confirm that <strong>{dialog.record.equipmentName}</strong> is being handed to <strong>{dialog.record.borrowerName}</strong>.</p>
          <footer className="be-dialog-footer"><button className="be-button be-button-secondary" onClick={() => setDialog(null)} type="button">Cancel</button><button className="be-button be-button-primary" disabled={busyId === dialog.record.id} onClick={() => void runMutation(dialog.record, 'release', {}, 'Equipment release recorded.')} type="button">{busyId === dialog.record.id ? 'Saving…' : 'Confirm release'}</button></footer>
        </div>
      </Dialog>}
      {dialog?.kind === 'return' && <Dialog onClose={() => setDialog(null)} title="Record equipment return">
        <form className="be-dialog-content" onSubmit={submitReturn}>
          <p className="be-confirm-copy">Record the return of <strong>{dialog.record.equipmentName}</strong> from <strong>{dialog.record.borrowerName}</strong>.</p>
          <label className="be-form-field"><span>Equipment condition</span>
            <select onChange={(event) => setReturnCondition(event.target.value)} value={returnCondition}>
              {['Good', 'Needs Cleaning', 'Minor Damage', 'Damaged', 'Lost'].map((condition) => <option key={condition} value={condition}>{condition}</option>)}
            </select>
          </label>
          <label className="be-form-field"><span>Remarks <small>(optional)</small></span><textarea onChange={(event) => setReturnRemarks(event.target.value)} rows={3} value={returnRemarks} /></label>
          <footer className="be-dialog-footer"><button className="be-button be-button-secondary" onClick={() => setDialog(null)} type="button">Cancel</button><button className="be-button be-button-primary" disabled={busyId === dialog.record.id} type="submit">{busyId === dialog.record.id ? 'Saving…' : 'Record return'}</button></footer>
        </form>
      </Dialog>}
    </section>
  )
}

export default BorrowEquipmentPage

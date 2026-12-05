import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, ClipboardList, Clock3, Eye, HandHelping, PackageCheck, Search, X } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyMetric, FacultyPageHeader, FacultyStatus } from './faculty-ui'
import { facultyText, formatFacultyDate, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type BorrowPageMode = 'equipment' | 'availability' | 'requests'

type AvailabilityItem = Record<string, unknown> & {
  databaseId?: number
  equipmentId?: string
  serialNumber?: string
  name?: string
  category?: string
  laboratoryRoom?: string
  campus?: string
  status?: string
  availability?: string
  availabilityReason?: string
  hasCurrentAccountability?: boolean
  timesBorrowed?: number
}

type BorrowRecord = Record<string, unknown> & {
  id?: string | number
  equipmentId?: string
  equipmentName?: string
  borrowerName?: string
  borrowerType?: string
  borrowerCollege?: string
  borrowerProgram?: string
  borrowerYear?: string
  borrowerSection?: string
  laboratoryRoom?: string
  status?: string
  borrowDate?: string
  borrowStartTime?: string
  expectedReturnDate?: string
  expectedReturnTime?: string
  created_at?: string
  purpose?: string
  remarks?: string
  rejectionReason?: string
  isMyRequest?: boolean
  canApprove?: boolean
  canRequestReturn?: boolean
  canReturnBorrow?: boolean
  canReturnStudentBorrow?: boolean
  returnRequestedAt?: string
}

function toRecords<T extends Record<string, unknown>>(value: unknown) {
  return Array.isArray(value) ? value.filter(isFacultyRecord) as T[] : []
}

function formatDateTime(dateValue: unknown, timeValue?: unknown) {
  const date = new Date(`${String(dateValue || '')}${timeValue ? `T${String(timeValue)}` : ''}`)
  return Number.isNaN(date.getTime())
    ? formatFacultyDate(dateValue)
    : date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function isAvailable(item: AvailabilityItem) {
  return facultyText(item.availability).toLowerCase() === 'available'
}

function getEquipmentPageNumbers(totalPages: number, currentPage: number): Array<number | 'ellipsis'> {
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index + 1)
  const pages: Array<number | 'ellipsis'> = [1]
  if (currentPage > 3) pages.push('ellipsis')
  for (let page = Math.max(2, currentPage - 1); page <= Math.min(totalPages - 1, currentPage + 1); page += 1) {
    pages.push(page)
  }
  if (currentPage < totalPages - 2) pages.push('ellipsis')
  pages.push(totalPages)
  return pages
}

export default function FacultyBorrowEquipmentPage({ mode }: { mode: BorrowPageMode }) {
  const [availabilityItems, setAvailabilityItems] = useState<AvailabilityItem[]>([])
  const [borrowRecords, setBorrowRecords] = useState<BorrowRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [tab, setTab] = useState<'equipment' | 'requests'>(mode === 'requests' ? 'requests' : 'equipment')
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('equipmentId') || '')
  const [category, setCategory] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const [equipmentPage, setEquipmentPage] = useState(1)
  const [equipmentPageSize, setEquipmentPageSize] = useState(10)
  const [requestFilter, setRequestFilter] = useState<'mine' | 'review' | 'all'>('all')
  const [requestStatus, setRequestStatus] = useState('all')
  const [requestPage, setRequestPage] = useState(1)
  const [requestItem, setRequestItem] = useState<AvailabilityItem | null>(null)
  const [requestPurpose, setRequestPurpose] = useState('')
  const [requestQuantity, setRequestQuantity] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selectedRecord, setSelectedRecord] = useState<BorrowRecord | null>(null)
  const [rejectRecord, setRejectRecord] = useState<BorrowRecord | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const requestPageSize = 7

  useEffect(() => {
    let active = true
    const fetches: Promise<unknown>[] = []
    if (mode !== 'requests') fetches.push(requestFacultyJson<unknown>('/api/equipment-availability'))
    if (mode !== 'availability') fetches.push(requestFacultyJson<unknown>('/api/borrow-records'))
    void Promise.allSettled(fetches).then((results) => {
      if (!active) return
      const failures: string[] = []
      results.forEach((result) => {
        if (result.status === 'rejected') failures.push(getFacultyErrorMessage(result.reason))
      })
      let index = 0
      if (mode !== 'requests') {
        const result = results[index++]
        if (result?.status === 'fulfilled') setAvailabilityItems(toRecords<AvailabilityItem>(result.value))
      }
      if (mode !== 'availability') {
        const result = results[index]
        if (result?.status === 'fulfilled') setBorrowRecords(toRecords<BorrowRecord>(result.value))
      }
      setError(failures.join(' '))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [mode, refreshVersion])

  useEffect(() => {
    const handleRefresh = () => {
      setLoading(true)
      setError('')
      setRefreshVersion((version) => version + 1)
    }
    window.addEventListener('comlab:faculty-refresh', handleRefresh)
    return () => window.removeEventListener('comlab:faculty-refresh', handleRefresh)
  }, [])

  const categories = useMemo(() => [...new Set(availabilityItems.map((item) => facultyText(item.category)).filter(Boolean))].sort(), [availabilityItems])
  const visibleEquipment = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return availabilityItems.filter((item) => {
      if (category !== 'all' && item.category !== category) return false
      if (availabilityFilter === 'available' && !isAvailable(item)) return false
      if (availabilityFilter === 'unavailable' && isAvailable(item)) return false
      return !term || [
        item.name, item.equipmentId, item.serialNumber, item.category, item.laboratoryRoom, item.campus,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    })
  }, [availabilityFilter, availabilityItems, category, search])

  const equipmentPages = Math.max(1, Math.ceil(visibleEquipment.length / equipmentPageSize))
  const currentEquipmentPage = Math.min(equipmentPage, equipmentPages)
  const pageEquipment = visibleEquipment.slice((currentEquipmentPage - 1) * equipmentPageSize, currentEquipmentPage * equipmentPageSize)
  const equipmentPageNumbers = getEquipmentPageNumbers(equipmentPages, currentEquipmentPage)

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return borrowRecords.filter((record) => {
      if (requestFilter === 'mine' && !record.isMyRequest) return false
      if (requestFilter === 'review' && !record.canApprove) return false
      if (requestStatus !== 'all' && facultyText(record.status).toLowerCase() !== requestStatus) return false
      return !term || [
        record.equipmentName, record.equipmentId, record.borrowerName, record.borrowerCollege,
        record.borrowerProgram, record.borrowerSection, record.status,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    }).sort((left, right) => new Date(String(right.created_at || right.borrowDate || 0)).getTime()
      - new Date(String(left.created_at || left.borrowDate || 0)).getTime())
  }, [borrowRecords, requestFilter, requestStatus, search])
  const requestPages = Math.max(1, Math.ceil(filteredRequests.length / requestPageSize))
  const currentRequestPage = Math.min(requestPage, requestPages)
  const pageRequests = filteredRequests.slice((currentRequestPage - 1) * requestPageSize, currentRequestPage * requestPageSize)
  const availableCount = availabilityItems.filter(isAvailable).length
  const unavailableCount = availabilityItems.length - availableCount
  const pendingCount = borrowRecords.filter((record) => record.isMyRequest && ['pending', 'approved'].includes(facultyText(record.status).toLowerCase())).length

  function refresh() {
    setLoading(true)
    setError('')
    setRefreshVersion((version) => version + 1)
  }

  function openRequest(item: AvailabilityItem) {
    setRequestItem(item)
    setRequestPurpose('')
    setRequestQuantity(1)
    setError('')
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!requestItem) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      await requestFacultyJson('/api/borrow-records', {
        method: 'POST',
        body: JSON.stringify({
          equipmentId: requestItem.equipmentId,
          quantity: requestQuantity,
          purpose: requestPurpose.trim(),
        }),
      })
      setRequestItem(null)
      setNotice('Your equipment request was submitted.')
      setTab('requests')
      setRequestFilter('mine')
      refresh()
    } catch (submitError) {
      setError(getFacultyErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  async function updateRequest(record: BorrowRecord, action: 'approve' | 'reject' | 'cancel' | 'return') {
    const id = String(record.id || '')
    if (!id) return
    setBusyId(id)
    setError('')
    setNotice('')
    try {
      if (action === 'reject') {
        setRejectRecord(record)
        setRejectReason('')
        setBusyId(null)
        return
      }
      const endpoint = action === 'return' ? 'request-return' : action
      await requestFacultyJson(`/api/borrow-records/${encodeURIComponent(id)}/${endpoint}`, {
        method: 'PUT',
        body: JSON.stringify({}),
      })
      setNotice(action === 'approve' ? 'Borrow request approved.' : action === 'cancel' ? 'Request cancelled.' : 'Return request submitted.')
      refresh()
    } catch (actionError) {
      setError(getFacultyErrorMessage(actionError))
    } finally {
      setBusyId(null)
    }
  }

  async function submitRejection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rejectRecord || !rejectReason.trim()) return
    const id = String(rejectRecord.id || '')
    setBusyId(id)
    setError('')
    try {
      await requestFacultyJson(`/api/borrow-records/${encodeURIComponent(id)}/reject`, {
        method: 'PUT',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      })
      setRejectRecord(null)
      setNotice('Borrow request rejected.')
      refresh()
    } catch (actionError) {
      setError(getFacultyErrorMessage(actionError))
    } finally {
      setBusyId(null)
    }
  }

  const availabilityOnly = mode === 'availability'
  const requestsOnly = mode === 'requests'

  return (
    <main className="faculty-feature faculty-borrow-feature">
      {(availabilityOnly || requestsOnly) && (
        <FacultyPageHeader title={availabilityOnly ? 'Equipment availability' : 'My requests'} />
      )}
      {error && <FacultyAlert>{error}</FacultyAlert>}
      {notice && <FacultyAlert tone="success">{notice}</FacultyAlert>}

      {!availabilityOnly && (
        <div className="faculty-inline-actions faculty-borrow-tabs" role="tablist" aria-label="Borrow equipment sections">
          <button className={`faculty-button${tab === 'equipment' ? ' faculty-button-primary' : ''}`} role="tab" aria-selected={tab === 'equipment'} type="button" onClick={() => setTab('equipment')}>
            <HandHelping size={14} /> Equipment information
          </button>
          <button className={`faculty-button${tab === 'requests' ? ' faculty-button-primary' : ''}`} role="tab" aria-selected={tab === 'requests'} type="button" onClick={() => setTab('requests')}>
            <ClipboardList size={14} /> Borrow requests {pendingCount > 0 && <span className="faculty-status is-warning">{pendingCount}</span>}
          </button>
        </div>
      )}

      {(availabilityOnly || (!requestsOnly && tab === 'equipment')) && (
        <>
          <div className="faculty-metric-grid faculty-borrow-summary">
            <FacultyMetric label="Available" value={loading ? '—' : availableCount} icon={<PackageCheck size={17} />} />
            <FacultyMetric label="Unavailable" value={loading ? '—' : unavailableCount} icon={<HandHelping size={17} />} />
            <FacultyMetric label="My pending requests" value={loading ? '—' : pendingCount} icon={<Clock3 size={17} />} />
          </div>
          <FacultyCard
            bodyClassName="faculty-card-body faculty-borrow-inventory-body"
            title="Equipment information"
            actions={!availabilityOnly && <a className="faculty-button" href="/faculty-borrow-equipment?view=availability">View availability</a>}
          >
            <div className="faculty-filter-row faculty-borrow-filters">
              <div className="faculty-search-wrap">
                <Search size={15} aria-hidden="true" />
                <input className="faculty-search-input" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setEquipmentPage(1) }} placeholder="Search or scan equipment ID…" aria-label="Search equipment" />
              </div>
              <label className="faculty-field">
                <span>Category</span>
                <select value={category} onChange={(event) => { setCategory(event.target.value); setEquipmentPage(1) }}>
                  <option value="all">All categories</option>
                  {categories.map((item) => <option value={item} key={item}>{item}</option>)}
                </select>
              </label>
              <label className="faculty-field">
                <span>Availability</span>
                <select value={availabilityFilter} onChange={(event) => { setAvailabilityFilter(event.target.value); setEquipmentPage(1) }}>
                  <option value="all">All statuses</option>
                  <option value="available">Available</option>
                  <option value="unavailable">Unavailable</option>
                </select>
              </label>
            </div>
            <div className="faculty-borrow-table-summary">
              <span><strong>{visibleEquipment.length.toLocaleString()}</strong> equipment items</span>
              <span>{availabilityFilter === 'all' ? 'All availability statuses' : availabilityFilter === 'available' ? 'Available to request' : 'Currently unavailable'}</span>
            </div>
            {loading && <FacultyLoading label="Loading equipment availability…" />}
            {!loading && visibleEquipment.length === 0 && <FacultyEmpty>No equipment matches these filters.</FacultyEmpty>}
            {!loading && visibleEquipment.length > 0 && (
              <>
              <div className="faculty-table-wrap faculty-borrow-table-wrap">
                <table className="faculty-table faculty-borrow-table" aria-label="Equipment availability">
                  <thead><tr><th>Equipment</th><th>Location</th><th>Status</th><th>Borrowed</th><th>Action</th></tr></thead>
                  <tbody>
                    {pageEquipment.map((item) => (
                      <tr key={String(item.databaseId || item.equipmentId)}>
                        <td><strong>{facultyText(item.name, 'Equipment')}</strong><small>{facultyText(item.equipmentId)} · {facultyText(item.category)}</small></td>
                        <td>{facultyText(item.laboratoryRoom, 'Location not listed')}</td>
                        <td><FacultyStatus value={item.availability || item.status} />{item.availabilityReason && <small>{item.availabilityReason}</small>}</td>
                        <td>{Number(item.timesBorrowed) || 0} {Number(item.timesBorrowed) === 1 ? 'time' : 'times'}</td>
                        <td><button className="faculty-button faculty-button-primary" type="button" onClick={() => openRequest(item)} disabled={!isAvailable(item)}>Request</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="faculty-pagination faculty-borrow-pagination">
                <div className="faculty-borrow-pagination-info">
                  <span>Showing <strong>{(currentEquipmentPage - 1) * equipmentPageSize + 1}–{Math.min(currentEquipmentPage * equipmentPageSize, visibleEquipment.length)}</strong> of <strong>{visibleEquipment.length.toLocaleString()}</strong> items</span>
                  <label>Rows
                    <select aria-label="Rows per page" value={equipmentPageSize} onChange={(event) => { setEquipmentPageSize(Number(event.target.value)); setEquipmentPage(1) }}>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                  </label>
                </div>
                <nav className="faculty-borrow-pagination-controls" aria-label="Equipment table pages">
                  <button className="faculty-button" type="button" aria-label="Previous equipment page" onClick={() => setEquipmentPage(Math.max(1, currentEquipmentPage - 1))} disabled={currentEquipmentPage <= 1}><ChevronLeft size={15} /><span>Previous</span></button>
                  <div className="faculty-borrow-page-numbers">
                    {equipmentPageNumbers.map((pageNumber, index) => pageNumber === 'ellipsis'
                      ? <span className="faculty-borrow-page-ellipsis" key={`ellipsis-${index}`} aria-hidden="true">…</span>
                      : <button
                        className={`faculty-borrow-page-number${pageNumber === currentEquipmentPage ? ' is-active' : ''}`}
                        key={pageNumber}
                        type="button"
                        aria-label={`Go to equipment page ${pageNumber}`}
                        aria-current={pageNumber === currentEquipmentPage ? 'page' : undefined}
                        onClick={() => setEquipmentPage(pageNumber)}
                      >{pageNumber}</button>)}
                  </div>
                  <button className="faculty-button" type="button" aria-label="Next equipment page" onClick={() => setEquipmentPage(Math.min(equipmentPages, currentEquipmentPage + 1))} disabled={currentEquipmentPage >= equipmentPages}><span>Next</span><ChevronRight size={15} /></button>
                </nav>
              </footer>
              </>
            )}
          </FacultyCard>
        </>
      )}

      {(!availabilityOnly && (requestsOnly || tab === 'requests')) && (
        <FacultyCard title="Borrow requests">
          <div className="faculty-filter-row">
            <div className="faculty-search-wrap">
              <Search size={15} aria-hidden="true" />
              <input className="faculty-search-input" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setRequestPage(1) }} placeholder="Search item or requester…" aria-label="Search borrow requests" />
            </div>
            <label className="faculty-field">
              <span>Request list</span>
              <select value={requestFilter} onChange={(event) => { setRequestFilter(event.target.value as 'mine' | 'review' | 'all'); setRequestPage(1) }}>
                <option value="mine">My requests ({borrowRecords.filter((record) => record.isMyRequest).length})</option>
                <option value="review">Needs my review ({borrowRecords.filter((record) => record.canApprove).length})</option>
                <option value="all">All requests ({borrowRecords.length})</option>
              </select>
            </label>
            <label className="faculty-field">
              <span>Status</span>
              <select value={requestStatus} onChange={(event) => { setRequestStatus(event.target.value); setRequestPage(1) }}>
                <option value="all">All statuses</option>
                {['pending', 'approved', 'borrowed', 'returned', 'rejected', 'cancelled'].map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
              </select>
            </label>
          </div>
          {loading && <FacultyLoading label="Loading borrow requests…" />}
          {!loading && pageRequests.length === 0 && <FacultyEmpty>No borrow requests match these filters.</FacultyEmpty>}
          {!loading && pageRequests.length > 0 && (
            <>
              <div className="faculty-table-wrap">
                <table className="faculty-table">
                  <thead><tr><th>Equipment / requester</th><th>Laboratory</th><th>Requested</th><th>Return date</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {pageRequests.map((record) => {
                      const id = String(record.id || '')
                      return (
                        <tr key={id}>
                          <td>
                            <strong>{facultyText(record.equipmentName, 'Equipment')}</strong>
                            <small>{facultyText(record.equipmentId)}{!record.isMyRequest && record.borrowerName ? ` · ${record.borrowerName}` : ''}</small>
                          </td>
                          <td>{facultyText(record.laboratoryRoom, '—')}</td>
                          <td>{formatDateTime(record.borrowDate, record.borrowStartTime)}</td>
                          <td>{record.expectedReturnDate ? formatDateTime(record.expectedReturnDate, record.expectedReturnTime) : 'Not set'}</td>
                          <td><FacultyStatus value={record.status} /></td>
                          <td>
                            <div className="faculty-inline-actions">
                              <button className="faculty-button" type="button" onClick={() => setSelectedRecord(record)} aria-label={`View ${facultyText(record.equipmentName, 'request')}`}><Eye size={14} /> View</button>
                              {record.canApprove && <button className="faculty-button faculty-button-primary" type="button" disabled={busyId === id} onClick={() => void updateRequest(record, 'approve')}><Check size={14} /> Approve</button>}
                              {record.canApprove && <button className="faculty-button" type="button" disabled={busyId === id} onClick={() => void updateRequest(record, 'reject')}>Reject</button>}
                              {record.isMyRequest && facultyText(record.status).toLowerCase() === 'pending' && <button className="faculty-button" type="button" disabled={busyId === id} onClick={() => void updateRequest(record, 'cancel')}>Cancel</button>}
                              {record.canRequestReturn && <button className="faculty-button" type="button" disabled={busyId === id || Boolean(record.returnRequestedAt)} onClick={() => void updateRequest(record, 'return')}>Request return</button>}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <footer className="faculty-pagination">
                <span>Showing {(currentRequestPage - 1) * requestPageSize + 1}–{Math.min(currentRequestPage * requestPageSize, filteredRequests.length)} of {filteredRequests.length} requests</span>
                <div className="faculty-inline-actions">
                  <button className="faculty-button" type="button" onClick={() => setRequestPage((value) => Math.max(1, value - 1))} disabled={currentRequestPage <= 1}><ChevronLeft size={14} /> Previous</button>
                  <span>Page {currentRequestPage} of {requestPages}</span>
                  <button className="faculty-button" type="button" onClick={() => setRequestPage((value) => Math.min(requestPages, value + 1))} disabled={currentRequestPage >= requestPages}>Next <ChevronRight size={14} /></button>
                </div>
              </footer>
            </>
          )}
        </FacultyCard>
      )}

      {requestItem && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setRequestItem(null) }}>
          <form className="faculty-modal" onSubmit={(event) => void submitRequest(event)} role="dialog" aria-modal="true" aria-labelledby="faculty-borrow-title">
            <header className="faculty-modal-header">
              <div><span className="admin-section-kicker">New request</span><h3 id="faculty-borrow-title">Borrow {facultyText(requestItem.name, 'equipment')}</h3></div>
              <button className="faculty-button" type="button" aria-label="Close borrow request" onClick={() => setRequestItem(null)} disabled={submitting}><X size={15} /></button>
            </header>
            <div className="faculty-modal-body">
              <p>{facultyText(requestItem.equipmentId)} · {facultyText(requestItem.laboratoryRoom, 'Location not listed')}</p>
              {error && <FacultyAlert>{error}</FacultyAlert>}
              <label className="faculty-field">Purpose / reason
                <textarea value={requestPurpose} onChange={(event) => setRequestPurpose(event.target.value)} maxLength={1000} required placeholder="Describe how you will use the equipment." />
              </label>
              {/\bchair/i.test(`${requestItem.name} ${requestItem.category}`) && (
                <label className="faculty-field">Quantity
                  <input type="number" min={1} value={requestQuantity} onChange={(event) => setRequestQuantity(Math.max(1, Number(event.target.value) || 1))} required />
                </label>
              )}
              <p className="text-xs text-[var(--admin-muted)]">Your campus and account details will be attached automatically. A staff member may need to approve this request.</p>
            </div>
            <footer className="faculty-modal-footer">
              <button className="faculty-button" type="button" onClick={() => setRequestItem(null)} disabled={submitting}>Cancel</button>
              <button className="faculty-button faculty-button-primary" type="submit" disabled={submitting}>{submitting ? 'Submitting…' : 'Submit request'}</button>
            </footer>
          </form>
        </div>
      )}

      {rejectRecord && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyId) setRejectRecord(null) }}>
          <form className="faculty-modal" onSubmit={(event) => void submitRejection(event)} role="dialog" aria-modal="true" aria-labelledby="faculty-reject-title">
            <header className="faculty-modal-header"><div><span className="admin-section-kicker">Borrow review</span><h3 id="faculty-reject-title">Reject request</h3></div><button className="faculty-button" type="button" onClick={() => setRejectRecord(null)} disabled={Boolean(busyId)}><X size={15} /></button></header>
            <div className="faculty-modal-body">
              <p><strong>{facultyText(rejectRecord.equipmentName, 'Equipment')}</strong> requested by {facultyText(rejectRecord.borrowerName, 'borrower')}.</p>
              {error && <FacultyAlert>{error}</FacultyAlert>}
              <label className="faculty-field">Reason
                <textarea value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} required maxLength={500} placeholder="Explain why this request cannot be approved." />
              </label>
            </div>
            <footer className="faculty-modal-footer"><button className="faculty-button" type="button" onClick={() => setRejectRecord(null)} disabled={Boolean(busyId)}>Cancel</button><button className="faculty-button faculty-button-primary" type="submit" disabled={Boolean(busyId) || !rejectReason.trim()}>{busyId ? 'Saving…' : 'Reject request'}</button></footer>
          </form>
        </div>
      )}

      {selectedRecord && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRecord(null) }}>
          <section className="faculty-modal" role="dialog" aria-modal="true" aria-labelledby="faculty-request-detail-title">
            <header className="faculty-modal-header"><div><span className="admin-section-kicker">Borrow request</span><h3 id="faculty-request-detail-title">{facultyText(selectedRecord.equipmentName, 'Equipment request')}</h3></div><button className="faculty-button" type="button" aria-label="Close request details" onClick={() => setSelectedRecord(null)}><X size={15} /></button></header>
            <div className="faculty-modal-body">
              <p><strong>Equipment ID:</strong> {facultyText(selectedRecord.equipmentId, '—')}</p>
              <p><strong>Requested by:</strong> {facultyText(selectedRecord.borrowerName, '—')} · {facultyText(selectedRecord.borrowerType, 'Faculty')}</p>
              <p><strong>Purpose:</strong> {facultyText(selectedRecord.purpose, 'Not provided')}</p>
              <p><strong>Borrowed:</strong> {formatDateTime(selectedRecord.borrowDate, selectedRecord.borrowStartTime)}</p>
              <p><strong>Expected return:</strong> {selectedRecord.expectedReturnDate ? formatDateTime(selectedRecord.expectedReturnDate, selectedRecord.expectedReturnTime) : 'Not set'}</p>
              <p><strong>Status:</strong> <FacultyStatus value={selectedRecord.status} /></p>
              {selectedRecord.rejectionReason && <p><strong>Decision note:</strong> {facultyText(selectedRecord.rejectionReason)}</p>}
              {selectedRecord.returnRequestedAt && <p><strong>Return requested:</strong> {formatFacultyDate(selectedRecord.returnRequestedAt)}</p>}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

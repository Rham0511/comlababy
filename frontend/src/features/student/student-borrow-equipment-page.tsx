import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowDownUp, Check, PackagePlus, Search, Trash2 } from 'lucide-react'
import {
  requestStudentJson,
  studentBorrowStatus,
  studentErrorMessage,
  studentEquipmentId,
  studentEquipmentName,
  studentField,
  studentFormatDate,
  studentIsAvailableEquipment,
  studentRecords,
  studentText,
  type StudentRecord,
} from './student-api'
import { StudentEmpty, StudentLoading, StudentNotice, StudentPanel, StudentPageHeading, StudentStatus } from './student-ui'
import type { StudentBorrowTab } from './student-workspace-routes'

const pageSize = 10

function isChair(record: StudentRecord) {
  return /\bchairs?\b/i.test(`${studentText(record.category)} ${studentEquipmentName(record)}`)
}

function getBorrowError(record: StudentRecord) {
  if (record.nonBorrowable === true) return 'This equipment cannot be borrowed.'
  if (record.hasActiveBorrowRecord === true) {
    const activeStatus = studentText(record.activeBorrowStatus).toLocaleLowerCase()
    return activeStatus ? `Already has an active ${activeStatus} request.` : 'Already borrowed or reserved.'
  }
  const count = Number(studentField(record, 'chairPoolAvailableCount', 'availableQuantity', 'quantity') ?? 0)
  if (count < 1) return 'No inventory is available.'
  if (!studentText(studentField(record, 'accountableFacultyUserId', 'accountableFacultyName'))) {
    return 'No accountable faculty member is assigned.'
  }
  const status = studentText(record.status, 'Serviceable')
  if (!studentIsAvailableEquipment(record)) return `Currently ${status.toLocaleLowerCase()} and unavailable.`
  return ''
}

function isPending(status: string) {
  return ['pending', 'pending approval'].includes(status.toLocaleLowerCase())
}

function isBorrowed(status: string) {
  return ['borrowed', 'overdue'].includes(status.toLocaleLowerCase())
}

export default function StudentBorrowEquipmentPage({
  initialTab = 'borrow',
  initialEquipmentId = '',
}: {
  initialTab?: StudentBorrowTab
  initialEquipmentId?: string
}) {
  const [tab, setTab] = useState<StudentBorrowTab>(initialTab)
  const [equipment, setEquipment] = useState<StudentRecord[]>([])
  const [requests, setRequests] = useState<StudentRecord[]>([])
  const [query, setQuery] = useState('')
  const [requestQuery, setRequestQuery] = useState('')
  const [requestStatus, setRequestStatus] = useState('all')
  const [selectedIds, setSelectedIds] = useState<string[]>(() => initialEquipmentId ? [initialEquipmentId] : [])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [purpose, setPurpose] = useState('')
  const [inventoryLoading, setInventoryLoading] = useState(true)
  const [requestsLoading, setRequestsLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [busyRequest, setBusyRequest] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [equipmentPage, setEquipmentPage] = useState(1)
  const [page, setPage] = useState(1)

  const loadEquipment = useCallback(async () => {
    try {
      const payload = await requestStudentJson<unknown>('/api/student/equipment')
      if (!Array.isArray(payload)) throw new Error('The equipment service returned an unexpected response.')
      setEquipment(studentRecords(payload))
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to load equipment inventory.'))
    } finally {
      setInventoryLoading(false)
    }
  }, [])

  const loadRequests = useCallback(async () => {
    try {
      const payload = await requestStudentJson<unknown>('/api/borrow-records')
      setRequests(studentRecords(payload))
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to load your borrow requests.'))
    } finally {
      setRequestsLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([loadEquipment(), loadRequests()])
    const refresh = () => {
      setInventoryLoading(true)
      setRequestsLoading(true)
      setError('')
      setMessage('')
      void Promise.all([loadEquipment(), loadRequests()])
    }
    window.addEventListener('comlab:student-refresh', refresh)
    return () => window.removeEventListener('comlab:student-refresh', refresh)
  }, [loadEquipment, loadRequests])

  useEffect(() => {
    if (!initialEquipmentId || inventoryLoading || !equipment.length) return
    const match = equipment.find((item) => studentEquipmentId(item).toLocaleLowerCase() === initialEquipmentId.toLocaleLowerCase())
    if (match && studentIsAvailableEquipment(match)) {
      const id = studentEquipmentId(match)
      setQuantities((current) => ({ ...current, [id]: current[id] || 1 }))
      setMessage(`${studentEquipmentName(match)} was added from the QR scan.`)
    } else if (match) {
      setError(getBorrowError(match) || 'This equipment is not available to borrow.')
    } else {
      setError('The scanned equipment was not found in your campus inventory.')
    }
  }, [equipment, initialEquipmentId, inventoryLoading])

  useEffect(() => {
    if (!initialEquipmentId) return
    const url = new URL(window.location.href)
    url.searchParams.delete('equipmentId')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [initialEquipmentId])

  const availableEquipment = useMemo(() => equipment.filter(studentIsAvailableEquipment), [equipment])
  const filteredEquipment = useMemo(() => availableEquipment.filter((item) => {
    const term = query.trim().toLocaleLowerCase()
    return !term || [
      studentEquipmentId(item),
      studentEquipmentName(item),
      studentText(item.category),
      studentText(item.laboratoryRoom),
    ].some((value) => value.toLocaleLowerCase().includes(term))
  }), [availableEquipment, query])
  const equipmentPageCount = Math.max(1, Math.ceil(filteredEquipment.length / pageSize))
  const visibleEquipmentPage = Math.min(equipmentPage, equipmentPageCount)
  const pageEquipment = filteredEquipment.slice((visibleEquipmentPage - 1) * pageSize, visibleEquipmentPage * pageSize)
  const filteredRequests = useMemo(() => requests.filter((record) => {
    const status = studentBorrowStatus(record)
    const term = requestQuery.trim().toLocaleLowerCase()
    const matchesStatus = requestStatus === 'all' || status.toLocaleLowerCase() === requestStatus
    const matchesQuery = !term || [
      studentEquipmentName(record),
      studentEquipmentId(record),
      studentText(record.purpose),
    ].some((value) => value.toLocaleLowerCase().includes(term))
    return matchesStatus && matchesQuery
  }), [requests, requestQuery, requestStatus])
  const pageCount = Math.max(1, Math.ceil(filteredRequests.length / pageSize))
  const visibleRequestPage = Math.min(page, pageCount)
  const pageRequests = filteredRequests.slice((visibleRequestPage - 1) * pageSize, visibleRequestPage * pageSize)
  const selectedEquipment = equipment.filter((item) =>
    selectedIds.includes(studentEquipmentId(item)) && studentIsAvailableEquipment(item),
  )

  function changeTab(nextTab: StudentBorrowTab) {
    setTab(nextTab)
    const url = new URL(window.location.href)
    url.hash = nextTab === 'requests' ? 'borrow-requests' : 'borrow'
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  function selectEquipment(item: StudentRecord) {
    const id = studentEquipmentId(item)
    setSelectedIds((current) => current.includes(id) ? current : [...current, id])
    setQuantities((current) => ({ ...current, [id]: current[id] || 1 }))
    setMessage('')
  }

  function removeEquipment(id: string) {
    setSelectedIds((current) => current.filter((value) => value !== id))
    setQuantities((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!selectedEquipment.length) {
      setError('Add at least one available equipment item to your request.')
      return
    }
    const reason = purpose.trim()
    if (!reason) {
      setError('Enter the purpose of your borrow request.')
      return
    }
    if (reason.length > 1000) {
      setError('Purpose must be 1,000 characters or fewer.')
      return
    }
    for (const item of selectedEquipment) {
      const id = studentEquipmentId(item)
      const quantity = quantities[id] || 1
      const maximum = Number(studentField(item, 'chairPoolAvailableCount', 'availableQuantity', 'quantity') ?? 1)
      if (isChair(item) && (!Number.isInteger(quantity) || quantity < 1 || quantity > maximum)) {
        setError(`Enter a chair quantity from 1 to ${maximum} for ${studentEquipmentName(item)}.`)
        return
      }
    }

    setSubmitting(true)
    const successes: string[] = []
    const failures: string[] = []
    for (const item of selectedEquipment) {
      const id = studentEquipmentId(item)
      try {
        await requestStudentJson('/api/borrow-records', {
          method: 'POST',
          body: JSON.stringify({
            equipmentId: id,
            purpose: reason,
            ...(isChair(item) ? { quantity: quantities[id] || 1 } : {}),
          }),
        })
        successes.push(id)
      } catch (requestError) {
        failures.push(`${id}: ${studentErrorMessage(requestError, 'Request failed.')}`)
      }
    }
    setSelectedIds((current) => current.filter((id) => !successes.includes(id)))
    if (successes.length) {
      setPurpose('')
      setMessage(`${successes.length} borrow request${successes.length === 1 ? '' : 's'} submitted for approval.`)
      await Promise.all([loadRequests(), loadEquipment()])
    }
    if (failures.length) setError(`Some requests were not submitted: ${failures.join(' · ')}`)
    setSubmitting(false)
  }

  async function updateRequest(record: StudentRecord, action: 'cancel' | 'request-return') {
    const id = studentText(record.id)
    if (!id) return
    const prompt = action === 'cancel'
      ? 'Cancel this borrow request?'
      : 'Send a return request to the responsible staff?'
    if (!window.confirm(prompt)) return
    setBusyRequest(id)
    setError('')
    setMessage('')
    try {
      const suffix = action === 'cancel' ? 'cancel' : 'request-return'
      const result = await requestStudentJson<{ message?: string }>(`/api/borrow-records/${encodeURIComponent(id)}/${suffix}`, {
        method: 'PUT',
        body: JSON.stringify({ remarks: '' }),
      })
      setMessage(result.message || (action === 'cancel' ? 'Borrow request cancelled.' : 'Return request submitted.'))
      await Promise.all([loadRequests(), loadEquipment()])
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to update this borrow request.'))
    } finally {
      setBusyRequest('')
    }
  }

  return (
    <div className="student-workspace">
      <StudentPageHeading
        eyebrow="Equipment lending"
        title="Borrow equipment"
      />
      <div aria-label="Borrow equipment sections" className="student-tabs is-compact" role="tablist">
        <button aria-selected={tab === 'borrow'} className={tab === 'borrow' ? 'is-active' : ''} onClick={() => changeTab('borrow')} role="tab" type="button"><PackagePlus size={16} /> Borrow</button>
        <button aria-selected={tab === 'requests'} className={tab === 'requests' ? 'is-active' : ''} onClick={() => changeTab('requests')} role="tab" type="button"><ArrowDownUp size={16} /> My requests <span>{requests.length}</span></button>
      </div>
      {error && <StudentNotice tone="error">{error}</StudentNotice>}
      {message && <StudentNotice tone="success">{message}</StudentNotice>}
      {tab === 'borrow' ? (
        <div className={`student-borrow-layout${selectedEquipment.length ? ' has-selection' : ''}`}>
          <StudentPanel
            description="Search your campus inventory and add available items."
            title="Available equipment"
          >
            <label className="student-search">
              <Search size={16} />
              <input onChange={(event) => { setEquipmentPage(1); setQuery(event.target.value) }} placeholder="Search by equipment name, ID, or lab" value={query} />
            </label>
            {inventoryLoading ? <StudentLoading label="Loading available equipment…" /> : filteredEquipment.length ? (
              <div className="student-table-wrap student-equipment-table">
                <table aria-label="Available equipment to borrow" className="student-table">
                  <thead><tr><th>Equipment</th><th>Location</th><th>Available</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {pageEquipment.map((item) => {
                      const id = studentEquipmentId(item)
                      const selected = selectedIds.includes(id)
                      const available = Number(studentField(item, 'chairPoolAvailableCount', 'availableQuantity', 'quantity') ?? 0)
                      return (
                        <tr className={selected ? 'is-selected' : ''} key={id}>
                          <td><strong>{studentEquipmentName(item)}</strong><small>{id} · {studentText(item.category, 'Equipment')}</small></td>
                          <td>{studentText(item.laboratoryRoom, 'Lab not specified')}</td>
                          <td><span className="student-equipment-quantity">{available}</span></td>
                          <td><StudentStatus value={studentText(item.status, 'Available')} /></td>
                          <td><button className={`student-button ${selected ? 'is-secondary' : 'is-primary'} is-compact`} disabled={selected} onClick={() => selectEquipment(item)} type="button">
                            {selected ? <><Check size={14} /> Added</> : <><PackagePlus size={14} /> Add to request</>}
                          </button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <StudentEmpty title={query ? 'No matching equipment' : 'No available equipment'} description={query ? 'Try another equipment name or ID.' : 'There are no borrowable items in your campus inventory right now.'} />
            )}
            {!inventoryLoading && (
              <div className="student-pagination">
                <span>{filteredEquipment.length ? `Showing ${(visibleEquipmentPage - 1) * pageSize + 1}–${Math.min(visibleEquipmentPage * pageSize, filteredEquipment.length)} of ${filteredEquipment.length} items` : 'No equipment to display'}</span>
                <div>
                  <button disabled={visibleEquipmentPage <= 1} onClick={() => setEquipmentPage((current) => Math.max(1, current - 1))} type="button">Previous</button>
                  <span>Page {visibleEquipmentPage} of {equipmentPageCount}</span>
                  <button disabled={visibleEquipmentPage >= equipmentPageCount} onClick={() => setEquipmentPage((current) => Math.min(equipmentPageCount, current + 1))} type="button">Next</button>
                </div>
              </div>
            )}
          </StudentPanel>
          {selectedEquipment.length > 0 && (
            <StudentPanel description="Requests are sent to the accountable faculty member for approval." title="Request details">
              <form className="student-form" onSubmit={(event) => void submitRequest(event)}>
                <div className="student-selected-list">
                  {selectedEquipment.map((item) => {
                    const id = studentEquipmentId(item)
                    const max = Number(studentField(item, 'chairPoolAvailableCount', 'availableQuantity', 'quantity') ?? 1)
                    return (
                      <div className="student-selected-item" key={id}>
                        <div><strong>{studentEquipmentName(item)}</strong><small>{id} · {studentText(item.laboratoryRoom, 'Lab not specified')}</small></div>
                        {isChair(item) && <label className="student-quantity-field"><span>Qty</span><input aria-label={`Quantity for ${studentEquipmentName(item)}`} max={max} min={1} onChange={(event) => setQuantities((current) => ({ ...current, [id]: Number(event.target.value) }))} type="number" value={quantities[id] || 1} /></label>}
                        <button aria-label={`Remove ${studentEquipmentName(item)}`} className="student-icon-button is-danger" onClick={() => removeEquipment(id)} type="button"><Trash2 size={15} /></button>
                      </div>
                    )
                  })}
                </div>
                <label className="student-field">
                  <span>Purpose / reason <b aria-hidden="true">*</b></span>
                  <textarea maxLength={1000} onChange={(event) => setPurpose(event.target.value)} placeholder="Describe how you will use the equipment." required rows={4} value={purpose} />
                  <small>{purpose.length}/1,000 characters</small>
                </label>
                <button className="student-button is-primary student-submit-button" disabled={submitting} type="submit">{submitting ? 'Submitting…' : 'Submit request'}</button>
              </form>
            </StudentPanel>
          )}
        </div>
      ) : (
        <>
          <StudentPanel
            action={<button className="student-button is-secondary" disabled={requestsLoading} onClick={() => void loadRequests()} type="button">Refresh requests</button>}
            description="Review current and previous equipment requests."
            title="My borrow requests"
          >
          <div className="student-toolbar">
            <label className="student-search"><Search size={16} /><input onChange={(event) => { setPage(1); setRequestQuery(event.target.value) }} placeholder="Search equipment or ID" value={requestQuery} /></label>
            <label className="student-filter"><span>Status</span><select onChange={(event) => { setPage(1); setRequestStatus(event.target.value) }} value={requestStatus}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="borrowed">Borrowed</option><option value="overdue">Overdue</option><option value="returned">Returned</option><option value="rejected">Rejected</option></select></label>
          </div>
          {requestsLoading ? <StudentLoading label="Loading your borrow requests…" /> : pageRequests.length ? (
            <div className="student-table-wrap student-borrow-requests-table">
              <table aria-label="Your equipment borrowing requests" className="student-table">
                <thead><tr><th>Equipment</th><th>Borrow date</th><th>Status</th><th>Purpose</th><th>Actions</th></tr></thead>
                <tbody>
                  {pageRequests.map((record) => {
                    const status = studentBorrowStatus(record)
                    const id = studentText(record.id)
                    return (
                      <tr key={id || `${studentEquipmentId(record)}-${studentText(record.created_at)}`}>
                        <td><strong>{studentEquipmentName(record)}</strong><small>{studentEquipmentId(record)}</small></td>
                        <td>{studentFormatDate(studentField(record, 'borrowDate', 'created_at', 'createdAt'))}</td>
                        <td><StudentStatus value={status} /></td>
                        <td className="student-cell-wrap">{studentText(record.purpose, '—')}</td>
                        <td>
                          <div className="student-row-actions">
                            {isPending(status) && <button className="student-button is-danger is-compact" disabled={busyRequest === id} onClick={() => void updateRequest(record, 'cancel')} type="button">{busyRequest === id ? 'Updating…' : 'Cancel'}</button>}
                            {isBorrowed(status) && <button className="student-button is-secondary is-compact" disabled={busyRequest === id || Boolean(record.returnRequestedAt)} onClick={() => void updateRequest(record, 'request-return')} type="button">{record.returnRequestedAt ? 'Return requested' : busyRequest === id ? 'Updating…' : 'Request return'}</button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <StudentEmpty title={requestQuery || requestStatus !== 'all' ? 'No requests match these filters' : 'No borrow requests yet'} description="Equipment requests you submit will appear here." />
          )}
          <div className="student-pagination">
            <span>{filteredRequests.length ? `Showing ${(visibleRequestPage - 1) * pageSize + 1}–${Math.min(visibleRequestPage * pageSize, filteredRequests.length)} of ${filteredRequests.length}` : 'No requests to display'}</span>
            <div><button disabled={visibleRequestPage <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous</button><span>Page {visibleRequestPage} of {pageCount}</span><button disabled={visibleRequestPage >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button">Next</button></div>
          </div>
          </StudentPanel>
        </>
      )}
    </div>
  )
}

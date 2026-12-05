import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, ClipboardList, MapPin, MoreVertical, Search, X } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyPageHeader, FacultyStatus } from './faculty-ui'
import { facultyText, formatFacultyDate, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type AssignedEquipment = Record<string, unknown> & {
  id?: number | string
  assignmentId?: number | string
  equipmentId?: string
  name?: string
  category?: string
  serialNumber?: string
  laboratoryRoom?: string
  location?: string
  status?: string
  condition?: string
  assignedAt?: string
  assignedBy?: string
  campus?: string
}

function parseAssignments(payload: unknown) {
  if (!isFacultyRecord(payload) || !Array.isArray(payload.assignments)) return []
  return payload.assignments.filter(isFacultyRecord) as AssignedEquipment[]
}

export default function FacultyMrItemsPage() {
  const [items, setItems] = useState<AssignedEquipment[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedItem, setSelectedItem] = useState<AssignedEquipment | null>(null)
  const [missingItem, setMissingItem] = useState<AssignedEquipment | null>(null)
  const [missingReason, setMissingReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const pageSize = 8

  useEffect(() => {
    let active = true
    void requestFacultyJson<unknown>('/api/faculty/assigned-equipment')
      .then((payload) => { if (active) setItems(parseAssignments(payload)) })
      .catch((loadError: unknown) => { if (active) setError(getFacultyErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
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

  const categories = useMemo(() => [...new Set(items.map((item) => facultyText(item.category)).filter(Boolean))].sort(), [items])
  const filteredItems = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false
      return !term || [
        item.name, item.equipmentId, item.serialNumber, item.laboratoryRoom, item.location, item.category, item.status,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    })
  }, [category, items, search])
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function refresh() {
    setLoading(true)
    setError('')
    setRefreshVersion((version) => version + 1)
  }

  async function reportMissing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!missingItem || !missingReason.trim()) return
    setSubmitting(true)
    setError('')
    try {
      const equipmentIdentifier = String(missingItem.equipmentId || missingItem.id || '')
      await requestFacultyJson(`/api/equipment/${encodeURIComponent(equipmentIdentifier)}/report-missing`, {
        method: 'POST',
        body: JSON.stringify({ reason: missingReason.trim() }),
      })
      setMissingItem(null)
      setMissingReason('')
      refresh()
    } catch (submitError) {
      setError(getFacultyErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="faculty-feature">
      <FacultyPageHeader
        eyebrow="Equipment accountability"
        title="My MR items"
        actions={<a className="faculty-button" href="/faculty-audit-history?view=assignments"><ClipboardList size={14} /> Assignment history</a>}
      />
      {error && <FacultyAlert>{error}</FacultyAlert>}
      <FacultyCard title={`${filteredItems.length} assigned item${filteredItems.length === 1 ? '' : 's'}`} description="Search by item, serial number, or location.">
        <div className="faculty-filter-row">
          <div className="faculty-search-wrap">
            <Search size={15} aria-hidden="true" />
            <input className="faculty-search-input" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search item, serial, location…" aria-label="Search MR items" />
          </div>
          <label className="faculty-field">
            <span>Category</span>
            <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }}>
              <option value="all">All categories</option>
              {categories.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>
        </div>
        {loading && <FacultyLoading label="Loading your assigned items…" />}
        {!loading && filteredItems.length === 0 && <FacultyEmpty>{items.length ? 'No MR items match those filters.' : 'No equipment is currently assigned to you.'}</FacultyEmpty>}
        {!loading && filteredItems.length > 0 && (
          <>
            <div className="faculty-table-wrap">
              <table className="faculty-table">
                <thead><tr><th>Item</th><th>Serial no.</th><th>Location</th><th>Status</th><th>MR date</th><th>Issued by</th><th>Actions</th></tr></thead>
                <tbody>
                  {pageItems.map((item) => (
                    <tr key={String(item.assignmentId || item.id || item.equipmentId)}>
                      <td><strong>{facultyText(item.name, 'Equipment')}</strong><small>{facultyText(item.equipmentId)}</small></td>
                      <td>{facultyText(item.serialNumber, '—')}</td>
                      <td><span className="inline-flex items-start gap-1"><MapPin size={13} />{facultyText(item.laboratoryRoom || item.location, 'Location not listed')}</span></td>
                      <td><FacultyStatus value={item.status || 'Serviceable'} /><small>Condition: {facultyText(item.condition, 'Not listed')}</small></td>
                      <td>{formatFacultyDate(item.assignedAt)}</td>
                      <td>{facultyText(item.assignedBy, 'Supply Office')}</td>
                      <td>
                        <div className="faculty-inline-actions">
                          <button className="faculty-button" type="button" onClick={() => setSelectedItem(item)} aria-label={`Details for ${facultyText(item.name, 'equipment')}`}><MoreVertical size={15} /></button>
                          {facultyText(item.status).toLowerCase() !== 'missing' && (
                            <button className="faculty-button" type="button" onClick={() => { setMissingReason(''); setMissingItem(item) }}>Report missing</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="faculty-pagination">
              <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredItems.length)} of {filteredItems.length} MR items</span>
              <div className="faculty-inline-actions">
                <button className="faculty-button" type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1}><ChevronLeft size={14} /> Previous</button>
                <span>Page {currentPage} of {pageCount}</span>
                <button className="faculty-button" type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage >= pageCount}>Next <ChevronRight size={14} /></button>
              </div>
            </footer>
          </>
        )}
      </FacultyCard>

      {selectedItem && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedItem(null) }}>
          <section className="faculty-modal" role="dialog" aria-modal="true" aria-labelledby="faculty-mr-detail-title">
            <header className="faculty-modal-header">
              <div><span className="admin-section-kicker">Assigned equipment</span><h3 id="faculty-mr-detail-title">{facultyText(selectedItem.name, 'Equipment details')}</h3></div>
              <button className="faculty-button" type="button" aria-label="Close item details" onClick={() => setSelectedItem(null)}><X size={15} /></button>
            </header>
            <div className="faculty-modal-body">
              <p><strong>Equipment ID:</strong> {facultyText(selectedItem.equipmentId, '—')}</p>
              <p><strong>Serial number:</strong> {facultyText(selectedItem.serialNumber, '—')}</p>
              <p><strong>Category:</strong> {facultyText(selectedItem.category, '—')}</p>
              <p><strong>Location:</strong> {facultyText(selectedItem.laboratoryRoom || selectedItem.location, 'Not listed')}</p>
              <p><strong>Campus:</strong> {facultyText(selectedItem.campus, '—')}</p>
              <p><strong>Status:</strong> <FacultyStatus value={selectedItem.status || 'Serviceable'} /></p>
              <p><strong>Condition:</strong> {facultyText(selectedItem.condition, 'Not listed')}</p>
              <p><strong>Assigned:</strong> {formatFacultyDate(selectedItem.assignedAt)}</p>
            </div>
          </section>
        </div>
      )}

      {missingItem && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) setMissingItem(null) }}>
          <form className="faculty-modal" onSubmit={(event) => void reportMissing(event)} role="dialog" aria-modal="true" aria-labelledby="faculty-missing-title">
            <header className="faculty-modal-header">
              <div><span className="admin-section-kicker">Equipment accountability</span><h3 id="faculty-missing-title">Report item as missing</h3></div>
              <button className="faculty-button" type="button" aria-label="Close report dialog" onClick={() => setMissingItem(null)} disabled={submitting}><X size={15} /></button>
            </header>
            <div className="faculty-modal-body">
              <p><strong>{facultyText(missingItem.name, 'Equipment')}</strong> · {facultyText(missingItem.equipmentId)}</p>
              <label className="faculty-field">Reason or notes
                <textarea value={missingReason} onChange={(event) => setMissingReason(event.target.value)} maxLength={1000} required placeholder="Describe when and where the item was last seen." />
              </label>
              {error && <FacultyAlert>{error}</FacultyAlert>}
            </div>
            <footer className="faculty-modal-footer">
              <button className="faculty-button" type="button" onClick={() => setMissingItem(null)} disabled={submitting}>Cancel</button>
              <button className="faculty-button faculty-button-primary" type="submit" disabled={submitting || !missingReason.trim()}>{submitting ? 'Submitting…' : 'Submit report'}</button>
            </footer>
          </form>
        </div>
      )}
    </main>
  )
}

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { Archive, Check, ChevronLeft, ChevronRight, CircleAlert, Eye, LoaderCircle, RotateCcw, Search, Trash2, X } from 'lucide-react'
import './archived-records.css'

type ArchivedRecord = {
  id: string
  entityType: string
  entityId: string
  title: string
  details?: string
  archivedAt: string
}

type ArchivePayload = { success?: boolean; records?: ArchivedRecord[]; error?: string; restoredIds?: string[]; failures?: { id: string; error: string }[] }

const typeLabels: Record<string, string> = {
  equipment: 'Equipment',
  'equipment-category': 'Equipment category',
  'computer-lab': 'Computer lab',
  'pc-set': 'PC set',
  'laboratory-schedule': 'Laboratory schedule',
  'maintenance-report': 'Issue report',
  'equipment-audit-log': 'Equipment audit activity',
  'technician-report': 'Technician report',
  'borrow-record': 'Borrow request',
  'borrow-request': 'Borrow request',
  'faculty-account': 'Faculty account',
}

function formatArchivedAt(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function recordError(payload: ArchivePayload, fallback: string) {
  return payload.error || fallback
}

export default function ArchivedRecordsPage() {
  const [records, setRecords] = useState<ArchivedRecord[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('search') || '')
  const [page, setPage] = useState(1)
  const pageSize = 5
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [details, setDetails] = useState<ArchivedRecord | null>(null)

  const fetchRecords = useCallback(async () => {
    const response = await fetch('/api/archived-records', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
    const payload = await response.json().catch(() => ({})) as ArchivePayload
    if (!response.ok || !payload.success) throw new Error(recordError(payload, 'Unable to load archived records.'))
    return Array.isArray(payload.records) ? payload.records : []
  }, [])

  const loadRecords = useCallback(async () => {
    try {
      setRecords(await fetchRecords())
      setSelected(new Set())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load archived records.')
      setRecords([])
    } finally { setLoading(false) }
  }, [fetchRecords])

  const refreshRecords = useCallback(async () => {
    setLoading(true)
    setError('')
    await loadRecords()
  }, [loadRecords])

  useEffect(() => {
    let active = true
    void fetchRecords()
      .then((loadedRecords) => {
        if (active) {
          setRecords(loadedRecords)
          setSelected(new Set())
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load archived records.')
          setRecords([])
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchRecords])
  useEffect(() => {
    const handleWorkspaceRefresh = () => void refreshRecords()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refreshRecords])

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return records.filter((record) => !term || `${record.title} ${record.entityType} ${record.entityId} ${record.details || ''}`.toLocaleLowerCase().includes(term))
  }, [records, query])
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const pageIds = pageRows.map((record) => record.id)
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length

  function changeSearch(value: string) { setQuery(value); setPage(1) }
  function toggleSelection(id: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function selectVisible(event: ChangeEvent<HTMLInputElement>) {
    setSelected((current) => {
      const next = new Set(current)
      pageIds.forEach((id) => event.target.checked ? next.add(id) : next.delete(id))
      return next
    })
  }

  async function restoreOne(record: ArchivedRecord) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/archive/${encodeURIComponent(record.id)}/restore`, { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' } })
      const payload = await response.json().catch(() => ({})) as ArchivePayload
      if (!response.ok || !payload.success) throw new Error(recordError(payload, 'Unable to restore record.'))
      setNotice(`${record.title} was restored.`)
      await refreshRecords()
    } catch (restoreError) { setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore record.') }
    finally { setBusy(false) }
  }

  async function restoreSelected() {
    const ids = [...selected]
    if (!ids.length) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/archived-records/restore-by-id', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      })
      const payload = await response.json().catch(() => ({})) as ArchivePayload
      if (!response.ok || !payload.success) throw new Error(recordError(payload, 'Unable to restore selected records.'))
      const restored = Array.isArray(payload.restoredIds) ? payload.restoredIds.length : 0
      setNotice(`${restored} record${restored === 1 ? '' : 's'} restored${payload.failures?.length ? `; ${payload.failures.length} could not be restored` : ''}.`)
      if (payload.failures?.length) setError(payload.failures.map((failure) => `${failure.id}: ${failure.error}`).join(' · '))
      await refreshRecords()
    } catch (restoreError) { setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore selected records.') }
    finally { setBusy(false) }
  }

  async function permanentlyDelete(record: ArchivedRecord) {
    const confirmed = window.confirm(`Permanently delete ${record.title}? This cannot be undone.`)
    if (!confirmed) return
    const typed = window.prompt(`To permanently delete this record, type DELETE.`)
    if (typed !== 'DELETE') {
      if (typed !== null) setNotice('Permanent deletion was cancelled because the confirmation did not match.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/archive/${encodeURIComponent(record.id)}`, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' } })
      const payload = await response.json().catch(() => ({})) as ArchivePayload
      if (!response.ok || !payload.success) throw new Error(recordError(payload, 'Unable to permanently delete record.'))
      setNotice(`${record.title} was permanently deleted.`)
      await refreshRecords()
    } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : 'Unable to permanently delete record.') }
    finally { setBusy(false) }
  }

  return (
    <main className="archived-records-feature">
      <header className="arf-header"><div><span className="arf-eyebrow">Record management</span><h1>Archived Records</h1><p>Review archived items, inspect their details, and restore them when needed.</p></div><span className="arf-header-icon"><Archive size={20} /></span></header>
      <section className="arf-panel" aria-label="Archived records">
        <div className="arf-toolbar">
          <div className="arf-result-copy"><strong>Archived items</strong><span>{loading ? 'Loading records…' : `${filtered.length}${query ? ` of ${records.length}` : ''} archived record${filtered.length === 1 ? '' : 's'}`}</span></div>
          <label className="arf-search"><Search size={16} /><input type="search" value={query} onChange={(event) => changeSearch(event.target.value)} placeholder="Search records…" aria-label="Search archived records" /></label>
          <div className="arf-actions"><button type="button" className="arf-button arf-button-soft" onClick={() => void refreshRecords()} disabled={loading || busy}><RotateCcw size={15} /> Refresh</button><button type="button" className="arf-button arf-button-primary" onClick={() => void restoreSelected()} disabled={!selected.size || busy}><RotateCcw size={15} /> Restore selected ({selected.size})</button></div>
        </div>
        {error && <p className="arf-alert arf-alert-error" role="alert"><CircleAlert size={16} />{error}</p>}
        {notice && <p className="arf-alert arf-alert-success" role="status"><Check size={16} />{notice}</p>}
        <div className="arf-table-scroll">
          <table className="arf-table">
            <thead><tr><th><input type="checkbox" aria-label="Select records on this page" checked={pageIds.length > 0 && selectedOnPage === pageIds.length} ref={(input) => { if (input) input.indeterminate = selectedOnPage > 0 && selectedOnPage < pageIds.length }} onChange={selectVisible} disabled={!pageIds.length || busy} /></th><th>Record</th><th>Type</th><th>Archived</th><th>Actions</th></tr></thead>
            <tbody>
              {loading && <tr><td className="arf-empty" colSpan={5}><LoaderCircle className="arf-spin" size={18} /> Loading archived records…</td></tr>}
              {!loading && pageRows.map((record) => (
                <tr key={record.id}>
                  <td><input type="checkbox" aria-label={`Select ${record.title}`} checked={selected.has(record.id)} onChange={() => toggleSelection(record.id)} disabled={busy} /></td>
                  <td><strong className="arf-record-title">{record.title}</strong><small>{record.entityId}</small></td>
                  <td><span className="arf-type">{typeLabels[record.entityType] || record.entityType}</span></td>
                  <td>{formatArchivedAt(record.archivedAt)}</td>
                  <td><div className="arf-row-actions"><button className="arf-icon-button" type="button" title="View details" aria-label={`View details for ${record.title}`} onClick={() => setDetails(record)}><Eye size={16} /></button><button className="arf-icon-button" type="button" title="Restore" aria-label={`Restore ${record.title}`} onClick={() => void restoreOne(record)} disabled={busy}><RotateCcw size={16} /></button><button className="arf-icon-button arf-danger" type="button" title="Permanently delete" aria-label={`Permanently delete ${record.title}`} onClick={() => void permanentlyDelete(record)} disabled={busy}><Trash2 size={16} /></button></div></td>
                </tr>
              ))}
              {!loading && pageRows.length === 0 && <tr><td className="arf-empty" colSpan={5}>{records.length ? 'No matching records. Try another search term.' : 'No archived records. Items archived from active lists appear here.'}</td></tr>}
            </tbody>
          </table>
        </div>
        {!loading && filtered.length > 0 && <footer className="arf-pagination"><span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}</span><nav aria-label="Archived records pages"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1}><ChevronLeft size={16} /> Previous</button><span>Page {currentPage} of {pageCount}</span><button type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage >= pageCount}>Next <ChevronRight size={16} /></button></nav></footer>}
      </section>

      {details && <div className="arf-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetails(null) }} role="presentation"><section className="arf-dialog" role="dialog" aria-modal="true" aria-labelledby="arf-dialog-title"><header><div><span className="arf-eyebrow">{typeLabels[details.entityType] || details.entityType}</span><h2 id="arf-dialog-title">{details.title}</h2><p>{formatArchivedAt(details.archivedAt)}</p></div><button className="arf-icon-button" type="button" onClick={() => setDetails(null)} aria-label="Close details"><X size={18} /></button></header><dl><div><dt>Record ID</dt><dd>{details.entityId}</dd></div><div><dt>Type</dt><dd>{typeLabels[details.entityType] || details.entityType}</dd></div><div><dt>Details</dt><dd>{details.details || 'No additional details'}</dd></div></dl><footer><button className="arf-button arf-button-soft" type="button" onClick={() => setDetails(null)}>Close</button></footer></section></div>}
    </main>
  )
}

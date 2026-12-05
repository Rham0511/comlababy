import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Building2, CalendarDays, Check, CircleAlert, LoaderCircle, MapPin, Pencil, Plus, RotateCcw, Search, X } from 'lucide-react'
import ComputerLabSchedules from './computer-lab-schedules'
import { getErrorMessage, requestJson } from './computer-labs-api'
import './computer-labs.css'

type ComputerLab = {
  id: number | string
  name: string
  roomNumbers?: string[]
  equipmentCount?: number
  campus?: string
}

type LabForm = { name: string; roomNumber: string }

const emptyForm: LabForm = { name: '', roomNumber: '' }

export default function ComputerLabsPage() {
  const [labs, setLabs] = useState<ComputerLab[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'labs' | 'schedules'>(() => window.location.hash === '#schedules' ? 'schedules' : 'labs')
  const [dialog, setDialog] = useState<'add' | 'edit' | null>(null)
  const [editingLab, setEditingLab] = useState<ComputerLab | null>(null)
  const [form, setForm] = useState<LabForm>(emptyForm)

  const fetchLabs = useCallback(async () => {
    const payload = await requestJson<ComputerLab[]>('/api/computer-labs', { cache: 'no-store' })
    if (!Array.isArray(payload)) throw new Error('The computer lab list could not be read.')
    return payload
  }, [])

  const loadLabs = useCallback(async () => {
    setError('')
    try {
      setLabs(await fetchLabs())
    } catch (loadError) {
      setError(getErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }, [fetchLabs])

  const refreshLabs = useCallback(async () => {
    setLoading(true)
    setError('')
    await loadLabs()
  }, [loadLabs])

  useEffect(() => {
    let active = true
    void fetchLabs()
      .then((payload) => { if (active) setLabs(payload) })
      .catch((loadError: unknown) => { if (active) setError(getErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchLabs])
  useEffect(() => {
    const handleWorkspaceRefresh = () => void refreshLabs()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refreshLabs])

  const visibleLabs = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return labs.filter((lab) => !term || `${lab.name} ${(lab.roomNumbers || []).join(' ')}`.toLocaleLowerCase().includes(term))
  }, [labs, query])
  const roomCount = useMemo(() => {
    const rooms = new Set(labs.flatMap((lab) => lab.roomNumbers || []).map((room) => room.trim().toLocaleLowerCase().replace(/^(room|rm\.?)\s*/i, '').replace(/\s+/g, '')).filter(Boolean))
    return rooms.size
  }, [labs])
  const equipmentCount = labs.reduce((total, lab) => total + Math.max(0, Number(lab.equipmentCount) || 0), 0)

  function selectTab(nextTab: 'labs' | 'schedules') {
    setTab(nextTab)
    const url = new URL(window.location.href)
    url.hash = nextTab === 'schedules' ? 'schedules' : ''
    window.history.replaceState(null, '', url)
  }

  function openAddDialog() {
    setForm(emptyForm)
    setEditingLab(null)
    setDialog('add')
    setError('')
  }

  function openEditDialog(lab: ComputerLab) {
    setForm({ name: lab.name, roomNumber: (lab.roomNumbers || []).join(', ') })
    setEditingLab(lab)
    setDialog('edit')
    setError('')
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (dialog === 'edit' && editingLab) {
        await requestJson(`/api/computer-labs/${encodeURIComponent(String(editingLab.id))}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        })
        setNotice(`${form.name.trim()} was updated successfully.`)
      } else {
        const response = await fetch('/api/computer-labs', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        })
        const payload = await response.json().catch(() => ({})) as Record<string, unknown>
        if (!response.ok) throw new Error(String(payload.message || payload.error || 'Unable to add the computer lab.'))
        setNotice(`${String(payload.name || form.name).trim()} was added successfully.`)
      }
      setDialog(null)
      await refreshLabs()
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function archiveLab(lab: ComputerLab) {
    if (!window.confirm(`Archive ${lab.name}? It can be restored from Archived Records.`)) return
    setError('')
    setNotice('')
    try {
      await requestJson(`/api/archive/computer-lab/${encodeURIComponent(String(lab.id))}`, { method: 'POST' })
      setNotice(`${lab.name} was archived.`)
      await refreshLabs()
    } catch (archiveError) {
      setError(getErrorMessage(archiveError))
    }
  }

  return (
    <main className="computer-labs-feature">
      <header className="clf-header">
        <div>
          <span className="clf-eyebrow">Facilities</span>
          <h1>Computer Labs</h1>
          <p>{tab === 'labs' ? 'Manage the registered laboratories and their room locations.' : 'Review and manage campus laboratory schedules.'}</p>
        </div>
        {tab === 'labs' && <button className="clf-button clf-button-primary" type="button" onClick={openAddDialog}><Plus size={17} /> Add Computer Lab</button>}
      </header>

      <div className="clf-tabs" role="tablist" aria-label="Computer lab sections">
        <button type="button" role="tab" aria-selected={tab === 'labs'} onClick={() => selectTab('labs')}><Building2 size={14} /> Computer Labs</button>
        <button type="button" role="tab" aria-selected={tab === 'schedules'} onClick={() => selectTab('schedules')}><CalendarDays size={14} /> Schedules</button>
      </div>

      {tab === 'labs' ? (
        <>
          <section className="clf-stat-grid" aria-label="Computer lab overview">
            <article className="clf-stat"><span><Building2 size={18} /></span><div><small>Computer labs</small><strong>{loading ? '—' : labs.length}</strong></div></article>
            <article className="clf-stat"><span><MapPin size={18} /></span><div><small>Rooms listed</small><strong>{loading ? '—' : roomCount}</strong></div></article>
            <article className="clf-stat"><span><Building2 size={18} /></span><div><small>Linked equipment</small><strong>{loading ? '—' : equipmentCount.toLocaleString()}</strong></div></article>
          </section>

          <section className="clf-panel">
            <div className="clf-panel-heading">
              <div><h2>Labs at your campus</h2><p>{loading ? 'Loading labs…' : `${visibleLabs.length}${query ? ` of ${labs.length}` : ''} ${labs.length === 1 ? 'lab' : 'labs'}`}</p></div>
              <button className="clf-button clf-button-quiet" type="button" onClick={() => void refreshLabs()} disabled={loading}><RotateCcw size={16} className={loading ? 'clf-spin' : ''} /> Refresh</button>
            </div>
            <label className="clf-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by lab name or room" aria-label="Search labs" /></label>
            {error && !dialog && <p className="clf-alert clf-alert-error" role="alert"><CircleAlert size={16} />{error}</p>}
            {notice && !dialog && <p className="clf-alert clf-alert-success" role="status"><Check size={16} />{notice}</p>}
            <div className="clf-table-scroll">
              <table className="clf-table">
                <thead><tr><th>Computer lab</th><th>Room / location</th><th>Linked equipment</th><th>Actions</th></tr></thead>
                <tbody>
                  {loading && <tr><td className="clf-empty" colSpan={4}><LoaderCircle className="clf-spin" size={18} /> Loading computer labs…</td></tr>}
                  {!loading && !error && visibleLabs.map((lab) => (
                    <tr key={lab.id}>
                      <td><strong className="clf-lab-name">{lab.name}</strong></td>
                      <td>{lab.roomNumbers?.length ? lab.roomNumbers.join(', ') : <span className="clf-muted">Not specified</span>}</td>
                      <td><span className={Number(lab.equipmentCount) ? 'clf-count-pill' : 'clf-muted'}>{Number(lab.equipmentCount) || 0} equipment</span></td>
                      <td><div className="clf-row-actions">
                        <button className="clf-button clf-button-quiet" type="button" onClick={() => openEditDialog(lab)} aria-label={`Edit ${lab.name}`}><Pencil size={15} /> Edit</button>
                        <button className="clf-button clf-button-danger" type="button" onClick={() => void archiveLab(lab)} aria-label={`Archive ${lab.name}`}>Archive</button>
                      </div></td>
                    </tr>
                  ))}
                  {!loading && !error && visibleLabs.length === 0 && <tr><td className="clf-empty" colSpan={4}>{labs.length ? 'No labs match your search.' : 'No computer labs have been added at this campus yet.'}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <ComputerLabSchedules labs={labs} />
      )}

      {dialog && (
        <div className="clf-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setDialog(null) }}>
          <section className="clf-dialog" role="dialog" aria-modal="true" aria-labelledby="clf-dialog-title">
            <header><div><span className="clf-eyebrow">{dialog === 'add' ? 'New location' : 'Update location'}</span><h2 id="clf-dialog-title">{dialog === 'add' ? 'Add a Computer Lab' : 'Edit Computer Lab'}</h2></div><button type="button" className="clf-icon-button" aria-label="Close dialog" onClick={() => setDialog(null)} disabled={saving}><X size={19} /></button></header>
            <form onSubmit={submitForm}>
              <label>Laboratory name<input required maxLength={100} value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} placeholder="e.g. Computer Lab 3" /></label>
              <label>Room or location <span>(optional)</span><input maxLength={50} value={form.roomNumber} onChange={(event) => setForm((value) => ({ ...value, roomNumber: event.target.value }))} placeholder="e.g. Room 206" /></label>
              <p className="clf-form-hint">Leave blank if a room has not been assigned yet.</p>
              {error && <p className="clf-alert clf-alert-error" role="alert"><CircleAlert size={16} />{error}</p>}
              <footer><button className="clf-button clf-button-quiet" type="button" disabled={saving} onClick={() => setDialog(null)}>Cancel</button><button className="clf-button clf-button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle className="clf-spin" size={16} /> : <Check size={16} />}{dialog === 'add' ? 'Add Computer Lab' : 'Save changes'}</button></footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

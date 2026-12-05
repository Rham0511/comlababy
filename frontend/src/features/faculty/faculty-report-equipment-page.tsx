import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyStatus } from './faculty-ui'
import { facultyText, formatFacultyDate, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type EquipmentOption = Record<string, unknown> & {
  equipmentId?: string
  name?: string
  category?: string
  setId?: string
  laboratoryRoom?: string
  computerLabId?: number | string | null
  campus?: string
}

type ComputerLabOption = Record<string, unknown> & {
  id?: number | string
  name?: string
  roomNumbers?: string[]
}

type PCStationOption = {
  setId: string
  label: string
  components: EquipmentOption[]
}

type MaintenanceReport = Record<string, unknown> & {
  id?: number | string
  equipmentId?: string
  equipmentName?: string
  issueTitle?: string
  description?: string
  category?: string
  priority?: string
  status?: string
  dateReported?: string
  date?: string
  created_at?: string
  laboratoryRoom?: string
  technicianName?: string
  resolutionNotes?: string
}

const reportCategories = ['Equipment Damage', 'Equipment Missing', 'Connectivity', 'Other']
const priorities = ['Low', 'Medium', 'High', 'Critical']

function toRecords<T extends Record<string, unknown>>(value: unknown) {
  return Array.isArray(value) ? value.filter(isFacultyRecord) as T[] : []
}

function groupPCStations(equipment: EquipmentOption[]): PCStationOption[] {
  const grouped = new Map<string, EquipmentOption[]>()
  equipment.forEach((item) => {
    const setId = facultyText(item.setId)
    if (!setId || !facultyText(item.equipmentId)) return
    grouped.set(setId, [...(grouped.get(setId) || []), item])
  })
  return [...grouped]
    .map(([setId, components]) => {
      const location = components.find((item) => facultyText(item.laboratoryRoom))?.laboratoryRoom
      return { setId, label: `${setId}${location ? ` · ${location}` : ''}`, components }
    })
    .sort((left, right) => left.setId.localeCompare(right.setId, undefined, { numeric: true }))
}

function getLabLabels(lab: ComputerLabOption) {
  return [
    facultyText(lab.name),
    ...(Array.isArray(lab.roomNumbers) ? lab.roomNumbers.map((room) => facultyText(room)) : []),
  ].filter(Boolean)
}

function getLabDisplayName(lab: ComputerLabOption) {
  const name = facultyText(lab.name, 'Computer lab')
  const rooms = Array.isArray(lab.roomNumbers) ? lab.roomNumbers.map((room) => facultyText(room)).filter(Boolean) : []
  return `${name}${rooms.length ? ` · ${rooms.join(', ')}` : ''}`
}

function stationMatchesLab(station: PCStationOption, lab: ComputerLabOption) {
  const labId = String(lab.id || '')
  const labels = getLabLabels(lab).map((label) => label.toLocaleLowerCase())
  return station.components.some((component) => {
    if (labId && !labId.startsWith('room:') && String(component.computerLabId || '') === labId) return true
    const location = facultyText(component.laboratoryRoom).toLocaleLowerCase()
    return labels.some((label) => location.includes(label))
  })
}

function PCStationPicker({
  options,
  value,
  onChange,
}: {
  options: PCStationOption[]
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const selectedIndex = options.findIndex((option) => option.setId === value)
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null
  const searchTerm = query.trim().toLocaleLowerCase()
  const filteredOptions = options.filter((option) => [
    option.setId,
    ...option.components.flatMap((item) => [item.equipmentId, item.name, item.category, item.laboratoryRoom]),
  ].some((value) => String(value || '').toLocaleLowerCase().includes(searchTerm)))

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  function chooseOption(option: PCStationOption) {
    onChange(option.setId)
    setQuery('')
    setOpen(false)
    inputRef.current?.blur()
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setOpen(true)
        setActiveIndex(Math.max(0, selectedIndex))
        return
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((index) => Math.min(filteredOptions.length - 1, Math.max(0, index + direction)))
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      setQuery('')
      return
    }
    if (event.key === 'Tab' && open) {
      setOpen(false)
      setQuery('')
      return
    }
    if (event.key === 'Enter' && open) {
      const option = filteredOptions[activeIndex]
      if (option) {
        event.preventDefault()
        chooseOption(option)
      }
    }
  }

  return (
    <label className="faculty-field faculty-report-station-field">
      <span id="faculty-report-station-label">PC station</span>
      <div className={`faculty-report-combobox${open ? ' is-open' : ''}`} ref={rootRef}>
        <Search size={14} aria-hidden="true" />
        <input
          ref={inputRef}
          aria-activedescendant={open && filteredOptions[activeIndex] ? `faculty-report-station-option-${activeIndex}` : undefined}
          aria-autocomplete="list"
          aria-controls="faculty-report-station-listbox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-labelledby="faculty-report-station-label"
          autoComplete="off"
          id="faculty-report-station-picker"
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
            setOpen(true)
            onChange('')
          }}
          onFocus={() => {
            setQuery('')
            setActiveIndex(Math.max(0, selectedIndex))
            setOpen(true)
            requestAnimationFrame(() => inputRef.current?.select())
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search or select a PC station"
          role="combobox"
          value={open ? query || selectedOption?.label || '' : selectedOption?.label || ''}
        />
        <ChevronDown className="faculty-report-combobox-chevron" size={15} aria-hidden="true" />
        {open && (
          <div className="faculty-report-station-list" id="faculty-report-station-listbox" role="listbox" aria-labelledby="faculty-report-station-label">
            {filteredOptions.length ? filteredOptions.map((option, index) => {
              const isSelected = option.setId === value
              const isActive = index === activeIndex
              return (
                <div
                  aria-selected={isSelected}
                  className={`faculty-report-station-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
                  id={`faculty-report-station-option-${index}`}
                  key={option.setId}
                  onClick={() => chooseOption(option)}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                >
                  <span>{option.label}</span>
                  {isSelected && <Check size={14} aria-hidden="true" />}
                </div>
              )
            }) : <div aria-disabled="true" className="faculty-report-station-empty" role="option">
              {options.length ? 'No PC stations match that search.' : 'No PC stations are available for this selection.'}
            </div>}
          </div>
        )}
      </div>
    </label>
  )
}

export default function FacultyReportEquipmentPage() {
  const [equipment, setEquipment] = useState<EquipmentOption[]>([])
  const [computerLabs, setComputerLabs] = useState<ComputerLabOption[]>([])
  const [reports, setReports] = useState<MaintenanceReport[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState<'report' | 'reports'>('report')
  const [reportMethod, setReportMethod] = useState<'equipment' | 'pc'>('equipment')
  const [equipmentQuery, setEquipmentQuery] = useState(() => new URLSearchParams(window.location.search).get('equipmentId') || '')
  const [selectedComputerLabId, setSelectedComputerLabId] = useState('')
  const [selectedStationId, setSelectedStationId] = useState('')
  const [selectedEquipmentId, setSelectedEquipmentId] = useState(() => new URLSearchParams(window.location.search).get('equipmentId') || '')
  const [category, setCategory] = useState('Other')
  const [priority, setPriority] = useState('Medium')
  const [description, setDescription] = useState('')
  const [reportQuery, setReportQuery] = useState('')
  const [reportStatus, setReportStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedReport, setSelectedReport] = useState<MaintenanceReport | null>(null)
  const [reportDetailsLoading, setReportDetailsLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const pageSize = 8

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      requestFacultyJson<unknown>('/api/equipment-availability'),
      requestFacultyJson<unknown>('/api/computer-labs'),
      requestFacultyJson<unknown>('/api/maintenance?mine=true'),
    ]).then(([equipmentResult, labsResult, reportsResult]) => {
      if (!active) return
      const failures: string[] = []
      if (equipmentResult.status === 'fulfilled') setEquipment(toRecords<EquipmentOption>(equipmentResult.value))
      else failures.push(getFacultyErrorMessage(equipmentResult.reason))
      if (labsResult.status === 'fulfilled') setComputerLabs(toRecords<ComputerLabOption>(labsResult.value))
      else failures.push(getFacultyErrorMessage(labsResult.reason))
      if (reportsResult.status === 'fulfilled') setReports(toRecords<MaintenanceReport>(reportsResult.value))
      else failures.push(getFacultyErrorMessage(reportsResult.reason))
      setError(failures.join(' '))
    }).finally(() => { if (active) setLoading(false) })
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

  const reportableEquipment = useMemo(() => {
    const term = equipmentQuery.trim().toLocaleLowerCase()
    return equipment.filter((item) => {
      return !term || [
        item.equipmentId, item.name, item.category, item.laboratoryRoom, item.campus,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    })
  }, [equipment, equipmentQuery])

  const pcStations = useMemo(() => groupPCStations(equipment), [equipment])
  const reportablePCStations = useMemo(() => pcStations.filter((station) => station.components.length > 0), [pcStations])
  const reportableComputerLabs = useMemo(() => {
    const knownLabels = computerLabs.flatMap(getLabLabels).map((label) => label.toLocaleLowerCase())
    const roomOptions = [...new Set(reportablePCStations.flatMap((station) => station.components
      .map((item) => facultyText(item.laboratoryRoom))
      .filter(Boolean)))]
      .filter((location) => !knownLabels.some((label) => location.toLocaleLowerCase().includes(label)))
      .map((location) => ({ id: `room:${location}`, name: location, roomNumbers: [] }))
    return [...computerLabs, ...roomOptions]
  }, [computerLabs, reportablePCStations])
  const filteredPCStations = useMemo(() => {
    if (!selectedComputerLabId) return reportablePCStations
    const lab = reportableComputerLabs.find((item) => String(item.id || item.name || '') === selectedComputerLabId)
    return lab ? reportablePCStations.filter((station) => stationMatchesLab(station, lab)) : reportablePCStations
  }, [reportableComputerLabs, reportablePCStations, selectedComputerLabId])
  const selectedPCStation = reportablePCStations.find((station) => station.setId === selectedStationId)
  const selectedStationComponents = selectedPCStation?.components || []

  const visibleReports = useMemo(() => {
    const term = reportQuery.trim().toLocaleLowerCase()
    return reports.filter((report) => {
      if (reportStatus !== 'all' && facultyText(report.status).toLowerCase() !== reportStatus) return false
      return !term || [
        report.equipmentName, report.equipmentId, report.issueTitle, report.category,
        report.description, report.status, report.priority,
      ].some((value) => String(value || '').toLocaleLowerCase().includes(term))
    }).sort((left, right) => new Date(String(right.dateReported || right.created_at || right.date || 0)).getTime()
      - new Date(String(left.dateReported || left.created_at || left.date || 0)).getTime())
  }, [reportQuery, reportStatus, reports])
  const pageCount = Math.max(1, Math.ceil(visibleReports.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageReports = visibleReports.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function refresh() {
    setLoading(true)
    setError('')
    setRefreshVersion((version) => version + 1)
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedEquipmentId || !description.trim()) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      await requestFacultyJson('/api/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          equipmentId: selectedEquipmentId,
          description: description.trim(),
          category,
          priority,
          source: 'report_form',
        }),
      })
      setDescription('')
      setSelectedEquipmentId('')
      setSelectedStationId('')
      setSelectedComputerLabId('')
      setNotice('Your equipment issue was reported successfully.')
      setTab('reports')
      refresh()
    } catch (submitError) {
      setError(getFacultyErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  async function openReport(report: MaintenanceReport) {
    setSelectedReport(report)
    setReportDetailsLoading(true)
    try {
      const details = await requestFacultyJson<unknown>(`/api/maintenance/${encodeURIComponent(String(report.id || ''))}`)
      if (isFacultyRecord(details)) setSelectedReport(details as MaintenanceReport)
    } catch (loadError) {
      setError(getFacultyErrorMessage(loadError))
    } finally {
      setReportDetailsLoading(false)
    }
  }

  return (
    <main className="faculty-feature faculty-report-feature">
      {error && <FacultyAlert>{error}</FacultyAlert>}
      {notice && <FacultyAlert tone="success">{notice}</FacultyAlert>}
      <div className="faculty-inline-actions faculty-report-tabs" role="tablist" aria-label="Issue reporting sections">
        <button className={`faculty-button${tab === 'report' ? ' faculty-button-primary' : ''}`} role="tab" aria-selected={tab === 'report'} type="button" onClick={() => setTab('report')}>Report issue</button>
        <button className={`faculty-button${tab === 'reports' ? ' faculty-button-primary' : ''}`} role="tab" aria-selected={tab === 'reports'} type="button" onClick={() => setTab('reports')}>My reports <span className="faculty-status">{reports.length}</span></button>
      </div>

      {tab === 'report' && (
        <FacultyCard title="Issue details" bodyClassName="faculty-card-body faculty-report-form-body">
          {loading && equipment.length === 0 && <FacultyLoading label="Loading campus equipment…" />}
          {!loading && equipment.length === 0 && <FacultyEmpty>Unable to load campus equipment.</FacultyEmpty>}
          {equipment.length > 0 && (
            <form className="faculty-report-form" onSubmit={(event) => void submitReport(event)}>
              <fieldset className="faculty-report-methods">
                <legend>Report type</legend>
                <div className="faculty-field-grid">
                  <label className={`faculty-list-row faculty-report-method-option${reportMethod === 'equipment' ? ' is-selected' : ''}`}>
                    <input type="radio" name="report-method" value="equipment" checked={reportMethod === 'equipment'} onChange={() => { setReportMethod('equipment'); setSelectedComputerLabId(''); setSelectedStationId(''); setSelectedEquipmentId('') }} />
                    <span className="faculty-list-row-main"><strong>Equipment ID</strong></span>
                  </label>
                  <label className={`faculty-list-row faculty-report-method-option${reportMethod === 'pc' ? ' is-selected' : ''}`}>
                    <input type="radio" name="report-method" value="pc" checked={reportMethod === 'pc'} onChange={() => { setReportMethod('pc'); setSelectedComputerLabId(''); setSelectedStationId(''); setSelectedEquipmentId('') }} />
                    <span className="faculty-list-row-main"><strong>PC station</strong></span>
                  </label>
                </div>
              </fieldset>

              <div className="faculty-field-grid faculty-report-target-grid">
                {reportMethod === 'pc' ? (
                  <>
                    <label className="faculty-field">ComLab
                      <select value={selectedComputerLabId} onChange={(event) => {
                        setSelectedComputerLabId(event.target.value)
                        setSelectedStationId('')
                        setSelectedEquipmentId('')
                      }}>
                        <option value="">All ComLabs</option>
                        {reportableComputerLabs.map((lab) => {
                          const labId = String(lab.id || lab.name || '')
                          return <option value={labId} key={labId}>{getLabDisplayName(lab)}</option>
                        })}
                      </select>
                    </label>
                    <PCStationPicker
                      options={filteredPCStations}
                      value={selectedStationId}
                      onChange={(stationId) => { setSelectedStationId(stationId); setSelectedEquipmentId('') }}
                    />
                    <label className="faculty-field faculty-report-pc-component">Station component
                      <select value={selectedEquipmentId} onChange={(event) => setSelectedEquipmentId(event.target.value)} required disabled={!selectedPCStation}>
                        <option value="">{selectedPCStation ? 'Select a component' : 'Choose a PC station first'}</option>
                        {selectedStationComponents.map((item) => <option value={facultyText(item.equipmentId)} key={item.equipmentId}>{facultyText(item.category, facultyText(item.name, 'Component'))} · {facultyText(item.equipmentId)}</option>)}
                      </select>
                    </label>
                  </>
                ) : (
                  <label className="faculty-field faculty-report-equipment-field"><span>Equipment item</span>
                    <input value={equipmentQuery} onChange={(event) => setEquipmentQuery(event.target.value)} placeholder="Search equipment name, ID, or room…" />
                    <select value={selectedEquipmentId} onChange={(event) => setSelectedEquipmentId(event.target.value)} required>
                      <option value="">Select equipment</option>
                      {reportableEquipment.map((item) => <option value={facultyText(item.equipmentId)} key={item.equipmentId}>{facultyText(item.name, 'Equipment')} · {facultyText(item.equipmentId)}{item.laboratoryRoom ? ` · ${item.laboratoryRoom}` : ''}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <div className="faculty-field-grid faculty-report-options-grid">
                <label className="faculty-field">Issue type
                  <select value={category} onChange={(event) => setCategory(event.target.value)}>
                    {reportCategories.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
                <label className="faculty-field">Priority
                  <select value={priority} onChange={(event) => setPriority(event.target.value)}>
                    {priorities.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              <label className="faculty-field faculty-report-description">Describe the issue
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} required maxLength={3000} placeholder="Include symptoms and when you first noticed the issue." />
                <small className="text-[var(--admin-muted)]">{description.length}/3000 characters</small>
              </label>
              <div className="faculty-inline-actions faculty-report-submit justify-end">
                <button className="faculty-button" type="button" onClick={() => { setDescription(''); setSelectedComputerLabId(''); setSelectedStationId(''); setSelectedEquipmentId('') }} disabled={submitting}>Clear</button>
                <button className="faculty-button faculty-button-primary" type="submit" disabled={submitting || !selectedEquipmentId || !description.trim()}><AlertTriangle size={14} />{submitting ? 'Submitting…' : 'Submit report'}</button>
              </div>
            </form>
          )}
        </FacultyCard>
      )}

      {tab === 'reports' && (
        <FacultyCard title="My reports">
          <div className="faculty-filter-row">
            <div className="faculty-search-wrap"><Search size={15} aria-hidden="true" /><input className="faculty-search-input" type="search" value={reportQuery} onChange={(event) => { setReportQuery(event.target.value); setPage(1) }} placeholder="Search equipment or report…" aria-label="Search reports" /></div>
            <label className="faculty-field"><span>Status</span><select value={reportStatus} onChange={(event) => { setReportStatus(event.target.value); setPage(1) }}><option value="all">All statuses</option>{['In Review', 'Pending', 'In Progress', 'Resolved', 'Rejected'].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
          </div>
          {loading && <FacultyLoading label="Loading your reports…" />}
          {!loading && pageReports.length === 0 && <FacultyEmpty>You have not reported any equipment issues matching these filters.</FacultyEmpty>}
          {!loading && pageReports.length > 0 && (
            <>
              <div className="faculty-list faculty-report-list">
                {pageReports.map((report) => (
                  <button className="faculty-list-row w-full text-left" key={String(report.id)} onClick={() => void openReport(report)} type="button">
                    <span className="faculty-list-row-main"><strong>{facultyText(report.equipmentName || report.issueTitle, 'Equipment issue')}</strong><span>{facultyText(report.equipmentId)} · {facultyText(report.category)} · {formatFacultyDate(report.dateReported || report.created_at || report.date)}</span></span>
                    <FacultyStatus value={report.status} />
                  </button>
                ))}
              </div>
              <footer className="faculty-pagination">
                <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visibleReports.length)} of {visibleReports.length} reports</span>
                <div className="faculty-inline-actions"><button className="faculty-button" type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={currentPage <= 1}><ChevronLeft size={14} /> Previous</button><span>Page {currentPage} of {pageCount}</span><button className="faculty-button" type="button" onClick={() => setPage((value) => Math.min(pageCount, value + 1))} disabled={currentPage >= pageCount}>Next <ChevronRight size={14} /></button></div>
              </footer>
            </>
          )}
        </FacultyCard>
      )}

      {selectedReport && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedReport(null) }}>
          <section className="faculty-modal" role="dialog" aria-modal="true" aria-labelledby="faculty-report-detail-title">
            <header className="faculty-modal-header"><div><span className="admin-section-kicker">Report details</span><h3 id="faculty-report-detail-title">{facultyText(selectedReport.equipmentName || selectedReport.issueTitle, 'Equipment issue')}</h3></div><button className="faculty-button" type="button" aria-label="Close report details" onClick={() => setSelectedReport(null)}><X size={15} /></button></header>
            <div className="faculty-modal-body">
              {reportDetailsLoading && <FacultyLoading label="Loading report details…" />}
              {!reportDetailsLoading && <>
                <p><strong>Equipment ID:</strong> {facultyText(selectedReport.equipmentId || selectedReport.equipment_id, '—')}</p>
                <p><strong>Location:</strong> {facultyText(selectedReport.laboratoryRoom, 'Not listed')}</p>
                <p><strong>Issue type:</strong> {facultyText(selectedReport.category, '—')} · <strong>Priority:</strong> {facultyText(selectedReport.priority, 'Medium')}</p>
                <p><strong>Reported:</strong> {formatFacultyDate(selectedReport.dateReported || selectedReport.created_at || selectedReport.date)}</p>
                <p><strong>Status:</strong> <FacultyStatus value={selectedReport.status} /></p>
                <p><strong>Description:</strong><br />{facultyText(selectedReport.description, 'No description available.')}</p>
                {selectedReport.technicianName && <p><strong>Assigned technician:</strong> {facultyText(selectedReport.technicianName)}</p>}
                {selectedReport.resolutionNotes && <p><strong>Resolution:</strong> {facultyText(selectedReport.resolutionNotes)}</p>}
              </>}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

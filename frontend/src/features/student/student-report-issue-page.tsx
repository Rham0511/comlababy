import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, CheckCircle2, PackagePlus, Search, Send, Wrench } from 'lucide-react'
import {
  requestStudentJson,
  studentErrorMessage,
  studentEquipmentId,
  studentEquipmentName,
  studentField,
  studentFormatDate,
  studentRecords,
  studentText,
  type StudentRecord,
} from './student-api'
import { StudentEmpty, StudentLoading, StudentNotice, StudentPanel, StudentPageHeading, StudentStatus } from './student-ui'
import type { StudentReportTab } from './student-workspace-routes'

const pageSize = 10
const issueTypes = ['Equipment Damage', 'Equipment Missing', 'Connectivity', 'Other']
const priorities = ['Low', 'Medium', 'High', 'Critical']

type ReportContext = {
  canSubmitReport: boolean
  attendanceMessage: string
  equipmentMeta: StudentRecord | null
}

function isOpenReport(record: StudentRecord) {
  return ['pending', 'in review', 'in progress', 'pending approval'].includes(
    studentText(record.status).toLocaleLowerCase(),
  )
}

export default function StudentReportIssuePage({
  initialTab = 'report',
  initialEquipmentId = '',
  source = 'report_form',
}: {
  initialTab?: StudentReportTab
  initialEquipmentId?: string
  source?: string
}) {
  const [tab, setTab] = useState<StudentReportTab>(initialTab)
  const [equipment, setEquipment] = useState<StudentRecord[]>([])
  const [reports, setReports] = useState<StudentRecord[]>([])
  const [equipmentQuery, setEquipmentQuery] = useState('')
  const [selectedEquipmentId, setSelectedEquipmentId] = useState('')
  const [reportTarget, setReportTarget] = useState<'equipment' | 'station'>('equipment')
  const [stationId, setStationId] = useState('')
  const [reportEntireStation, setReportEntireStation] = useState(false)
  const [context, setContext] = useState<ReportContext | null>(null)
  const [issueType, setIssueType] = useState('Equipment Damage')
  const [priority, setPriority] = useState('Medium')
  const [description, setDescription] = useState('')
  const [equipmentLoading, setEquipmentLoading] = useState(true)
  const [reportsLoading, setReportsLoading] = useState(true)
  const [contextLoading, setContextLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reportQuery, setReportQuery] = useState('')
  const [reportStatus, setReportStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [busyReport, setBusyReport] = useState('')

  const loadEquipment = useCallback(async () => {
    try {
      const payload = await requestStudentJson<unknown>('/api/student/equipment')
      if (!Array.isArray(payload)) throw new Error('The equipment service returned an unexpected response.')
      setEquipment(studentRecords(payload))
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to load equipment inventory.'))
    } finally {
      setEquipmentLoading(false)
    }
  }, [])

  const loadReports = useCallback(async () => {
    try {
      const payload = await requestStudentJson<unknown>('/api/maintenance?mine=true')
      setReports(studentRecords(payload))
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to load your issue reports.'))
    } finally {
      setReportsLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.all([loadEquipment(), loadReports()])
    const refresh = () => {
      setEquipmentLoading(true)
      setReportsLoading(true)
      setError('')
      setMessage('')
      void Promise.all([loadEquipment(), loadReports()])
    }
    window.addEventListener('comlab:student-refresh', refresh)
    return () => window.removeEventListener('comlab:student-refresh', refresh)
  }, [loadEquipment, loadReports])

  const stations = useMemo(() => {
    const groups = new Map<string, StudentRecord[]>()
    equipment.forEach((item) => {
      const setId = studentText(item.setId)
      if (setId) groups.set(setId, [...(groups.get(setId) || []), item])
    })
    return [...groups.entries()].map(([setId, components]) => ({
      setId,
      components,
      name: studentText(studentField(components[0], 'setName', 'setNameLabel'), setId),
      location: studentText(components.find((item) => studentText(item.laboratoryRoom))?.laboratoryRoom),
    })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  }, [equipment])

  const selectedEquipment = equipment.find((item) => studentEquipmentId(item) === selectedEquipmentId) || null
  const selectedStation = stations.find((station) => station.setId === stationId) || null
  const reportTargets = reportTarget === 'station' && reportEntireStation
    ? selectedStation?.components || []
    : selectedEquipment ? [selectedEquipment] : []

  const visibleEquipment = equipment.filter((item) => {
    const term = equipmentQuery.trim().toLocaleLowerCase()
    return !term || [
      studentEquipmentId(item),
      studentEquipmentName(item),
      studentText(item.category),
      studentText(item.laboratoryRoom),
    ].some((value) => value.toLocaleLowerCase().includes(term))
  }).slice(0, 8)

  const filteredReports = useMemo(() => reports.filter((report) => {
    const status = studentText(report.status)
    const term = reportQuery.trim().toLocaleLowerCase()
    const matchesStatus = reportStatus === 'all' || status.toLocaleLowerCase() === reportStatus
    const matchesQuery = !term || [
      studentEquipmentId(report),
      studentEquipmentName(report),
      studentText(studentField(report, 'issueTitle', 'category')),
      studentText(report.description),
    ].some((value) => value.toLocaleLowerCase().includes(term))
    return matchesStatus && matchesQuery
  }), [reports, reportQuery, reportStatus])
  const pageCount = Math.max(1, Math.ceil(filteredReports.length / pageSize))
  const pageReports = filteredReports.slice((page - 1) * pageSize, page * pageSize)

  function changeTab(nextTab: StudentReportTab) {
    setTab(nextTab)
    const url = new URL(window.location.href)
    url.hash = nextTab === 'reports' ? 'my-reports' : 'report-issue'
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  async function checkEquipmentContext(equipmentId: string) {
    setContextLoading(true)
    setError('')
    setMessage('')
    setContext(null)
    setSelectedEquipmentId(equipmentId)
    try {
      const payload = await requestStudentJson<StudentRecord>(`/api/student/maintenance-context?equipmentId=${encodeURIComponent(equipmentId)}`)
      const equipmentMeta = studentField(payload, 'equipmentMeta')
      setContext({
        canSubmitReport: payload.canSubmitReport === true,
        attendanceMessage: studentText(payload.attendanceMessage, 'Unable to verify report access.'),
        equipmentMeta: typeof equipmentMeta === 'object' && equipmentMeta !== null && !Array.isArray(equipmentMeta)
          ? equipmentMeta as StudentRecord
          : null,
      })
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to verify your access to report this equipment.'))
    } finally {
      setContextLoading(false)
    }
  }

  useEffect(() => {
    if (!initialEquipmentId || equipmentLoading || !equipment.length) return
    const match = equipment.find((item) => studentEquipmentId(item).toLocaleLowerCase() === initialEquipmentId.toLocaleLowerCase())
    if (!match) {
      setError('The scanned equipment was not found in your campus inventory.')
      return
    }
    setReportTarget('equipment')
    setEquipmentQuery(studentEquipmentId(match))
    void checkEquipmentContext(studentEquipmentId(match))
    const url = new URL(window.location.href)
    url.searchParams.delete('equipmentId')
    url.searchParams.delete('source')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, [equipment, equipmentLoading, initialEquipmentId])

  async function chooseStation(setId: string) {
    setStationId(setId)
    setReportEntireStation(false)
    const station = stations.find((item) => item.setId === setId)
    const firstComponent = station?.components[0]
    if (firstComponent) {
      setEquipmentQuery(`${studentEquipmentName(firstComponent)} · ${studentEquipmentId(firstComponent)}`)
      await checkEquipmentContext(studentEquipmentId(firstComponent))
    } else {
      setSelectedEquipmentId('')
      setContext(null)
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const details = description.trim()
    if (!reportTargets.length) {
      setError('Select the equipment or PC station you want to report.')
      return
    }
    if (!details) {
      setError('Describe the issue before submitting your report.')
      return
    }
    if (details.length > 3000) {
      setError('The issue description must be 3,000 characters or fewer.')
      return
    }
    if (!context?.canSubmitReport) {
      setError(context?.attendanceMessage || 'Verify your attendance before reporting this equipment.')
      return
    }

    setSubmitting(true)
    const failed: string[] = []
    let submitted = 0
    if (reportTarget === 'station' && reportEntireStation) {
      try {
        const contexts = await Promise.all(reportTargets.map((target) =>
          requestStudentJson<StudentRecord>(`/api/student/maintenance-context?equipmentId=${encodeURIComponent(studentEquipmentId(target))}`),
        ))
        const denied = contexts.find((targetContext) => targetContext.canSubmitReport !== true)
        if (denied) {
          setError(studentText(denied.attendanceMessage, 'Report access could not be verified for every station component.'))
          setSubmitting(false)
          return
        }
      } catch (requestError) {
        setError(studentErrorMessage(requestError, 'Unable to verify report access for the entire station.'))
        setSubmitting(false)
        return
      }
    }
    for (const target of reportTargets) {
      const equipmentId = studentEquipmentId(target)
      try {
        await requestStudentJson('/api/maintenance', {
          method: 'POST',
          body: JSON.stringify({
            equipmentId,
            description: reportTarget === 'station' && reportEntireStation
              ? `[${issueType}] ${details} (Entire PC station reported)`
              : `[${issueType}] ${details}`,
            category: issueType,
            priority,
            source,
          }),
        })
        submitted += 1
      } catch (requestError) {
        failed.push(`${studentEquipmentName(target)}: ${studentErrorMessage(requestError, 'Report failed.')}`)
      }
    }
    if (submitted) {
      setMessage(submitted === 1 ? 'Your issue report was submitted.' : `${submitted} component reports were submitted.`)
      setDescription('')
      setTab('reports')
      await loadReports()
    }
    if (failed.length) setError(`Some reports could not be submitted: ${failed.join(' · ')}`)
    setSubmitting(false)
  }

  async function cancelReport(report: StudentRecord) {
    const id = studentText(report.id)
    if (!id || !window.confirm('Cancel this issue report?')) return
    setBusyReport(id)
    setError('')
    setMessage('')
    try {
      const result = await requestStudentJson<{ message?: string }>(`/api/maintenance/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      })
      setMessage(result.message || 'Issue report cancelled.')
      await loadReports()
    } catch (requestError) {
      setError(studentErrorMessage(requestError, 'Unable to cancel this issue report.'))
    } finally {
      setBusyReport('')
    }
  }

  return (
    <div className="student-workspace student-report-page">
      <StudentPageHeading
        eyebrow="Equipment support"
        title="Report issue"
      />
      <div aria-label="Issue report sections" className="student-tabs is-compact" role="tablist">
        <button aria-selected={tab === 'report'} className={tab === 'report' ? 'is-active' : ''} onClick={() => changeTab('report')} role="tab" type="button"><Wrench size={16} /> Report issue</button>
        <button aria-selected={tab === 'reports'} className={tab === 'reports' ? 'is-active' : ''} onClick={() => changeTab('reports')} role="tab" type="button"><AlertTriangle size={16} /> My reports <span>{reports.length}</span></button>
      </div>
      {error && <StudentNotice tone="error">{error}</StudentNotice>}
      {message && <StudentNotice tone="success">{message}</StudentNotice>}
      {tab === 'report' ? (
        <StudentPanel className="student-report-panel" description="Report an equipment item or one of your PC station components." title="Tell us what needs attention">
          <div className="student-choice-row" role="group" aria-label="What are you reporting?">
            <button aria-pressed={reportTarget === 'equipment'} className={reportTarget === 'equipment' ? 'is-selected' : ''} onClick={() => { setReportTarget('equipment'); setStationId(''); setReportEntireStation(false) }} type="button">
              <span className="student-choice-icon"><PackagePlus size={18} /></span>
              <span className="student-choice-copy"><strong>Equipment</strong><small>Report a single item</small></span>
            </button>
            <button aria-pressed={reportTarget === 'station'} className={reportTarget === 'station' ? 'is-selected' : ''} onClick={() => { setReportTarget('station'); setSelectedEquipmentId(''); setContext(null) }} type="button">
              <span className="student-choice-icon"><Wrench size={18} /></span>
              <span className="student-choice-copy"><strong>PC Station</strong><small>Report a station or component</small></span>
            </button>
          </div>
          {reportTarget === 'equipment' ? (
            <div className="student-equipment-picker">
              <label className="student-field">
                <span>Find equipment by name or ID</span>
                <div className="student-search"><Search size={16} /><input autoComplete="off" onChange={(event) => { setEquipmentQuery(event.target.value); setSelectedEquipmentId(''); setContext(null) }} placeholder="Search equipment" value={equipmentQuery} /></div>
              </label>
              {equipmentQuery && !selectedEquipment && !equipmentLoading && (
                <div className="student-suggestion-list">
                  {visibleEquipment.map((item) => (
                    <button key={studentEquipmentId(item)} onClick={() => { setEquipmentQuery(`${studentEquipmentName(item)} · ${studentEquipmentId(item)}`); void checkEquipmentContext(studentEquipmentId(item)) }} type="button">
                      <strong>{studentEquipmentName(item)}</strong><span>{studentEquipmentId(item)} · {studentText(item.laboratoryRoom, 'Lab not specified')}</span>
                    </button>
                  ))}
                  {!visibleEquipment.length && <p>No equipment matches your search.</p>}
                </div>
              )}
            </div>
          ) : (
            <div className="student-form-grid">
              <label className="student-field">
                <span>PC Station</span>
                <select onChange={(event) => void chooseStation(event.target.value)} value={stationId}>
                  <option value="">Select a PC station</option>
                  {stations.map((station) => <option key={station.setId} value={station.setId}>{station.name}{station.location ? ` · ${station.location}` : ''}</option>)}
                </select>
              </label>
              {selectedStation && <label className="student-field">
                <span>Station component</span>
                <select onChange={(event) => {
                  if (event.target.value === '__entire_station__') {
                    setReportEntireStation(true)
                    const first = selectedStation.components[0]
                    if (first) void checkEquipmentContext(studentEquipmentId(first))
                  } else {
                    setReportEntireStation(false)
                    void checkEquipmentContext(event.target.value)
                  }
                }} value={reportEntireStation ? '__entire_station__' : selectedEquipmentId}>
                  {selectedStation.components.map((component) => <option key={studentEquipmentId(component)} value={studentEquipmentId(component)}>{studentEquipmentName(component)} · {studentEquipmentId(component)}</option>)}
                  <option value="__entire_station__">Report entire PC station</option>
                </select>
              </label>}
            </div>
          )}
          {equipmentLoading && <StudentLoading label="Loading campus equipment…" />}
          {contextLoading && <StudentLoading label="Verifying your report access…" />}
          {selectedEquipment && !contextLoading && <div className="student-selected-equipment">
            <div className="student-equipment-icon"><Wrench size={18} /></div>
            <div><strong>{studentEquipmentName(selectedEquipment)}</strong><span>{studentEquipmentId(selectedEquipment)} · {studentText(studentField(context?.equipmentMeta || {}, 'laboratoryRoom', 'campus'), studentText(selectedEquipment.laboratoryRoom, 'Location not set'))}</span></div>
            {context?.canSubmitReport && <CheckCircle2 className="student-verified-icon" size={18} />}
          </div>}
          {context && <StudentNotice tone={context.canSubmitReport ? 'success' : 'warning'}>{context.attendanceMessage}</StudentNotice>}
          <form className="student-form student-report-form" onSubmit={(event) => void submitReport(event)}>
            <div className="student-form-grid">
              <label className="student-field">
                <span>Issue type</span>
                <select onChange={(event) => setIssueType(event.target.value)} value={issueType}>
                  {issueTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <label className="student-field">
                <span>Priority</span>
                <select onChange={(event) => setPriority(event.target.value)} value={priority}>
                  {priorities.map((value) => <option key={value}>{value}</option>)}
                </select>
              </label>
            </div>
            <label className="student-field">
              <span>Describe the issue <b aria-hidden="true">*</b></span>
              <textarea maxLength={3000} onChange={(event) => setDescription(event.target.value)} placeholder="Tell us what happened and when you noticed it." required rows={5} value={description} />
              <small>{description.length}/3,000 characters</small>
            </label>
            <button className="student-button is-primary student-submit-button" disabled={submitting || contextLoading || !context?.canSubmitReport || !reportTargets.length} type="submit"><Send size={15} />{submitting ? 'Submitting…' : 'Submit report'}</button>
          </form>
        </StudentPanel>
      ) : (
        <StudentPanel className="student-reports-panel" description="Check the status and details of issues you have reported." title="My issue reports">
          <div className="student-toolbar">
            <label className="student-search"><Search size={16} /><input onChange={(event) => { setPage(1); setReportQuery(event.target.value) }} placeholder="Search reports by equipment or issue" value={reportQuery} /></label>
            <label className="student-filter"><span>Status</span><select onChange={(event) => { setPage(1); setReportStatus(event.target.value) }} value={reportStatus}><option value="all">All statuses</option><option value="in review">In review</option><option value="in progress">In progress</option><option value="resolved">Resolved</option><option value="cancelled">Cancelled</option></select></label>
          </div>
          {reportsLoading ? <StudentLoading label="Loading your issue reports…" /> : pageReports.length ? (
            <div className="student-table-wrap">
              <table className="student-table">
                <thead><tr><th>Equipment</th><th>Issue</th><th>Reported</th><th>Status</th><th>Details</th><th>Action</th></tr></thead>
                <tbody>
                  {pageReports.map((report) => {
                    const id = studentText(report.id)
                    const canCancel = isOpenReport(report)
                    return (
                      <tr key={id || `${studentEquipmentId(report)}-${studentText(report.dateReported)}`}>
                        <td><strong>{studentEquipmentName(report)}</strong><small>{studentEquipmentId(report)}</small></td>
                        <td>{studentText(studentField(report, 'issueTitle', 'category'), 'Equipment issue')}</td>
                        <td>{studentFormatDate(studentField(report, 'dateReported', 'created_at', 'createdAt'))}</td>
                        <td><StudentStatus value={report.status} /></td>
                        <td className="student-cell-wrap">{studentText(report.description, '—')}</td>
                        <td>{canCancel && <button className="student-button is-danger is-compact" disabled={busyReport === id} onClick={() => void cancelReport(report)} type="button">{busyReport === id ? 'Cancelling…' : 'Cancel'}</button>}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <StudentEmpty title={reportQuery || reportStatus !== 'all' ? 'No reports match these filters' : 'No issue reports yet'} description="Reports you submit will be listed here." />
          )}
          <div className="student-pagination">
            <span>{filteredReports.length ? `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filteredReports.length)} of ${filteredReports.length}` : 'No reports to display'}</span>
            <div><button disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous</button><span>Page {page} of {pageCount}</span><button disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} type="button">Next</button></div>
          </div>
        </StudentPanel>
      )}
    </div>
  )
}


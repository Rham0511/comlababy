import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Archive, BookOpen, CalendarDays, CircleAlert, Clock3, GraduationCap, LoaderCircle, MapPin, Pencil, Plus, RotateCcw, UserRound, X } from 'lucide-react'
import { getErrorMessage, requestJson } from './computer-labs-api'

type LabOption = {
  name: string
  roomNumbers?: string[]
}

type Schedule = {
  id: number | string
  subject: string
  instructor: string
  instructorUserId?: number | string | null
  yearLevel?: string
  section?: string
  laboratoryRoom: string
  campus?: string
  dayOfWeek: string
  startTime: string
  endTime: string
  status?: string
  scheduleColor?: string
  qrEnabled?: boolean
  classListCount?: number
  classSections?: string[]
}

type Instructor = {
  id: string
  accountId: string
  name: string
  campus: string
}

type ScheduleForm = {
  subject: string
  instructorId: string
  laboratoryRoom: string
  dayOfWeek: string
  startTime: string
  endTime: string
  yearLevel: string
  section: string
  scheduleColor: string
  qrEnabled: boolean
}

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const scheduleDays = [...weekdays, 'Saturday', 'Sunday']
const timeStart = 7 * 60 + 30
const timeEnd = 18 * 60
const slotMinutes = 30
const rowHeight = 32
const slotCount = (timeEnd - timeStart) / slotMinutes
const timeOptions = Array.from({ length: slotCount + 1 }, (_, index) => {
  const totalMinutes = timeStart + index * slotMinutes
  const hour = Math.floor(totalMinutes / 60)
  const minute = totalMinutes % 60
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
})
const yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year']
const sections = ['F1', 'F2', 'F3']

const emptyForm: ScheduleForm = {
  subject: '',
  instructorId: '',
  laboratoryRoom: '',
  dayOfWeek: 'Monday',
  startTime: '7:30 AM',
  endTime: '9:00 AM',
  yearLevel: '1st Year',
  section: 'F1',
  scheduleColor: '#16834b',
  qrEnabled: false,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseScheduleRecord(item: Record<string, unknown>): Schedule | null {
  const id = item.id
  if ((typeof id !== 'string' && typeof id !== 'number') || (typeof id === 'number' && !Number.isFinite(id))) return null
  const instructorUserId = item.instructorUserId
  const classListCount = Number(item.classListCount || 0)
  return {
    id,
    subject: String(item.subject || ''),
    instructor: String(item.instructor || ''),
    instructorUserId: typeof instructorUserId === 'string' || typeof instructorUserId === 'number' ? instructorUserId : null,
    laboratoryRoom: String(item.laboratoryRoom || ''),
    dayOfWeek: String(item.dayOfWeek || ''),
    startTime: String(item.startTime || ''),
    endTime: String(item.endTime || ''),
    yearLevel: String(item.yearLevel || ''),
    section: String(item.section || ''),
    campus: String(item.campus || ''),
    status: String(item.status || 'Confirmed'),
    scheduleColor: String(item.scheduleColor || ''),
    qrEnabled: Boolean(item.qrEnabled),
    classListCount: Number.isFinite(classListCount) ? classListCount : 0,
    classSections: Array.isArray(item.classSections) ? item.classSections.map(String) : [],
  }
}

function normalizeTime(value: string | null | undefined) {
  const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i)
  if (!match) return ''
  let hour = Number(match[1])
  const minute = Number(match[2])
  if (minute > 59) return ''
  if (match[3]) {
    if (hour < 1 || hour > 12) return ''
    if (match[3].toUpperCase() === 'AM' && hour === 12) hour = 0
    if (match[3].toUpperCase() === 'PM' && hour !== 12) hour += 12
  } else if (hour > 23) {
    return ''
  }
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

function timeToMinutes(value: string | null | undefined) {
  const formatted = normalizeTime(value)
  const match = formatted.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2])
  if (match[3] === 'AM' && hour === 12) hour = 0
  if (match[3] === 'PM' && hour !== 12) hour += 12
  return hour * 60 + minute
}

function formatTime(value: string | null | undefined) {
  const formatted = normalizeTime(value)
  return formatted || String(value || '—')
}

function labLabel(name: string, room: string) {
  const normalizedName = name.trim().toLocaleLowerCase()
  const normalizedRoom = room.trim().toLocaleLowerCase()
  return !normalizedRoom || normalizedName.includes(normalizedRoom) ? name.trim() : `${name.trim()} — ${room.trim()}`
}

function getInstructorId(schedule: Schedule, instructors: Instructor[]) {
  const linked = instructors.find((instructor) => String(instructor.accountId) === String(schedule.instructorUserId || ''))
  if (linked) return linked.id
  return instructors.find((instructor) =>
    instructor.name.trim().toLocaleLowerCase() === schedule.instructor.trim().toLocaleLowerCase() &&
    (!schedule.campus || !instructor.campus || instructor.campus.toLocaleLowerCase() === schedule.campus.toLocaleLowerCase()),
  )?.id || ''
}

function getScheduleColor(value: string | undefined) {
  return /^#[\da-f]{6}$/i.test(String(value || '')) ? String(value) : '#16834b'
}

function getScheduleDisplayColor(value: string | undefined) {
  const color = getScheduleColor(value)
  const channels: [number, number, number] = [
    parseInt(color.slice(1, 3), 16) / 255,
    parseInt(color.slice(3, 5), 16) / 255,
    parseInt(color.slice(5, 7), 16) / 255,
  ]
  const max = Math.max(...channels)
  const min = Math.min(...channels)
  const lightness = (max + min) / 2
  if (lightness < 0.74) return color

  const delta = max - min
  let hue = 0
  let saturation = 0
  if (delta > 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1))
    if (max === channels[0]) hue = 60 * (((channels[1] - channels[2]) / delta) % 6)
    else if (max === channels[1]) hue = 60 * ((channels[2] - channels[0]) / delta + 2)
    else hue = 60 * ((channels[0] - channels[1]) / delta + 4)
    if (hue < 0) hue += 360
  }

  const targetLightness = saturation < 0.08 ? 0.68 : 0.48
  const targetSaturation = saturation < 0.08 ? 0 : Math.max(saturation, 0.58)
  const chroma = (1 - Math.abs(2 * targetLightness - 1)) * targetSaturation
  const hueSegment = hue / 60
  const secondary = chroma * (1 - Math.abs((hueSegment % 2) - 1))
  const rgb: [number, number, number] = hueSegment < 1 ? [chroma, secondary, 0]
    : hueSegment < 2 ? [secondary, chroma, 0]
      : hueSegment < 3 ? [0, chroma, secondary]
        : hueSegment < 4 ? [0, secondary, chroma]
          : hueSegment < 5 ? [secondary, 0, chroma]
            : [chroma, 0, secondary]
  const offset = targetLightness - chroma / 2
  return `#${rgb.map((channel) => Math.round((channel + offset) * 255).toString(16).padStart(2, '0')).join('')}`
}

function getScheduleTextColor(value: string) {
  const color = getScheduleColor(value)
  const channels: [number, number, number] = [
    parseInt(color.slice(1, 3), 16) / 255,
    parseInt(color.slice(3, 5), 16) / 255,
    parseInt(color.slice(5, 7), 16) / 255,
  ]
  const linearize = (channel: number) => channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
  const luminance = linearize(channels[0]) * 0.2126 + linearize(channels[1]) * 0.7152 + linearize(channels[2]) * 0.0722
  const darkContrast = (luminance + 0.05) / 0.056
  const lightContrast = 1.05 / (luminance + 0.05)
  return darkContrast >= lightContrast ? '#07140e' : '#ffffff'
}

function getEventLanes(schedules: Schedule[]) {
  const entries = schedules.map((schedule) => ({
    schedule,
    start: timeToMinutes(schedule.startTime),
    end: timeToMinutes(schedule.endTime),
    lane: 0,
  })).filter((entry): entry is typeof entry & { start: number; end: number } =>
    entry.start !== null && entry.end !== null && entry.end > entry.start,
  ).sort((left, right) => left.start - right.start || left.end - right.end)
  const lanes = new Map<string, { lane: number; laneCount: number }>()
  let cluster: typeof entries = []
  let clusterEnd = -1

  const placeCluster = () => {
    if (!cluster.length) return
    const laneEnds: number[] = []
    cluster.forEach((entry) => {
      let lane = laneEnds.findIndex((laneEnd) => laneEnd <= entry.start)
      if (lane < 0) lane = laneEnds.length
      laneEnds[lane] = entry.end
      entry.lane = lane
    })
    cluster.forEach((entry) => lanes.set(String(entry.schedule.id), { lane: entry.lane, laneCount: laneEnds.length }))
    cluster = []
    clusterEnd = -1
  }

  entries.forEach((entry) => {
    if (cluster.length && entry.start >= clusterEnd) placeCluster()
    cluster.push(entry)
    clusterEnd = Math.max(clusterEnd, entry.end)
  })
  placeCluster()
  return lanes
}

function matchesInstructor(schedule: Schedule, instructor: Instructor) {
  if (schedule.instructorUserId) return String(schedule.instructorUserId) === instructor.accountId
  return schedule.instructor.trim().toLocaleLowerCase() === instructor.name.trim().toLocaleLowerCase()
}

function getDayName() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long' })
}

export default function ComputerLabSchedules({ labs }: { labs: LabOption[] }) {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [instructors, setInstructors] = useState<Instructor[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedLab, setSelectedLab] = useState('')
  const [selectedInstructor, setSelectedInstructor] = useState('')
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null)
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<ScheduleForm>(emptyForm)
  const [classListFile, setClassListFile] = useState<File | null>(null)

  const loadData = useCallback(async () => {
    const [schedulePayload, instructorPayload] = await Promise.all([
      requestJson<unknown>('/api/laboratory-schedules', { cache: 'no-store' }),
      requestJson<unknown>('/api/laboratory-schedule-instructors', { cache: 'no-store' }),
    ])
    if (!Array.isArray(schedulePayload) || !Array.isArray(instructorPayload)) {
      throw new Error('The schedule data could not be read.')
    }
    const scheduleRecords = schedulePayload.filter(isRecord)
      .map(parseScheduleRecord)
      .filter((item): item is Schedule => item !== null)
    const instructorRecords = instructorPayload.filter(isRecord).map((item) => ({
      id: String(item.id || ''),
      accountId: String(item.accountId || ''),
      name: String(item.name || '').trim(),
      campus: String(item.campus || '').trim(),
    })).filter((item) => item.id && item.accountId && item.name)

    return { schedules: scheduleRecords, instructors: instructorRecords }
  }, [])

  useEffect(() => {
    let active = true
    void loadData()
      .then((data) => {
        if (active) {
          setSchedules(data.schedules)
          setInstructors(data.instructors)
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setSchedules([])
          setInstructors([])
          setError(getErrorMessage(loadError))
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadData])

  async function refreshSchedules() {
    setLoading(true)
    setError('')
    try {
      const data = await loadData()
      setSchedules(data.schedules)
      setInstructors(data.instructors)
    } catch (loadError) {
      setSchedules([])
      setInstructors([])
      setError(getErrorMessage(loadError))
    } finally {
      setLoading(false)
    }
  }

  const labOptions = useMemo(() => {
    const options = labs.flatMap((lab) => {
      const rooms = lab.roomNumbers?.length ? lab.roomNumbers : ['']
      return rooms.map((room) => {
        const label = labLabel(lab.name, room)
        return { value: label, label }
      })
    })
    schedules.forEach((schedule) => {
      if (schedule.laboratoryRoom && !options.some((option) => option.value === schedule.laboratoryRoom)) {
        options.push({ value: schedule.laboratoryRoom, label: schedule.laboratoryRoom })
      }
    })
    return options
  }, [labs, schedules])

  const activeLab = selectedLab || labOptions[0]?.value || 'all'
  const filteredSchedules = useMemo(() => schedules.filter((schedule) => {
    const matchesLab = activeLab === 'all' || schedule.laboratoryRoom === activeLab
    const instructor = instructors.find((item) => item.id === selectedInstructor)
    const matchesSelectedInstructor = !instructor || matchesInstructor(schedule, instructor)
    return matchesLab && matchesSelectedInstructor
  }), [activeLab, instructors, schedules, selectedInstructor])

  const weekendSchedules = useMemo(
    () => filteredSchedules.filter((schedule) => ['saturday', 'sunday'].includes(schedule.dayOfWeek.toLocaleLowerCase())),
    [filteredSchedules],
  )
  const todayCount = useMemo(() => schedules.filter((schedule) => schedule.dayOfWeek.toLocaleLowerCase() === getDayName().toLocaleLowerCase()).length, [schedules])

  function openCreateForm() {
    setEditingSchedule(null)
    setForm({
      ...emptyForm,
      instructorId: instructors.length === 1 ? instructors[0].id : '',
      laboratoryRoom: labOptions[0]?.value || '',
    })
    setClassListFile(null)
    setError('')
    setFormOpen(true)
  }

  function openEditForm(schedule: Schedule) {
    setEditingSchedule(schedule)
    setForm({
      subject: schedule.subject,
      instructorId: getInstructorId(schedule, instructors),
      laboratoryRoom: schedule.laboratoryRoom,
      dayOfWeek: schedule.dayOfWeek,
      startTime: normalizeTime(schedule.startTime) || timeOptions[0],
      endTime: normalizeTime(schedule.endTime) || timeOptions[3],
      yearLevel: schedule.yearLevel || yearLevels[0],
      section: schedule.section || sections[0],
      scheduleColor: getScheduleColor(schedule.scheduleColor),
      qrEnabled: Boolean(schedule.qrEnabled),
    })
    setClassListFile(null)
    setSelectedSchedule(null)
    setError('')
    setFormOpen(true)
  }

  async function submitSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const start = timeToMinutes(form.startTime)
      const end = timeToMinutes(form.endTime)
      if (start === null || end === null || end <= start) {
        throw new Error('Choose an end time later than the start time.')
      }
      const payload = {
        ...form,
        subject: form.subject.trim(),
        status: editingSchedule?.status || 'Confirmed',
      }
      let body: BodyInit
      if (classListFile) {
        const formData = new FormData()
        Object.entries(payload).forEach(([key, value]) => {
          if (key !== 'qrEnabled' || value) formData.append(key, String(value))
        })
        formData.append('classListFile', classListFile)
        body = formData
      } else {
        body = JSON.stringify(payload)
      }
      if (editingSchedule) {
        await requestJson(`/api/laboratory-schedules/${encodeURIComponent(String(editingSchedule.id))}`, { method: 'PUT', body })
      } else {
        await requestJson('/api/laboratory-schedules', { method: 'POST', body })
      }
      setFormOpen(false)
      setNotice(editingSchedule ? 'Schedule updated successfully.' : 'Schedule created successfully.')
      await refreshSchedules()
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function archiveSchedule(schedule: Schedule) {
    if (!window.confirm(`Archive "${schedule.subject}"? It can be restored from Archived Records.`)) return
    setError('')
    setNotice('')
    try {
      await requestJson(`/api/archive/laboratory-schedule/${encodeURIComponent(String(schedule.id))}`, { method: 'POST' })
      setSelectedSchedule(null)
      setNotice('Schedule archived successfully.')
      await refreshSchedules()
    } catch (archiveError) {
      setError(getErrorMessage(archiveError))
    }
  }

  return (
    <>
      <section className="clf-schedule-panel" aria-label="Laboratory schedules">
        <header className="clf-schedule-heading">
          <div>
            <span className="clf-eyebrow">Campus timetable</span>
            <h2>Weekly laboratory schedule</h2>
            <p>Review and manage scheduled classes by laboratory and instructor.</p>
          </div>
          <button className="clf-button clf-button-primary" type="button" onClick={openCreateForm} disabled={!labOptions.length || !instructors.length}>
            <Plus size={16} /> Add Schedule
          </button>
        </header>

        <div className="clf-schedule-stats" aria-label="Schedule summary">
          <article><span><CalendarDays size={16} /></span><div><small>Active schedules</small><strong>{loading ? '—' : schedules.length}</strong></div></article>
          <article><span><Clock3 size={16} /></span><div><small>Classes today</small><strong>{loading ? '—' : todayCount}</strong></div></article>
          <article><span><MapPin size={16} /></span><div><small>Laboratories</small><strong>{loading ? '—' : new Set(schedules.map((schedule) => schedule.laboratoryRoom).filter(Boolean)).size}</strong></div></article>
        </div>

        <div className="clf-schedule-toolbar">
          <label>
            <span>Laboratory</span>
            <select value={activeLab} onChange={(event) => setSelectedLab(event.target.value)} aria-label="Filter schedules by laboratory">
              <option value="all">All laboratories</option>
              {labOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label>
            <span>Instructor</span>
            <select value={selectedInstructor} onChange={(event) => setSelectedInstructor(event.target.value)} aria-label="Filter schedules by instructor">
              <option value="">All instructors</option>
              {instructors.map((instructor) => <option value={instructor.id} key={instructor.id}>{instructor.name}</option>)}
            </select>
          </label>
          <div className="clf-schedule-toolbar-actions">
            <span role="status" aria-live="polite">{loading ? 'Loading schedules…' : `${filteredSchedules.length} ${filteredSchedules.length === 1 ? 'schedule' : 'schedules'}`}</span>
            <button className="clf-button clf-button-quiet" type="button" onClick={refreshSchedules} disabled={loading} aria-label="Refresh schedules">
              <RotateCcw size={15} className={loading ? 'clf-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {error && !formOpen && <p className="clf-alert clf-alert-error" role="alert"><CircleAlert size={16} />{error}</p>}
        {notice && <p className="clf-alert clf-alert-success" role="status">{notice}</p>}

        <div className="clf-calendar-scroll">
          <div className="clf-calendar" aria-label="Weekly schedule calendar">
            <div className="clf-calendar-header">
              <div className="clf-calendar-day-heading clf-calendar-time-heading">Time</div>
              {weekdays.map((day) => <div className={`clf-calendar-day-heading${day === getDayName() ? ' is-today' : ''}`} key={day}>{day}</div>)}
            </div>
            <div className="clf-calendar-body" style={{ height: `${slotCount * rowHeight}px` }}>
              <div className="clf-calendar-time-column">
                {Array.from({ length: slotCount }, (_, index) => {
                  const minutes = timeStart + index * slotMinutes
                  const hour = Math.floor(minutes / 60)
                  const label = `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
                  return <div className="clf-calendar-time" key={minutes}>{label}</div>
                })}
                <div className="clf-calendar-time clf-calendar-time-end">{timeOptions[slotCount]}</div>
              </div>
              {weekdays.map((day, dayIndex) => {
                const daySchedules = filteredSchedules.filter((schedule) => schedule.dayOfWeek.toLocaleLowerCase() === day.toLocaleLowerCase())
                const eventLanes = getEventLanes(daySchedules)
                return (
                  <div className={`clf-calendar-day-column${day === getDayName() ? ' is-today' : ''}`} style={{ gridColumn: dayIndex + 2 }} key={day} aria-label={day}>
                    {daySchedules.map((schedule) => {
                      const start = timeToMinutes(schedule.startTime)
                      const end = timeToMinutes(schedule.endTime)
                      if (start === null || end === null || end <= start || end <= timeStart || start >= timeEnd) return null
                      const visibleStart = Math.max(start, timeStart)
                      const visibleEnd = Math.min(end, timeEnd)
                      const top = ((visibleStart - timeStart) / slotMinutes) * rowHeight + 2
                      const height = Math.max(rowHeight - 4, ((visibleEnd - visibleStart) / slotMinutes) * rowHeight - 4)
                      const compact = height < rowHeight * 2
                      const lane = eventLanes.get(String(schedule.id)) || { lane: 0, laneCount: 1 }
                      const laneWidth = 100 / lane.laneCount
                      const scheduleColor = getScheduleDisplayColor(schedule.scheduleColor)
                      return (
                        <button
                          className={`clf-calendar-event${compact ? ' is-compact' : ''}`}
                          style={{
                            top: `${top}px`,
                            height: `${height}px`,
                            left: `calc(${lane.lane * laneWidth}% + 3px)`,
                            width: `calc(${laneWidth}% - 6px)`,
                            backgroundColor: scheduleColor,
                            color: getScheduleTextColor(scheduleColor),
                            borderColor: getScheduleTextColor(scheduleColor) === '#ffffff' ? 'rgba(255,255,255,.55)' : 'rgba(7,20,14,.42)',
                          }}
                          type="button"
                          key={schedule.id}
                          onClick={() => setSelectedSchedule(schedule)}
                          title={`${schedule.subject} · ${schedule.instructor} · ${formatTime(schedule.startTime)}–${formatTime(schedule.endTime)}`}
                          aria-label={`${schedule.subject}, ${schedule.instructor}, ${day}, ${formatTime(schedule.startTime)} to ${formatTime(schedule.endTime)}`}
                        >
                          <div className="clf-calendar-event-title"><strong><BookOpen size={13} aria-hidden="true" />{schedule.subject || 'Laboratory class'}</strong></div>
                          {!compact && <span className="clf-calendar-event-cohort"><GraduationCap size={12} aria-hidden="true" />{[schedule.yearLevel, schedule.section].filter(Boolean).join(' · ') || 'Class section not specified'}</span>}
                          <small className="clf-calendar-event-time"><Clock3 size={12} aria-hidden="true" />{formatTime(schedule.startTime)}–{formatTime(schedule.endTime)}</small>
                          {!compact && <small className="clf-calendar-event-meta"><UserRound size={12} aria-hidden="true" />{schedule.instructor || 'Instructor not assigned'}</small>}
                          {!compact && <small className="clf-calendar-event-meta"><MapPin size={12} aria-hidden="true" />{schedule.laboratoryRoom || 'Laboratory not specified'}</small>}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
              {!loading && !error && filteredSchedules.length === 0 && (
                <div className="clf-calendar-empty" role="status">
                  <CalendarDays size={20} />
                  <strong>{schedules.length ? 'No schedules match these filters.' : 'No laboratory schedules yet.'}</strong>
                  <span>{schedules.length ? 'Choose a different laboratory or instructor.' : 'Add a schedule to populate the weekly timetable.'}</span>
                </div>
              )}
              {loading && <div className="clf-calendar-loading" role="status"><LoaderCircle className="clf-spin" size={18} /> Loading the weekly timetable…</div>}
            </div>
          </div>
        </div>
        {weekendSchedules.length > 0 && (
          <section className="clf-weekend-schedules" aria-label="Weekend laboratory schedules">
            <div className="clf-weekend-heading"><h3>Weekend schedules</h3><span>{weekendSchedules.length} {weekendSchedules.length === 1 ? 'class' : 'classes'}</span></div>
            <div className="clf-weekend-grid">
              {['Saturday', 'Sunday'].map((day) => {
                const daySchedules = weekendSchedules.filter((schedule) => schedule.dayOfWeek.toLocaleLowerCase() === day.toLocaleLowerCase())
                return (
                  <section className="clf-weekend-day" key={day} aria-label={`${day} schedules`}>
                    <h4>{day}<span>{daySchedules.length}</span></h4>
                    {daySchedules.length ? daySchedules.map((schedule) => {
                      const scheduleColor = getScheduleDisplayColor(schedule.scheduleColor)
                      const textColor = getScheduleTextColor(scheduleColor)
                      return (
                        <button
                          className="clf-weekend-event"
                          style={{
                            backgroundColor: scheduleColor,
                            color: textColor,
                            borderColor: textColor === '#ffffff' ? 'rgba(255,255,255,.55)' : 'rgba(7,20,14,.42)',
                          }}
                          type="button"
                          key={schedule.id}
                          onClick={() => setSelectedSchedule(schedule)}
                        >
                          <div className="clf-weekend-event-title"><strong><BookOpen size={14} aria-hidden="true" />{schedule.subject || 'Laboratory class'}</strong></div>
                          <span className="clf-weekend-event-meta"><Clock3 size={13} aria-hidden="true" />{formatTime(schedule.startTime)}–{formatTime(schedule.endTime)}</span>
                          <span className="clf-weekend-event-meta"><MapPin size={13} aria-hidden="true" />{schedule.laboratoryRoom || 'Laboratory not specified'}</span>
                          <small className="clf-weekend-event-meta"><UserRound size={13} aria-hidden="true" />{schedule.instructor || 'Instructor not assigned'}</small>
                        </button>
                      )
                    }) : <p>No classes scheduled.</p>}
                  </section>
                )
              })}
            </div>
          </section>
        )}
      </section>

      {selectedSchedule && (
        <div className="clf-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedSchedule(null) }}>
          <section
            className="clf-dialog clf-schedule-details"
            style={{ borderTopColor: getScheduleDisplayColor(selectedSchedule.scheduleColor) }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="clf-schedule-details-title"
          >
            <header>
              <div className="clf-schedule-detail-title">
                <span className="clf-schedule-detail-icon" style={{ color: getScheduleDisplayColor(selectedSchedule.scheduleColor) }}><CalendarDays size={19} /></span>
                <div><span className="clf-eyebrow">Schedule details</span><h2 id="clf-schedule-details-title">{selectedSchedule.subject || 'Laboratory class'}</h2></div>
              </div>
              <button type="button" className="clf-icon-button" aria-label="Close schedule details" onClick={() => setSelectedSchedule(null)}><X size={19} /></button>
            </header>
            <div
              className="clf-schedule-detail-summary"
              style={{
                backgroundColor: `color-mix(in srgb, ${getScheduleDisplayColor(selectedSchedule.scheduleColor)} 12%, var(--clf-panel))`,
                borderLeftColor: getScheduleDisplayColor(selectedSchedule.scheduleColor),
              }}
            >
              <div className="clf-schedule-detail-time">
                <Clock3 size={17} />
                <div><span>Class time</span><strong>{selectedSchedule.dayOfWeek}</strong><small>{formatTime(selectedSchedule.startTime)}–{formatTime(selectedSchedule.endTime)}</small></div>
              </div>
              <span className="clf-schedule-status">{selectedSchedule.status || 'Confirmed'}</span>
            </div>
            <dl className="clf-schedule-detail-grid">
              <div><dt>Instructor</dt><dd><UserRound size={14} />{selectedSchedule.instructor || 'Not assigned'}</dd></div>
              <div><dt>Laboratory</dt><dd><MapPin size={14} />{selectedSchedule.laboratoryRoom || 'Not specified'}</dd></div>
              <div><dt>Year / section</dt><dd>{[selectedSchedule.yearLevel, selectedSchedule.section].filter(Boolean).join(' · ') || 'Not specified'}</dd></div>
              <div><dt>Class list</dt><dd>{selectedSchedule.classListCount || 0} enrolled</dd></div>
              <div><dt>Attendance QR</dt><dd>{selectedSchedule.qrEnabled ? 'Enabled' : 'Disabled'}</dd></div>
            </dl>
            <footer>
              <button className="clf-button clf-button-danger" type="button" onClick={() => void archiveSchedule(selectedSchedule)}><Archive size={15} /> Archive</button>
              <button className="clf-button clf-button-quiet" type="button" onClick={() => openEditForm(selectedSchedule)}><Pencil size={15} /> Edit schedule</button>
            </footer>
          </section>
        </div>
      )}

      {formOpen && (
        <div className="clf-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setFormOpen(false) }}>
          <section className="clf-dialog clf-schedule-form" role="dialog" aria-modal="true" aria-labelledby="clf-schedule-form-title">
            <header>
              <div><span className="clf-eyebrow">{editingSchedule ? 'Update timetable' : 'New timetable entry'}</span><h2 id="clf-schedule-form-title">{editingSchedule ? 'Edit Schedule' : 'Add Lab Schedule'}</h2></div>
              <button type="button" className="clf-icon-button" aria-label="Close schedule form" onClick={() => setFormOpen(false)} disabled={saving}><X size={19} /></button>
            </header>
            <form onSubmit={submitSchedule}>
              <div className="clf-schedule-form-grid">
                <label>Subject / course<input required maxLength={160} value={form.subject} onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))} placeholder="e.g. Circuit Design" /></label>
                <label>Instructor<select required value={form.instructorId} onChange={(event) => setForm((current) => ({ ...current, instructorId: event.target.value }))}><option value="">Select faculty</option>{instructors.map((instructor) => <option value={instructor.id} key={instructor.id}>{instructor.name}</option>)}</select></label>
                <label>Laboratory<select required value={form.laboratoryRoom} onChange={(event) => setForm((current) => ({ ...current, laboratoryRoom: event.target.value }))}><option value="">Select laboratory</option>{labOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>
                <label>Weekly day<select required value={form.dayOfWeek} onChange={(event) => setForm((current) => ({ ...current, dayOfWeek: event.target.value }))}>{scheduleDays.map((day) => <option value={day} key={day}>{day}</option>)}</select></label>
                <label>Year level<select required value={form.yearLevel} onChange={(event) => setForm((current) => ({ ...current, yearLevel: event.target.value }))}>{yearLevels.map((year) => <option value={year} key={year}>{year}</option>)}</select></label>
                <label>Section<select required value={form.section} onChange={(event) => setForm((current) => ({ ...current, section: event.target.value }))}>{sections.map((section) => <option value={section} key={section}>{section}</option>)}</select></label>
                <label>Start time<select required value={form.startTime} onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))}>{timeOptions.map((time) => <option value={time} key={time}>{time}</option>)}</select></label>
                <label>End time<select required value={form.endTime} onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))}>{timeOptions.map((time) => <option value={time} key={time}>{time}</option>)}</select></label>
                <label className="clf-schedule-color-field">Schedule color<span><input type="color" value={form.scheduleColor} onChange={(event) => setForm((current) => ({ ...current, scheduleColor: event.target.value }))} aria-label="Schedule color" /><strong>{form.scheduleColor.toUpperCase()}</strong></span></label>
                <label className="clf-schedule-file-field">Student class list <span>Optional · .xlsx, .xls, or .csv</span><input type="file" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={(event) => setClassListFile(event.target.files?.[0] || null)} /></label>
                <label className="clf-schedule-qr-field"><input type="checkbox" checked={form.qrEnabled} onChange={(event) => setForm((current) => ({ ...current, qrEnabled: event.target.checked }))} /> Enable attendance QR for this schedule</label>
              </div>
              {error && <p className="clf-alert clf-alert-error" role="alert"><CircleAlert size={16} />{error}</p>}
              <footer>
                <button className="clf-button clf-button-quiet" type="button" disabled={saving} onClick={() => setFormOpen(false)}>Cancel</button>
                <button className="clf-button clf-button-primary" type="submit" disabled={saving}>{saving ? <LoaderCircle className="clf-spin" size={16} /> : <Plus size={16} />}{editingSchedule ? 'Save changes' : 'Create schedule'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  )
}

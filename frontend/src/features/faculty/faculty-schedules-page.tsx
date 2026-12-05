import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, Filter, Search, X } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyEmpty, FacultyLoading, FacultyStatus } from './faculty-ui'
import { facultyText, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type Schedule = Record<string, unknown> & {
  id?: string | number
  subject?: string
  instructor?: string
  yearLevel?: string
  section?: string
  laboratoryRoom?: string
  campus?: string
  dayOfWeek?: string
  startTime?: string
  endTime?: string
  status?: string
  scheduleColor?: string
  classListCount?: number
  classSections?: string[]
  isOwnSchedule?: boolean
}

const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const weekendDays = ['Saturday', 'Sunday']
const allDays = [...weekDays, ...weekendDays]
const timetableSlotHeight = 20
const timetableAccents = ['#087f55', '#1683b8', '#10a15a', '#2779a8', '#d2a900']

function displayTime(value: unknown) {
  const raw = facultyText(value)
  const [hours, minutes] = raw.split(':').map(Number)
  if (!raw || !Number.isFinite(hours) || !Number.isFinite(minutes)) return raw || 'Time not set'
  const time = new Date()
  time.setHours(hours, minutes, 0, 0)
  return time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function timeInMinutes(value: unknown): number | null {
  const match = facultyText(value).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i)
  if (!match) return null
  let hours = Number(match[1])
  const minutes = Number(match[2])
  const meridiem = match[3]?.toUpperCase()
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || minutes > 59) return null
  if (meridiem) {
    if (hours < 1 || hours > 12) return null
    hours = (hours % 12) + (meridiem === 'PM' ? 12 : 0)
  }
  if (hours > 23) return null
  return hours * 60 + minutes
}

function formatTimeLabel(minutes: number) {
  const time = new Date()
  time.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0)
  return time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function toSchedules(value: unknown) {
  return Array.isArray(value) ? value.filter(isFacultyRecord) as Schedule[] : []
}

type PositionedSchedule = {
  schedule: Schedule
  start: number
  end: number
  lane: number
  laneCount: number
}

function layoutDaySchedules(schedules: Schedule[]): PositionedSchedule[] {
  const events = schedules.flatMap((schedule) => {
    const start = timeInMinutes(schedule.startTime)
    const end = timeInMinutes(schedule.endTime)
    return start !== null && end !== null && end > start
      ? [{ schedule, start, end, lane: 0, laneCount: 1 }]
      : []
  }).sort((left, right) => left.start - right.start || left.end - right.end)
  const positioned: PositionedSchedule[] = []
  let cluster: typeof events = []
  let laneEnds: number[] = []
  let clusterEnd = -1

  const finishCluster = () => {
    const laneCount = Math.max(laneEnds.length, 1)
    cluster.forEach((event) => positioned.push({ ...event, laneCount }))
    cluster = []
    laneEnds = []
    clusterEnd = -1
  }

  events.forEach((event) => {
    if (cluster.length && event.start >= clusterEnd) finishCluster()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= event.start)
    if (lane === -1) lane = laneEnds.length
    laneEnds[lane] = event.end
    clusterEnd = Math.max(clusterEnd, event.end)
    cluster.push({ ...event, lane })
  })
  if (cluster.length) finishCluster()
  return positioned
}

export default function FacultySchedulesPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const initializedLaboratory = useRef(false)
  const requestedScheduleId = useRef(new URLSearchParams(window.location.search).get('scheduleId'))
  const [search, setSearch] = useState('')
  const [laboratory, setLaboratory] = useState('all')
  const [section, setSection] = useState('all')
  const [yearLevel, setYearLevel] = useState('all')
  const [scheduleView, setScheduleView] = useState<'all' | 'mine'>('all')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [selectedMobileDay, setSelectedMobileDay] = useState(() => weekDays[(new Date().getDay() + 6) % 7] || 'Monday')
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null)
  const [weekStart] = useState(() => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
    return date
  })

  useEffect(() => {
    let active = true
    void requestFacultyJson<unknown>('/api/laboratory-schedules')
      .then((payload) => {
        if (!active) return
        const records = toSchedules(payload)
        setSchedules(records)
        if (!initializedLaboratory.current) {
          const firstLaboratory = [...new Set(records.map((schedule) => facultyText(schedule.laboratoryRoom)).filter(Boolean))]
            .sort((left, right) => left.localeCompare(right))[0]
          if (firstLaboratory) setLaboratory(firstLaboratory)
          initializedLaboratory.current = true
        }
      })
      .catch((loadError: unknown) => { if (active) setError(getFacultyErrorMessage(loadError)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshVersion])

  useEffect(() => {
    const requestedId = requestedScheduleId.current
    if (!requestedId) return
    const requestedSchedule = schedules.find((schedule) => String(schedule.id) === requestedId)
    if (requestedSchedule) {
      setSelectedSchedule(requestedSchedule)
      requestedScheduleId.current = null
    }
  }, [schedules])

  useEffect(() => {
    const handleRefresh = () => {
      setLoading(true)
      setError('')
      setRefreshVersion((version) => version + 1)
    }
    window.addEventListener('comlab:faculty-refresh', handleRefresh)
    return () => window.removeEventListener('comlab:faculty-refresh', handleRefresh)
  }, [])

  const laboratories = useMemo(() => [...new Set(
    schedules.map((schedule) => facultyText(schedule.laboratoryRoom)).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b)), [schedules])
  const sections = useMemo(() => [...new Set(
    schedules.flatMap((schedule) => [
      facultyText(schedule.section),
      ...(Array.isArray(schedule.classSections) ? schedule.classSections.map((item) => String(item)) : []),
    ]).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b)), [schedules])
  const yearLevels = useMemo(() => [...new Set(
    schedules.map((schedule) => facultyText(schedule.yearLevel)).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b)), [schedules])
  const visibleSchedules = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return schedules.filter((schedule) => {
      const fields = [
        schedule.subject,
        schedule.instructor,
        schedule.laboratoryRoom,
        schedule.campus,
        schedule.yearLevel,
        schedule.section,
        ...(Array.isArray(schedule.classSections) ? schedule.classSections : []),
      ].map((value) => String(value || '').toLocaleLowerCase())
      if (term && !fields.some((value) => value.includes(term))) return false
      if (laboratory !== 'all' && schedule.laboratoryRoom !== laboratory) return false
      if (section !== 'all' && schedule.section !== section && !schedule.classSections?.includes(section)) return false
      if (yearLevel !== 'all' && facultyText(schedule.yearLevel) !== yearLevel) return false
      if (scheduleView === 'mine' && !schedule.isOwnSchedule) return false
      return true
    }).sort((left, right) => {
      const dayOrder = allDays.indexOf(facultyText(left.dayOfWeek))
        - allDays.indexOf(facultyText(right.dayOfWeek))
      const timeOrder = (timeInMinutes(left.startTime) ?? Number.MAX_SAFE_INTEGER)
        - (timeInMinutes(right.startTime) ?? Number.MAX_SAFE_INTEGER)
      return dayOrder || timeOrder
    })
  }, [laboratory, schedules, scheduleView, search, section, yearLevel])
  const displayedDays = [...weekDays, ...weekendDays.filter((day) => visibleSchedules.some(
    (schedule) => facultyText(schedule.dayOfWeek).toLowerCase() === day.toLowerCase(),
  ))]
  const activeMobileDay = displayedDays.includes(selectedMobileDay) ? selectedMobileDay : displayedDays[0]
  const validTimes = visibleSchedules.flatMap((schedule) => {
    const start = timeInMinutes(schedule.startTime)
    const end = timeInMinutes(schedule.endTime)
    return start !== null && end !== null && end > start ? [start, end] : []
  })
  const timelineStart = Math.min(7 * 60 + 30, Math.floor(Math.min(...validTimes, 7 * 60 + 30) / 30) * 30)
  const timelineEnd = Math.max(18 * 60, Math.ceil(Math.max(...validTimes, 18 * 60) / 30) * 30)
  const timelineSlotCount = Math.ceil((timelineEnd - timelineStart) / 30)
  const timelineHeight = timelineSlotCount * timetableSlotHeight
  const timelineTimes = Array.from({ length: timelineSlotCount + 1 }, (_, index) => timelineStart + index * 30)

  return (
    <main className="faculty-feature">
      {error && <FacultyAlert>{error}</FacultyAlert>}
      <FacultyCard
        title="Weekly schedule map"
        description="View laboratory schedules by day and time."
      >
        <div className="faculty-timetable-filters">
          <div className="faculty-timetable-filter-toolbar">
            <button
              aria-controls="faculty-timetable-filter-panel"
              aria-expanded={filtersOpen}
              className={`faculty-timetable-filter-toggle${filtersOpen ? ' is-open' : ''}`}
              onClick={() => setFiltersOpen((open) => !open)}
              type="button"
            >
              <Filter size={15} aria-hidden="true" />
              Filters
              <ChevronDown className="faculty-timetable-filter-chevron" size={15} aria-hidden="true" />
            </button>
            <span className="faculty-timetable-count">
              {loading ? 'Loading…' : `${visibleSchedules.length} ${visibleSchedules.length === 1 ? 'schedule' : 'schedules'} shown`}
            </span>
          </div>
          <div
            className="faculty-timetable-primary-filters"
            hidden={!filtersOpen}
            id="faculty-timetable-filter-panel"
          >
            <div className="faculty-search-wrap">
              <Search size={15} aria-hidden="true" />
              <input className="faculty-search-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search subject, room, instructor…" aria-label="Search schedules" />
            </div>
            <label className="faculty-field faculty-timetable-filter-field">
              <span>Laboratory</span>
              <select value={laboratory} onChange={(event) => setLaboratory(event.target.value)}>
                <option value="all">All laboratories</option>
                {laboratories.map((item) => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
            <label className="faculty-field faculty-timetable-filter-field faculty-timetable-view-filter">
              <span>View schedules</span>
              <select value={scheduleView} onChange={(event) => setScheduleView(event.target.value as 'all' | 'mine')}>
                <option value="all">All schedules</option>
                <option value="mine">My schedules</option>
              </select>
            </label>
            <label className="faculty-field faculty-timetable-filter-field">
              <span>Year level</span>
              <select value={yearLevel} onChange={(event) => setYearLevel(event.target.value)}>
                <option value="all">All year levels</option>
                {yearLevels.map((item) => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
            <label className="faculty-field faculty-timetable-filter-field">
              <span>Section</span>
              <select value={section} onChange={(event) => setSection(event.target.value)}>
                <option value="all">All sections</option>
                {sections.map((item) => <option value={item} key={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </div>

        {loading && <FacultyLoading label="Loading laboratory schedules…" />}
        {!loading && visibleSchedules.length === 0 && <FacultyEmpty>No laboratory schedules match these filters.</FacultyEmpty>}
        {!loading && visibleSchedules.length > 0 && (
          <>
            <div className="faculty-timetable-mobile-days" role="tablist" aria-label="Choose schedule day">
              {displayedDays.map((day) => {
                const dayCount = visibleSchedules.filter((schedule) => facultyText(schedule.dayOfWeek).toLowerCase() === day.toLowerCase()).length
                const selected = day === activeMobileDay
                return (
                  <button
                    className={`faculty-timetable-mobile-day${selected ? ' is-selected' : ''}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    key={day}
                    onClick={() => setSelectedMobileDay(day)}
                  >
                    <span>{day.slice(0, 3)}</span><strong>{dayCount}</strong>
                  </button>
                )
              })}
            </div>
            <div className="faculty-timetable-scroll" role="region" aria-label="Weekly laboratory timetable" tabIndex={0}>
            <div className="faculty-timetable" style={{ gridTemplateColumns: `72px repeat(${displayedDays.length}, minmax(150px, 1fr))` }}>
              <div className="faculty-timetable-corner">Time</div>
              {displayedDays.map((day, dayIndex) => {
                const date = new Date(weekStart)
                date.setDate(date.getDate() + allDays.indexOf(day))
                const dateLabel = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                return (
                  <div className={`faculty-timetable-day-heading${day === activeMobileDay ? ' is-mobile-selected' : ''}`} key={day} style={{ gridColumn: dayIndex + 2 }}>
                    <strong>{day}</strong><span>{dateLabel}</span>
                  </div>
                )
              })}
              <div className="faculty-timetable-time-column" style={{ height: timelineHeight }}>
                {timelineTimes.map((time, index) => (
                  <div className="faculty-timetable-time-label" key={time} style={{ top: index * timetableSlotHeight }}>
                    {formatTimeLabel(time)}
                  </div>
                ))}
              </div>
              {displayedDays.map((day, dayIndex) => {
                const date = new Date(weekStart)
                date.setDate(date.getDate() + allDays.indexOf(day))
                const daySchedules = visibleSchedules.filter((schedule) => facultyText(schedule.dayOfWeek).toLowerCase() === day.toLowerCase())
                const positionedSchedules = layoutDaySchedules(daySchedules)
                return (
                  <section
                    className={`faculty-timetable-day${day === activeMobileDay ? ' is-mobile-selected' : ''}`}
                    key={day}
                    aria-label={`${day} schedules`}
                    style={{ gridColumn: dayIndex + 2, height: timelineHeight }}
                  >
                    {timelineTimes.map((time, index) => (
                      <span className={`faculty-timetable-grid-line${index % 2 === 0 ? ' is-hour' : ''}`} key={time} style={{ top: index * timetableSlotHeight }} aria-hidden="true" />
                    ))}
                    {positionedSchedules.map((event) => {
                      const durationSlots = (event.end - event.start) / 30
                      const height = durationSlots * timetableSlotHeight
                      const eventStatus = facultyText(event.schedule.status, 'Confirmed').toLowerCase() === 'confirmed'
                        ? 'Upcoming'
                        : facultyText(event.schedule.status, 'Confirmed')
                      const sectionInfo = [
                        facultyText(event.schedule.yearLevel),
                        event.schedule.section ? `Section ${facultyText(event.schedule.section)}` : '',
                      ].filter(Boolean).join(' · ')
                      const savedAccent = facultyText(event.schedule.scheduleColor)
                      const accent = /^#[\da-f]{6}$/i.test(savedAccent)
                        ? savedAccent
                        : timetableAccents[dayIndex % timetableAccents.length]
                      return (
                        <button
                          className="faculty-timetable-event"
                          type="button"
                          key={String(event.schedule.id)}
                          onClick={() => setSelectedSchedule(event.schedule)}
                          aria-label={`${facultyText(event.schedule.subject, 'Laboratory class')}, ${day} ${date.toLocaleDateString()}, ${formatTimeLabel(event.start)} to ${formatTimeLabel(event.end)}`}
                          style={{
                            top: ((event.start - timelineStart) / 30) * timetableSlotHeight + 2,
                            left: `calc(${event.lane * (100 / event.laneCount)}% + 2px)`,
                            width: `calc(${100 / event.laneCount}% - 4px)`,
                            height: Math.max(timetableSlotHeight - 4, height - 4),
                            borderLeftColor: accent,
                          }}
                        >
                          <span className="faculty-timetable-event-top">
                            <span>{formatTimeLabel(event.start)}–{formatTimeLabel(event.end)}</span>
                            <span className="faculty-timetable-event-status">{eventStatus}</span>
                          </span>
                          <strong>{facultyText(event.schedule.subject, 'Laboratory class')}</strong>
                          {height >= timetableSlotHeight * 4 && <span>{sectionInfo || 'Section not specified'}</span>}
                          {height >= timetableSlotHeight * 4 && <span>{facultyText(event.schedule.laboratoryRoom, 'Room not listed')}</span>}
                          {height >= timetableSlotHeight * 5 && <span>{facultyText(event.schedule.instructor, 'Instructor not listed')}</span>}
                        </button>
                      )
                    })}
                  </section>
                )
              })}
            </div>
          </div>
          </>
        )}
      </FacultyCard>

      {selectedSchedule && (
        <div className="faculty-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedSchedule(null) }}>
          <section className="faculty-modal" role="dialog" aria-modal="true" aria-labelledby="faculty-schedule-title">
            <header className="faculty-modal-header">
              <div><span className="admin-section-kicker">Schedule details</span><h3 id="faculty-schedule-title">{facultyText(selectedSchedule.subject, 'Laboratory class')}</h3></div>
              <button className="faculty-button" type="button" aria-label="Close schedule details" onClick={() => setSelectedSchedule(null)}><X size={15} /></button>
            </header>
            <div className="faculty-modal-body">
              <p><strong>Day and time:</strong> {facultyText(selectedSchedule.dayOfWeek)} · {displayTime(selectedSchedule.startTime)}–{displayTime(selectedSchedule.endTime)}</p>
              <p><strong>Laboratory:</strong> {facultyText(selectedSchedule.laboratoryRoom, 'Not listed')}</p>
              <p><strong>Instructor:</strong> {facultyText(selectedSchedule.instructor, 'Not listed')}</p>
              <p><strong>Class section:</strong> {[facultyText(selectedSchedule.yearLevel), facultyText(selectedSchedule.section)].filter(Boolean).join(' · ') || 'Not specified'}</p>
              <p><strong>Enrolled students:</strong> {Number(selectedSchedule.classListCount) || 0}</p>
              <p><strong>Status:</strong> <FacultyStatus value={selectedSchedule.status || 'Confirmed'} /></p>
              {selectedSchedule.isOwnSchedule && (
                <a className="faculty-button" href={`/faculty-audit-history?view=attendance&scheduleId=${encodeURIComponent(String(selectedSchedule.id || ''))}`}>
                  <CalendarDays size={14} /> View attendance history
                </a>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

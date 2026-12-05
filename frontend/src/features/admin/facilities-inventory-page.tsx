import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  Archive,
  Barcode,
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Computer,
  Download,
  Edit3,
  FileText,
  Filter,
  MoreHorizontal,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react'
import PortalShell, { type PortalUser } from './portal-shell'
import { renderDocumentHtml, writePrintableDocument } from '../document-export'
import { InventoryQrDocument } from '../document-export-templates'
import FacilitiesSectionNav from './facilities-section-nav'
import './facilities-inventory.css'

type Equipment = {
  id: number
  equipmentId: string
  name: string
  category: string
  serialNumber: string
  setId: string
  campus: string
  laboratoryRoom: string
  status: string
  dateAdded: string
  lastBorrower: string
}

type PCSet = {
  setId: string
  displaySetId: string
  setName: string
  description: string
  location: string
  laboratoryRoom: string
  campus: string
  status: string
  componentCount: number
  missingCount: number
  unserviceableCount: number
  lostCount: number
  forRepairCount: number
  forDisposalCount: number
  underMaintenanceCount: number
  hasCpu: boolean
  hasMonitor: boolean
  componentCategories: string[]
}

type EquipmentCategory = { id: number | string; name: string; prefix: string }
type ComputerLab = { id: number | string; name: string; roomNumbers: string[] }
type Faculty = { id: number | string; name: string; email: string }
type Summary = { total: number; assigned: number; unassigned: number; missing: number }
type LoadState = 'loading' | 'ready' | 'error'
type InventoryView = 'pc-sets' | 'equipment'
type ExportType = 'all' | 'equipment' | 'pc-sets'

type InventoryRecord =
  | { type: 'equipment'; item: Equipment }
  | { type: 'pc-set'; item: PCSet }

type ModalState =
  | { kind: 'record'; recordType: 'equipment' | 'pc-set'; item?: Equipment | PCSet }
  | { kind: 'types' }
  | { kind: 'qr'; record: InventoryRecord }
  | { kind: 'export' }
  | { kind: 'components'; set: PCSet }
  | { kind: 'add-components'; set: PCSet }
  | { kind: 'archive'; record: InventoryRecord }
  | { kind: 'action'; action: 'missing' | 'found' | 'transfer'; item: Equipment }
  | { kind: 'history'; item: Equipment; records: Record<string, unknown>[]; loading: boolean }

type ComponentLoad = {
  loading: boolean
  components: Equipment[]
  error: string
}

const equipmentStatuses = [
  'Serviceable',
  'Unserviceable',
  'Lost',
  'Missing',
  'Under Maintenance',
  'In Use',
  'For Repair',
  'For Disposal',
]
const editableStatuses = equipmentStatuses.filter((status) => !['Missing', 'Under Maintenance'].includes(status))
const campusChoices = ['Bongabong Campus', 'Calapan Campus', 'Victoria Campus']
const pageSize = 10
const pcSetPageSize = 7
const exportVisibleLimit = 20

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, fallback = '') {
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (typeof value === 'number') return String(value)
  return fallback
}

function finiteNumber(value: unknown, fallback = 0) {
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
    const message = isRecord(payload)
      ? text(payload.error, text(payload.message, 'The request could not be completed.'))
      : 'The request could not be completed.'
    throw new Error(message)
  }
  return payload
}

async function loadPCSetList(): Promise<PCSet[]> {
  let primaryError = 'The PC set response was invalid.'
  try {
    const result = await fetchJson('/api/equipment-sets')
    if (isRecord(result) && result.success && Array.isArray(result.sets)) {
      return result.sets.map(parsePCSet).filter((item): item is PCSet => item !== null)
    }
    if (isRecord(result)) primaryError = text(result.message, primaryError)
  } catch (requestError) {
    primaryError = requestError instanceof Error ? requestError.message : primaryError
  }

  try {
    const result = await fetchJson('/api/equipment/pc-sets')
    if (!Array.isArray(result)) throw new Error('The legacy PC set response was invalid.')
    return result.map((value) => {
      if (!isRecord(value)) return null
      return parsePCSet({
        ...value,
        displaySetId: text(value.displaySetId, text(value.setId)),
        status: text(value.status, 'incomplete'),
        componentCount: Array.isArray(value.components) ? value.components.length : 0,
      })
    }).filter((item): item is PCSet => item !== null)
  } catch (fallbackError) {
    const message = fallbackError instanceof Error ? fallbackError.message : 'The legacy PC set response was invalid.'
    throw new Error(`Could not load PC sets. ${primaryError} ${message}`)
  }
}

function parseEquipment(value: unknown): Equipment | null {
  if (!isRecord(value) || typeof value.equipmentId !== 'string') return null
  const id = finiteNumber(value.id, Number.NaN)
  if (!Number.isFinite(id)) return null
  const lastBorrower = isRecord(value.lastBorrower) ? text(value.lastBorrower.name) : ''
  return {
    id,
    equipmentId: value.equipmentId,
    name: text(value.name, 'Equipment'),
    category: text(value.category),
    serialNumber: text(value.serialNumber),
    setId: text(value.setId),
    campus: text(value.campus),
    laboratoryRoom: text(value.laboratoryRoom, text(value.location)),
    status: text(value.status, 'Unknown'),
    dateAdded: text(value.dateAdded),
    lastBorrower,
  }
}

function parsePCSet(value: unknown): PCSet | null {
  if (!isRecord(value) || typeof value.setId !== 'string') return null
  return {
    setId: value.setId,
    displaySetId: text(value.displaySetId, value.setId),
    setName: text(value.setName, value.setId),
    description: text(value.description),
    location: text(value.location),
    laboratoryRoom: text(value.laboratoryRoom),
    campus: text(value.campus),
    status: text(value.status, 'incomplete').toLowerCase(),
    componentCount: finiteNumber(value.componentCount),
    missingCount: finiteNumber(value.missingCount),
    unserviceableCount: finiteNumber(value.unserviceableCount),
    lostCount: finiteNumber(value.lostCount),
    forRepairCount: finiteNumber(value.forRepairCount),
    forDisposalCount: finiteNumber(value.forDisposalCount),
    underMaintenanceCount: finiteNumber(value.underMaintenanceCount),
    hasCpu: finiteNumber(value.hasCpu) > 0,
    hasMonitor: finiteNumber(value.hasMonitor) > 0,
    componentCategories: Array.isArray(value.componentCategories)
      ? value.componentCategories.filter((category): category is string => typeof category === 'string')
      : [],
  }
}

function parseCategory(value: unknown): EquipmentCategory | null {
  if (!isRecord(value) || (typeof value.id !== 'string' && typeof value.id !== 'number')) return null
  return { id: value.id, name: text(value.name), prefix: text(value.prefix) }
}

function parseLab(value: unknown): ComputerLab | null {
  if (!isRecord(value) || (typeof value.id !== 'string' && typeof value.id !== 'number')) return null
  return {
    id: value.id,
    name: text(value.name),
    roomNumbers: Array.isArray(value.roomNumbers)
      ? value.roomNumbers.filter((room): room is string => typeof room === 'string')
      : [],
  }
}

function parseFaculty(value: unknown): Faculty | null {
  if (!isRecord(value) || (typeof value.id !== 'string' && typeof value.id !== 'number')) return null
  return { id: value.id, name: text(value.name), email: text(value.email) }
}

function parseUser(value: unknown): PortalUser | null {
  if (!isRecord(value) || !isRecord(value.user)) return null
  const user = value.user
  if (typeof user.name !== 'string' || typeof user.email !== 'string' || typeof user.role !== 'string') return null
  return {
    name: user.name,
    email: user.email,
    role: user.role,
    photo: typeof user.photo === 'string' ? user.photo : null,
    campus: typeof user.campus === 'string' ? user.campus : null,
  }
}

function normalizeLab(value: string) {
  const match = value.match(/\bCOM\s*LAB\s*([12])\b/i)
  return match ? `COMLAB ${match[1]}` : value.trim().toLowerCase()
}

function formatDate(value: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function statusClass(status: string) {
  const normalized = status.trim().toLowerCase().replace(/[\s_-]+/g, '-')
  if (['serviceable', 'active', 'ready-to-use'].includes(normalized)) return 'is-good'
  if (['in-use'].includes(normalized)) return 'is-info'
  if (['under-maintenance', 'maintenance', 'for-repair'].includes(normalized)) return 'is-warning'
  if (['missing', 'lost', 'unserviceable', 'incomplete'].includes(normalized)) return 'is-danger'
  return 'is-muted'
}

function setAvailability(set: PCSet) {
  if (set.status === 'retired') return { label: 'Retired', className: 'is-muted' }
  if (set.missingCount > 0) return { label: `${set.missingCount} Missing Equipment`, className: 'is-danger' }
  if (set.unserviceableCount > 0) return { label: `${set.unserviceableCount} Unserviceable`, className: 'is-warning' }
  if (set.lostCount > 0) return { label: `${set.lostCount} Lost Equipment`, className: 'is-danger' }
  if (set.forDisposalCount > 0) return { label: `${set.forDisposalCount} For Disposal`, className: 'is-muted' }
  if (set.underMaintenanceCount > 0 || set.forRepairCount > 0 || set.status === 'maintenance') return { label: 'Under Maintenance', className: 'is-warning' }
  if (!set.componentCount || !set.hasCpu || !set.hasMonitor) return { label: 'Needs Review', className: 'is-warning' }
  if (set.status === 'incomplete') return { label: 'Needs Review', className: 'is-warning' }
  if (set.status === 'in_use') return { label: 'In Use', className: 'is-info' }
  return { label: 'Ready to Use', className: 'is-good' }
}

function displayLocation(item: Equipment | PCSet) {
  return 'location' in item ? item.location || item.laboratoryRoom : item.laboratoryRoom
}

function recordKey(record: InventoryRecord) {
  return `${record.type}:${record.type === 'equipment' ? record.item.equipmentId : record.item.setId}`
}

function recordLabel(record: InventoryRecord) {
  return record.type === 'equipment'
    ? record.item.equipmentId
    : record.item.displaySetId || record.item.setId
}

function recordName(record: InventoryRecord) {
  return record.type === 'equipment' ? record.item.name : record.item.setName
}

function printQrLabels(records: { id: string; name: string; image: string }[], title: string) {
  const printable = window.open('', '_blank')
  if (!printable) throw new Error('Allow pop-ups to print or download QR codes.')
  printable.opener = null
  writePrintableDocument(printable, title, <InventoryQrDocument records={records} generatedAt={new Date().toLocaleString()} title={title} />)
}

function Dialog({
  title,
  subtitle,
  icon,
  onClose,
  children,
  wide = false,
}: {
  title: string
  subtitle?: string
  icon?: ReactNode
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="fi-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section aria-modal="true" className={`fi-dialog${wide ? ' fi-dialog-wide' : ''}`} role="dialog" aria-labelledby="fi-dialog-title">
        <header className="fi-dialog-heading">
          <div className="fi-dialog-heading-icon">{icon || <Boxes size={19} />}</div>
          <div className="fi-dialog-title-wrap">
            <h2 id="fi-dialog-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button aria-label="Close dialog" className="fi-icon-button" onClick={onClose} type="button"><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  )
}

function InventoryRecordDialog({
  item,
  recordType,
  categories,
  labs,
  faculty,
  sets,
  campus,
  onClose,
  onSaved,
}: {
  item?: Equipment | PCSet
  recordType: 'equipment' | 'pc-set'
  categories: EquipmentCategory[]
  labs: ComputerLab[]
  faculty: Faculty[]
  sets: PCSet[]
  campus: string
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const isEditing = Boolean(item)
  const initialMode = recordType
  const isEquipmentItem = item && 'equipmentId' in item
  const initialLab = isEquipmentItem
    ? item.laboratoryRoom
    : item
      ? item.location || item.laboratoryRoom
      : ''
  const [mode, setMode] = useState<'equipment' | 'pc-set'>(initialMode)
  const [name, setName] = useState(isEquipmentItem ? item.name : item ? item.setName : '')
  const [category, setCategory] = useState(isEquipmentItem ? item.category : '')
  const [serialNumber, setSerialNumber] = useState(isEquipmentItem ? item.serialNumber : '')
  const [laboratoryRoom, setLaboratoryRoom] = useState(initialLab)
  const [status, setStatus] = useState(isEquipmentItem ? item.status : 'Serviceable')
  const [setId, setSetId] = useState(isEquipmentItem ? item.setId : '')
  const [facultyId, setFacultyId] = useState('')
  const [campusName, setCampusName] = useState(isEquipmentItem ? item.campus : campus)
  const [pcSetId, setPcSetId] = useState(item && !('equipmentId' in item) ? item.setId : '')
  const [description, setDescription] = useState(item && !('equipmentId' in item) ? item.description : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [serialMessage, setSerialMessage] = useState('')
  const [serialCandidates, setSerialCandidates] = useState<string[]>([])
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isEditing && mode === 'equipment' && category) {
      let active = true
      void fetchJson(`/api/equipment/next-serial?category=${encodeURIComponent(category)}`)
        .then((result) => {
          const suggestion = isRecord(result) ? result.serialNumber : null
          if (active && typeof suggestion === 'string') {
            setSerialNumber((current) => current || suggestion)
          }
        })
        .catch((requestError) => {
          if (active) setSerialMessage(requestError instanceof Error ? requestError.message : 'Could not suggest a serial number.')
        })
      return () => { active = false }
    }
  }, [category, isEditing, mode])

  const handleSerialPhoto = async (file?: File) => {
    if (!file) return
    setSerialMessage('Reading the label…')
    setSerialCandidates([])
    try {
      const imageDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string'
          ? resolve(reader.result)
          : reject(new Error('Could not read the selected image.'))
        reader.onerror = () => reject(new Error('Could not read the selected image.'))
        reader.readAsDataURL(file)
      })
      const result = await fetchJson('/api/equipment/serial-recognition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl, itemType: category || name }),
      })
      if (!isRecord(result)) throw new Error('The scanner returned an invalid response.')
      const recognized = text(result.serialNumber)
      const candidates = Array.isArray(result.candidates)
        ? result.candidates.filter((candidate): candidate is string => typeof candidate === 'string')
        : []
      if (recognized) {
        setSerialNumber(recognized)
        setSerialMessage('Serial number detected. Review it before saving.')
      } else if (candidates.length) {
        setSerialCandidates(candidates)
        setSerialMessage('Choose the serial number that matches the label.')
      } else {
        setSerialMessage(text(result.message, 'No serial number was detected. Enter it manually.'))
      }
    } catch (requestError) {
      setSerialMessage(requestError instanceof Error ? requestError.message : 'Could not read the serial label.')
    }
  }

  const openSerialPicker = (input: HTMLInputElement | null) => {
    if (!input) return
    input.value = ''
    input.click()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      if (mode === 'pc-set') {
        const payload = {
          setId: pcSetId.trim().toUpperCase(),
          setName: name.trim() || pcSetId.trim().toUpperCase(),
          description: description.trim(),
          location: laboratoryRoom || 'COMLAB 1',
        }
        if (isEditing && item && !('equipmentId' in item)) {
          await fetchJson(`/api/equipment-sets/${encodeURIComponent(item.setId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        } else {
          await fetchJson('/api/equipment-sets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        }
      } else {
        if (!isEditing) {
          const serialCheck = await fetchJson(`/api/equipment/serial-check?serialNumber=${encodeURIComponent(serialNumber.trim())}`)
          if (isRecord(serialCheck) && serialCheck.available === false) {
            throw new Error(text(serialCheck.error, 'Serial number already exists. Choose a different serial number.'))
          }
        }
        const payload = {
          name: isEditing ? name.trim() : category || name.trim(),
          serialNumber: serialNumber.trim(),
          laboratoryRoom,
          status: isEditing && ['Missing', 'Under Maintenance'].includes(status) ? undefined : isEditing ? status : 'Serviceable',
          setId: setId.trim() || null,
          accountableFacultyId: facultyId || null,
          ...(isEditing ? { campus: campusName } : {}),
        }
        if (isEditing && item && 'equipmentId' in item) {
          await fetchJson(`/api/equipment/${encodeURIComponent(item.equipmentId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        } else {
          await fetchJson('/api/equipment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        }
      }
      await onSaved()
      onClose()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this inventory record.')
    } finally {
      setSaving(false)
    }
  }

  const labOptions = labs.length
    ? labs.map((lab) => lab.name)
    : ['COMLAB 1', 'COMLAB 2']

  return (
    <Dialog
      icon={mode === 'pc-set' ? <Computer size={19} /> : <PackagePlus size={19} />}
      onClose={onClose}
      subtitle={isEditing ? 'Update the inventory record and save your changes.' : 'Add a piece of equipment or create a workstation.'}
      title={isEditing ? (mode === 'pc-set' ? 'Edit PC set' : 'Edit equipment') : 'Add to inventory'}
    >
      <form className="fi-form" onSubmit={submit}>
        {!isEditing && (
          <label className="fi-field">
            <span>What are you adding?</span>
            <select className="fi-control" onChange={(event) => setMode(event.target.value as 'equipment' | 'pc-set')} value={mode}>
              <option value="equipment">Equipment</option>
              <option value="pc-set">PC set / workstation</option>
            </select>
          </label>
        )}
        {mode === 'equipment' ? (
          <>
            <div className="fi-form-grid">
              <label className="fi-field">
                <span>Computer laboratory</span>
                <select className="fi-control" onChange={(event) => setLaboratoryRoom(event.target.value)} required value={laboratoryRoom}>
                  <option value="">Select a ComLab</option>
                  {labOptions.map((lab) => <option key={lab} value={lab}>{lab}</option>)}
                </select>
              </label>
              <label className="fi-field">
                <span>{isEditing ? 'Equipment name' : 'Equipment type'}</span>
                {isEditing ? (
                  <input className="fi-control" onChange={(event) => setName(event.target.value)} required value={name} />
                ) : (
                  <select
                    className="fi-control"
                    onChange={(event) => {
                      setCategory(event.target.value)
                      setName(event.target.value)
                      setSerialNumber('')
                    }}
                    required
                    value={category}
                  >
                    <option value="">Select equipment type</option>
                    {categories.map((type) => <option key={type.id} value={type.name}>{type.name}</option>)}
                    {isEquipmentItem && !categories.some((type) => type.name === category) && category && <option value={category}>{category}</option>}
                  </select>
                )}
              </label>
            </div>
            <div className="fi-form-grid">
              <div className="fi-field fi-serial-field">
                <label className="fi-field-label" htmlFor="fi-serial-number">Serial number <b className="fi-required">*</b></label>
                <div className="fi-serial-entry">
                  <input autoComplete="off" className="fi-control" id="fi-serial-number" onChange={(event) => setSerialNumber(event.target.value)} required value={serialNumber} />
                  <div className="fi-serial-actions">
                    <button aria-label="Scan barcode with camera" className="fi-button fi-button-subtle fi-scan-trigger" onClick={() => openSerialPicker(cameraInputRef.current)} title="Scan barcode" type="button">
                      <Barcode size={17} />
                    </button>
                    <button aria-label="Upload serial label photo" className="fi-button fi-button-subtle fi-scan-trigger" onClick={() => openSerialPicker(uploadInputRef.current)} title="Upload photo" type="button">
                      <Upload size={16} />
                    </button>
                    <input
                      accept="image/*"
                      aria-hidden="true"
                      className="fi-hidden-file-input"
                      capture="environment"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        void handleSerialPhoto(file)
                      }}
                      ref={cameraInputRef}
                      tabIndex={-1}
                      type="file"
                    />
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      aria-hidden="true"
                      className="fi-hidden-file-input"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0]
                        event.currentTarget.value = ''
                        void handleSerialPhoto(file)
                      }}
                      ref={uploadInputRef}
                      tabIndex={-1}
                      type="file"
                    />
                  </div>
                </div>
              </div>
              <label className="fi-field fi-set-field">
                <span>Assign to PC set <small>(optional)</small></span>
                <select className="fi-control" onChange={(event) => setSetId(event.target.value)} value={setId}>
                  <option value="">Not assigned to a PC set</option>
                  {sets.filter((set) => !laboratoryRoom || normalizeLab(set.location || set.laboratoryRoom) === normalizeLab(laboratoryRoom)).map((set) => (
                    <option key={set.setId} value={set.setId}>{set.displaySetId} · {set.setName}</option>
                  ))}
                </select>
              </label>
            </div>
            {serialMessage && <p className="fi-inline-note" role="status">{serialMessage}</p>}
            {serialCandidates.length > 0 && (
              <div className="fi-candidate-list">
                {serialCandidates.map((candidate) => (
                  <button key={candidate} onClick={() => setSerialNumber(candidate)} type="button">{candidate}</button>
                ))}
              </div>
            )}
            {!isEditing && faculty.length > 0 && (
              <label className="fi-field">
                <span>Accountable faculty <small>(optional)</small></span>
                <select className="fi-control" onChange={(event) => setFacultyId(event.target.value)} value={facultyId}>
                  <option value="">No faculty assignment</option>
                  {faculty.map((member) => <option key={member.id} value={member.id}>{member.name}{member.email ? ` · ${member.email}` : ''}</option>)}
                </select>
              </label>
            )}
            {isEditing && (
              <>
                <div className="fi-form-grid">
                  <label className="fi-field">
                    <span>Status</span>
                    <select className="fi-control" disabled={status === 'Missing' || status === 'Under Maintenance'} onChange={(event) => setStatus(event.target.value)} value={status}>
                          {editableStatuses.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
                          {!editableStatuses.includes(status) && <option value={status}>{status}</option>}
                        </select>
                    <small>Missing and Under Maintenance statuses use their dedicated workflows.</small>
                  </label>
                  <label className="fi-field">
                    <span>Campus</span>
                    <select className="fi-control" onChange={(event) => setCampusName(event.target.value)} required value={campusName}>
                      {[...new Set([campusName, ...campusChoices].filter(Boolean))].map((choice) => <option key={choice} value={choice}>{choice}</option>)}
                    </select>
                  </label>
                </div>
                {status === 'Missing' || status === 'Under Maintenance' ? (
                  <p className="fi-inline-note">This status can only be changed through its dedicated workflow.</p>
                ) : null}
              </>
            )}
          </>
        ) : (
          <>
            <label className="fi-field">
              <span>PC set ID</span>
              <input autoComplete="off" className="fi-control" onChange={(event) => setPcSetId(event.target.value.toUpperCase())} pattern="PC-SET-[0-9]{3,}" placeholder="e.g. PC-SET-031" required value={pcSetId} />
              <small>Use the format PC-SET- followed by at least three digits.</small>
            </label>
            <label className="fi-field">
              <span>PC station name</span>
              <input className="fi-control" onChange={(event) => setName(event.target.value)} placeholder="e.g. PC Station 031" required value={name} />
            </label>
            <label className="fi-field">
              <span>ComLab location</span>
              <select className="fi-control" onChange={(event) => setLaboratoryRoom(event.target.value)} required value={laboratoryRoom || 'COMLAB 1'}>
                {['COMLAB 1', 'COMLAB 2'].map((lab) => <option key={lab} value={lab}>{lab === 'COMLAB 1' ? 'ComLab 1 — Room 202' : 'ComLab 2 — Room 204'}</option>)}
              </select>
            </label>
            <label className="fi-field">
              <span>Description <small>(optional)</small></span>
              <textarea className="fi-control fi-textarea" onChange={(event) => setDescription(event.target.value)} rows={3} value={description} />
            </label>
          </>
        )}
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
        <footer className="fi-dialog-actions">
          <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Cancel</button>
          <button className="fi-button fi-button-primary" disabled={saving} type="submit">
            {saving ? <RefreshCw className="fi-spin" size={16} /> : <Check size={16} />}
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Add to inventory'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

function FacilitiesInventoryPage({ embedded = false }: { embedded?: boolean }) {
  const [auth, setAuth] = useState<{ status: LoadState; user?: PortalUser; message?: string }>({ status: 'loading' })
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [sets, setSets] = useState<PCSet[]>([])
  const [categories, setCategories] = useState<EquipmentCategory[]>([])
  const [labs, setLabs] = useState<ComputerLab[]>([])
  const [faculty, setFaculty] = useState<Faculty[]>([])
  const [summary, setSummary] = useState<Summary>({ total: 0, assigned: 0, unassigned: 0, missing: 0 })
  const [dataState, setDataState] = useState<LoadState>('loading')
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [view, setView] = useState<InventoryView>('pc-sets')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('pc-sets')
  const [statusFilter, setStatusFilter] = useState('')
  const [labFilter, setLabFilter] = useState('')
  const [assignmentFilter, setAssignmentFilter] = useState('')
  const [page, setPage] = useState(1)
  const [expandedSets, setExpandedSets] = useState<Set<string>>(new Set())
  const [components, setComponents] = useState<Record<string, ComponentLoad>>({})
  const [openMenu, setOpenMenu] = useState('')
  const [modal, setModal] = useState<ModalState | null>(null)
  const [notice, setNotice] = useState('')
  const [archiveError, setArchiveError] = useState('')
  const [archiving, setArchiving] = useState(false)

  const loadData = useCallback(async () => {
    setDataState((state) => state === 'ready' ? state : 'loading')
    setError('')
    try {
      const [equipmentPayload, parsedSets, totalsPayload, categoriesPayload, labsPayload, facultyPayload] = await Promise.all([
        fetchJson('/api/equipment'),
        loadPCSetList(),
        fetchJson('/api/equipment/campus-totals'),
        fetchJson('/api/equipment-categories'),
        fetchJson('/api/computer-labs'),
        fetchJson('/api/faculty'),
      ])
      if (!Array.isArray(equipmentPayload)) throw new Error('The equipment inventory response was invalid.')
      const parsedEquipment = equipmentPayload.map(parseEquipment).filter((item): item is Equipment => item !== null)
      const totals = isRecord(totalsPayload) && isRecord(totalsPayload.allCampuses)
        ? totalsPayload.allCampuses
        : isRecord(totalsPayload) ? totalsPayload : {}
      setEquipment(parsedEquipment)
      setSets(parsedSets)
      setCategories(Array.isArray(categoriesPayload)
        ? categoriesPayload.map(parseCategory).filter((item): item is EquipmentCategory => Boolean(item && item.name))
        : [])
      setLabs(Array.isArray(labsPayload)
        ? labsPayload.map(parseLab).filter((item): item is ComputerLab => Boolean(item && item.name))
        : [])
      setFaculty(isRecord(facultyPayload) && Array.isArray(facultyPayload.faculty)
        ? facultyPayload.faculty.map(parseFaculty).filter((item): item is Faculty => item !== null)
        : [])
      setSummary({
        total: finiteNumber(totals.total, parsedEquipment.length),
        assigned: finiteNumber(totals.assigned, parsedEquipment.filter((item) => item.setId).length),
        unassigned: finiteNumber(totals.unassigned, parsedEquipment.filter((item) => !item.setId).length),
        missing: finiteNumber(totals.Missing, parsedEquipment.filter((item) => item.status.toLowerCase() === 'missing').length),
      })
      setDataState('ready')
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Could not load facilities inventory.'
      setError(message)
      setDataState('error')
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadContext = async () => {
      try {
        const result = await fetchJson('/api/admin/context')
        const user = parseUser(result)
        if (!user) throw new Error('The server returned incomplete administrator details.')
        if (!active) return
        setAuth({ status: 'ready', user })
        await loadData()
      } catch (requestError) {
        if (!active) return
        setAuth({
          status: 'error',
          message: requestError instanceof Error ? requestError.message : 'Unable to verify administrator access.',
        })
      }
    }
    void loadContext()
    return () => { active = false }
  }, [loadData])

  const refresh = useCallback(async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }, [loadData])

  useEffect(() => {
    const handleWorkspaceRefresh = () => void refresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [refresh])

  const changeView = (nextView: InventoryView) => {
    setView(nextView)
    setCategoryFilter(nextView === 'pc-sets' ? 'pc-sets' : '')
    setAssignmentFilter('')
    setPage(1)
  }

  const matchingSets = useMemo(() => {
    const query = search.trim().toLowerCase()
    return sets.filter((set) => {
      const location = set.location || set.laboratoryRoom
      const matchesSearch = !query || [
        set.setId, set.displaySetId, set.setName, set.description, location, set.campus, set.status,
      ].some((value) => value.toLowerCase().includes(query))
      const matchesStatus = !statusFilter || set.status.toLowerCase() === statusFilter.toLowerCase()
      const matchesLab = !labFilter || normalizeLab(location) === normalizeLab(labFilter)
      return matchesSearch && matchesStatus && matchesLab
    })
  }, [labFilter, search, sets, statusFilter])

  const matchingEquipment = useMemo(() => {
    const query = search.trim().toLowerCase()
    return equipment.filter((item) => {
      const matchesSearch = !query || [
        item.equipmentId, item.name, item.category, item.serialNumber, item.setId, item.campus, item.laboratoryRoom,
      ].some((value) => value.toLowerCase().includes(query))
      const matchesCategory = !categoryFilter || categoryFilter === 'pc-sets' || item.category.toLowerCase() === categoryFilter.toLowerCase()
      const matchesStatus = !statusFilter || item.status.toLowerCase() === statusFilter.toLowerCase()
      const matchesLab = !labFilter || normalizeLab(item.laboratoryRoom) === normalizeLab(labFilter)
      const matchesAssignment = !assignmentFilter || (assignmentFilter === 'assigned' ? Boolean(item.setId) : !item.setId)
      return matchesSearch && matchesCategory && matchesStatus && matchesLab && matchesAssignment
    })
  }, [assignmentFilter, categoryFilter, equipment, labFilter, search, statusFilter])

  const tableItems = view === 'pc-sets' ? matchingSets : matchingEquipment
  const rowsPerPage = view === 'pc-sets' ? pcSetPageSize : pageSize
  const pageCount = Math.max(1, Math.ceil(tableItems.length / rowsPerPage))
  const currentPage = Math.min(page, pageCount)
  const pageItems = tableItems.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage)

  const openRecordDialog = (recordType: 'equipment' | 'pc-set', item?: Equipment | PCSet) => {
    setModal({ kind: 'record', recordType, item })
    setOpenMenu('')
  }

  const toggleSet = async (set: PCSet) => {
    const isExpanded = expandedSets.has(set.setId)
    setExpandedSets((previous) => {
      const next = new Set(previous)
      if (isExpanded) next.delete(set.setId)
      else next.add(set.setId)
      return next
    })
    if (isExpanded || components[set.setId]?.components) return
    setComponents((previous) => ({ ...previous, [set.setId]: { loading: true, components: [], error: '' } }))
    try {
      const result = await fetchJson(`/api/equipment-sets/${encodeURIComponent(set.setId)}`)
      if (!isRecord(result) || !Array.isArray(result.components)) throw new Error('The PC set components response was invalid.')
      const parsed = result.components.map(parseEquipment).filter((item): item is Equipment => item !== null)
      setComponents((previous) => ({ ...previous, [set.setId]: { loading: false, components: parsed, error: '' } }))
    } catch (requestError) {
      setComponents((previous) => ({
        ...previous,
        [set.setId]: { loading: false, components: [], error: requestError instanceof Error ? requestError.message : 'Failed to load components.' },
      }))
    }
  }

  const openQr = async (record: InventoryRecord) => {
    setModal({ kind: 'qr', record })
    setOpenMenu('')
    setNotice('')
  }

  const archiveRecord = async (record: InventoryRecord) => {
    setArchiveError('')
    setArchiving(true)
    const url = record.type === 'equipment'
      ? `/api/archive/equipment/${encodeURIComponent(record.item.equipmentId)}`
      : `/api/archive/pc-set/${encodeURIComponent(record.item.setId)}`
    try {
      await fetchJson(url, { method: 'POST' })
      setModal(null)
      setNotice(`${record.type === 'equipment' ? 'Equipment' : 'PC set'} archived.`)
      await loadData()
    } catch (requestError) {
      setArchiveError(requestError instanceof Error ? requestError.message : 'Could not archive this record.')
    } finally {
      setArchiving(false)
    }
  }

  const openArchiveDialog = (record: InventoryRecord) => {
    setArchiveError('')
    setModal({ kind: 'archive', record })
    setOpenMenu('')
  }

  const submitWorkflow = async (action: 'missing' | 'found' | 'transfer', item: Equipment, reason: string, targetSetId: string) => {
    const endpoint = action === 'missing'
      ? `/api/equipment/${encodeURIComponent(item.equipmentId)}/report-missing`
      : action === 'found'
        ? `/api/equipment/${encodeURIComponent(item.equipmentId)}/mark-found`
        : `/api/equipment/${encodeURIComponent(item.equipmentId)}/transfer-set`
    const body = action === 'missing'
      ? { reason }
      : action === 'found'
        ? { notes: reason }
        : { targetSetId: targetSetId || null, reason }
    await fetchJson(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    setModal(null)
    setNotice(action === 'missing' ? 'Equipment marked as missing.' : action === 'found' ? 'Equipment marked as found.' : 'Equipment transferred.')
    await loadData()
  }

  const openHistory = async (item: Equipment) => {
    setModal({ kind: 'history', item, records: [], loading: true })
    setOpenMenu('')
    try {
      const result = await fetchJson(`/api/equipment/${encodeURIComponent(item.equipmentId)}/history`)
      const records = isRecord(result) && Array.isArray(result.history)
        ? result.history.filter(isRecord)
        : []
      setModal({ kind: 'history', item, records, loading: false })
    } catch (requestError) {
      setModal({ kind: 'history', item, records: [{ error: requestError instanceof Error ? requestError.message : 'Could not load history.' }], loading: false })
    }
  }

  if (auth.status === 'loading') {
    return <div className="fi-auth-state"><RefreshCw className="fi-spin" size={22} />Checking administrator access…</div>
  }
  if (auth.status !== 'ready' || !auth.user) {
    return (
      <div className="fi-auth-state">
        <div className="fi-auth-card">
          <CircleAlert size={24} />
          <h1>Facilities access unavailable</h1>
          <p>{auth.message || 'An administrator account is required to view facilities inventory.'}</p>
          <a className="fi-button fi-button-primary" href="/admin-dashboard">Return to dashboard</a>
        </div>
      </div>
    )
  }

  const content = (
    <>
      <div className="facilities-inventory-page">
        <section className="fi-page-heading">
          <div>
            <div className="fi-eyebrow"><Boxes size={14} /> FACILITIES MANAGEMENT</div>
            <h1>Inventory</h1>
            <p>Manage laboratory equipment, PC stations, and inventory records.</p>
          </div>
          <div className="fi-heading-actions">
            <button className="fi-button fi-button-subtle" onClick={() => setModal({ kind: 'export' })} type="button">
              <QrCode size={16} /> Export QR codes
            </button>
            <button className="fi-button fi-button-subtle" onClick={() => setModal({ kind: 'types' })} type="button">
              <Tag size={16} /> Manage types
            </button>
            <button className="fi-button fi-button-primary" onClick={() => openRecordDialog('pc-set')} type="button">
              <Plus size={17} /> Add inventory
            </button>
          </div>
        </section>

        <FacilitiesSectionNav active="inventory" />

        <section aria-label="Inventory summary" className="fi-summary-grid facilities-summary-grid">
          <SummaryCard active={view === 'equipment' && !assignmentFilter && !statusFilter} icon={<Boxes size={18} />} label="Total equipment" value={summary.total} onClick={() => {
            changeView('equipment')
            setCategoryFilter('')
            setStatusFilter('')
          }} />
          <SummaryCard active={view === 'pc-sets'} icon={<Computer size={18} />} label="PC sets" value={sets.length} onClick={() => changeView('pc-sets')} />
          <SummaryCard active={view === 'equipment' && assignmentFilter === 'assigned'} icon={<CircleCheck size={18} />} label="Assigned equipment" value={summary.assigned} onClick={() => {
            changeView('equipment')
            setCategoryFilter('')
            setAssignmentFilter('assigned')
            setStatusFilter('')
          }} />
          <SummaryCard active={view === 'equipment' && assignmentFilter === 'unassigned'} icon={<PackagePlus size={18} />} label="Unassigned equipment" value={summary.unassigned} onClick={() => {
            changeView('equipment')
            setCategoryFilter('')
            setAssignmentFilter('unassigned')
            setStatusFilter('')
          }} />
          <SummaryCard active={view === 'equipment' && statusFilter === 'Missing'} icon={<CircleAlert size={18} />} label="Missing equipment" value={summary.missing} onClick={() => {
            changeView('equipment')
            setCategoryFilter('')
            setAssignmentFilter('')
            setStatusFilter('Missing')
          }} />
        </section>

        <section className="fi-inventory-card">
          <div className="fi-inventory-topline">
            <div>
              <h2>{view === 'pc-sets' ? 'PC set inventory' : 'Equipment inventory'}</h2>
              <p>{view === 'pc-sets' ? 'Expand a station to review its components and condition.' : 'Search, filter, and maintain individual equipment records.'}</p>
            </div>
            <div className="fi-inventory-meta">
              <span className="fi-record-count">{tableItems.length.toLocaleString()} {view === 'pc-sets' ? 'stations' : 'records'}</span>
              <button aria-label="Refresh inventory" className="fi-icon-button fi-refresh-button" disabled={refreshing} onClick={() => void refresh()} type="button">
                <RefreshCw className={refreshing ? 'fi-spin' : ''} size={16} />
              </button>
            </div>
          </div>

          <div className="fi-filter-row facilities-filter-row">
            <label className="fi-search-field">
              <Search aria-hidden="true" size={17} />
              <input onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Search ID, name, serial number…" value={search} />
              {search && <button aria-label="Clear search" onClick={() => setSearch('')} type="button"><X size={15} /></button>}
            </label>
            <label className="fi-filter-control">
              <span className="sr-only">Category</span>
              <select
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'pc-sets') changeView('pc-sets')
                  else {
                    changeView('equipment')
                    setCategoryFilter(value)
                  }
                  setPage(1)
                }}
                value={view === 'pc-sets' ? 'pc-sets' : categoryFilter}
              >
                <option value="">All equipment types</option>
                <option value="pc-sets">PC sets only</option>
                {categories.map((type) => <option key={type.id} value={type.name}>{type.name}</option>)}
              </select>
              <ChevronDown size={15} />
            </label>
            <label className="fi-filter-control">
              <span className="sr-only">Status</span>
              <select onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }} value={statusFilter}>
                <option value="">All statuses</option>
                {view === 'pc-sets'
                  ? [
                    ['active', 'Ready to Use'],
                    ['in_use', 'In Use'],
                    ['incomplete', 'Needs Review'],
                    ['maintenance', 'Under Maintenance'],
                    ['retired', 'Retired'],
                  ].map(([value, label]) => <option key={value} value={value}>{label}</option>)
                  : equipmentStatuses.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
              </select>
              <ChevronDown size={15} />
            </label>
            <label className="fi-filter-control">
              <span className="sr-only">Computer laboratory</span>
              <select onChange={(event) => { setLabFilter(event.target.value); setPage(1) }} value={labFilter}>
                <option value="">All ComLabs</option>
                {labs.map((lab) => <option key={lab.id} value={lab.name}>{lab.name}{lab.roomNumbers.length ? ` · ${lab.roomNumbers.join(', ')}` : ''}</option>)}
                {!labs.length && ['COMLAB 1', 'COMLAB 2'].map((lab) => <option key={lab} value={lab}>{lab}</option>)}
              </select>
              <ChevronDown size={15} />
            </label>
            {view === 'equipment' && (
              <label className="fi-filter-control fi-assignment-filter">
                <span className="sr-only">PC set assignment</span>
                <select onChange={(event) => { setAssignmentFilter(event.target.value); setPage(1) }} value={assignmentFilter}>
                  <option value="">Any assignment</option>
                  <option value="assigned">Assigned to a PC set</option>
                  <option value="unassigned">Not assigned</option>
                </select>
                <ChevronDown size={15} />
              </label>
            )}
            <button
              className="fi-filter-reset"
              onClick={() => {
                setSearch('')
                setCategoryFilter(view === 'pc-sets' ? 'pc-sets' : '')
                setStatusFilter('')
                setLabFilter('')
                setAssignmentFilter('')
                setPage(1)
              }}
              type="button"
            >
              <Filter size={15} /> Reset
            </button>
          </div>

          {notice && (
            <div className="fi-notice" role="status">
              <Check size={16} /> {notice}
              <button aria-label="Dismiss message" onClick={() => setNotice('')} type="button"><X size={15} /></button>
            </div>
          )}
          {error && dataState === 'ready' && (
            <div className="fi-notice fi-notice-error" role="alert">
              <CircleAlert size={16} /> {error}
              <button aria-label="Dismiss error" onClick={() => setError('')} type="button"><X size={15} /></button>
            </div>
          )}
          {dataState === 'loading' ? (
            <div className="fi-table-state"><RefreshCw className="fi-spin" size={20} />Loading facilities inventory…</div>
          ) : dataState === 'error' ? (
            <div className="fi-table-state fi-table-error">
              <CircleAlert size={21} />
              <p>{error}</p>
              <button className="fi-button fi-button-subtle" onClick={() => void refresh()} type="button">Try again</button>
            </div>
          ) : view === 'pc-sets' ? (
            <div className="fi-table-scroll">
              <table className="fi-table fi-pc-set-table">
                <thead><tr>
                  <th aria-label="Expand" className="fi-expand-column"></th>
                  <th>PC station ID</th>
                  <th>Station name</th>
                  <th>Lab / location</th>
                  <th>Equipment count</th>
                  <th>Availability</th>
                  <th className="fi-action-column">Actions</th>
                </tr></thead>
                <tbody>
                  {pageItems.map((row) => {
                    const set = row as PCSet
                    const availability = setAvailability(set)
                    const componentState = components[set.setId]
                    const expanded = expandedSets.has(set.setId)
                    return (
                      <FragmentSetRow
                        set={set}
                        key={set.setId}
                        availability={availability}
                        componentState={componentState}
                        expanded={expanded}
                        onAddComponents={() => setModal({ kind: 'add-components', set })}
                        onArchive={() => openArchiveDialog({ type: 'pc-set', item: set })}
                        onEdit={() => openRecordDialog('pc-set', set)}
                        onExpand={() => void toggleSet(set)}
                        onQr={() => void openQr({ type: 'pc-set', item: set })}
                        onRemove={async (component) => {
                          try {
                            await fetchJson(`/api/equipment-sets/${encodeURIComponent(set.setId)}/components/${component.id}`, { method: 'DELETE' })
                            setComponents((previous) => ({ ...previous, [set.setId]: { loading: true, components: [], error: '' } }))
                            const result = await fetchJson(`/api/equipment-sets/${encodeURIComponent(set.setId)}`)
                            const loaded = isRecord(result) && Array.isArray(result.components)
                              ? result.components.map(parseEquipment).filter((value): value is Equipment => value !== null)
                              : []
                            setComponents((previous) => ({ ...previous, [set.setId]: { loading: false, components: loaded, error: '' } }))
                            await loadData()
                          } catch (requestError) {
                            setError(requestError instanceof Error ? requestError.message : 'Could not remove this component.')
                          }
                        }}
                        onEditComponent={(component) => openRecordDialog('equipment', component)}
                        onMenu={() => setOpenMenu(openMenu === `set:${set.setId}` ? '' : `set:${set.setId}`)}
                        menuOpen={openMenu === `set:${set.setId}`}
                      />
                    )
                  })}
                  {!pageItems.length && <EmptyTableRow colSpan={7} title="No PC stations found" description="Try changing the search or filters, or add a new PC set." />}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="fi-table-scroll">
              <table className="fi-table fi-equipment-table">
                <thead><tr>
                  <th>Equipment ID</th>
                  <th>Serial number</th>
                  <th>PC set</th>
                  <th>Campus / ComLab</th>
                  <th>Status</th>
                  <th>Current holder</th>
                  <th>Date added</th>
                  <th className="fi-action-column">Actions</th>
                </tr></thead>
                <tbody>
                  {(pageItems as Equipment[]).map((item) => (
                    <tr key={item.equipmentId}>
                      <td><span className="fi-code">{item.equipmentId}</span><small>{item.name}</small></td>
                      <td><span className="fi-serial">{item.serialNumber || '—'}</span></td>
                      <td>{item.setId ? <span className="fi-set-chip">{sets.find((set) => set.setId === item.setId)?.displaySetId || item.setId}</span> : <span className="fi-secondary-text">Unassigned</span>}</td>
                      <td><strong>{item.campus || '—'}</strong><small>{item.laboratoryRoom || 'Location not set'}</small></td>
                      <td><StatusBadge status={item.status} /></td>
                      <td>{item.lastBorrower ? <span className="fi-holder"><UserRound size={14} />{item.lastBorrower}</span> : <span className="fi-secondary-text">Not currently borrowed</span>}</td>
                      <td><span className="fi-date">{formatDate(item.dateAdded)}</span></td>
                      <td className="fi-action-cell">
                        <button aria-label={`View QR for ${item.equipmentId}`} className="fi-action-icon" onClick={() => void openQr({ type: 'equipment', item })} title="View QR" type="button"><QrCode size={16} /></button>
                        <div className="fi-row-menu-wrap">
                          <button aria-expanded={openMenu === `equipment:${item.equipmentId}`} aria-label={`Actions for ${item.equipmentId}`} className="fi-action-icon" onClick={() => setOpenMenu(openMenu === `equipment:${item.equipmentId}` ? '' : `equipment:${item.equipmentId}`)} type="button"><MoreHorizontal size={18} /></button>
                          {openMenu === `equipment:${item.equipmentId}` && (
                            <div className="fi-row-menu" role="menu">
                              <button onClick={() => openRecordDialog('equipment', item)} role="menuitem" type="button"><Edit3 size={15} /> Edit equipment</button>
                              {item.status.toLowerCase() === 'missing'
                                ? <button onClick={() => { setModal({ kind: 'action', action: 'found', item }); setOpenMenu('') }} role="menuitem" type="button"><Check size={15} /> Mark as found</button>
                                : <button onClick={() => { setModal({ kind: 'action', action: 'missing', item }); setOpenMenu('') }} role="menuitem" type="button"><CircleAlert size={15} /> Report missing</button>}
                              <button onClick={() => { setModal({ kind: 'action', action: 'transfer', item }); setOpenMenu('') }} role="menuitem" type="button"><Boxes size={15} /> Transfer to PC set</button>
                              <button onClick={() => void openHistory(item)} role="menuitem" type="button"><Clock3 size={15} /> View history</button>
                              <button className="is-danger" onClick={() => openArchiveDialog({ type: 'equipment', item })} role="menuitem" type="button"><Archive size={15} /> Archive equipment</button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!pageItems.length && <EmptyTableRow colSpan={8} title="No equipment found" description="Try changing the search or filters, or add equipment to inventory." />}
                </tbody>
              </table>
            </div>
          )}

          {dataState === 'ready' && tableItems.length > 0 && (
            <footer className="fi-pagination">
              <span>Showing {((currentPage - 1) * rowsPerPage) + 1}–{Math.min(currentPage * rowsPerPage, tableItems.length)} of {tableItems.length.toLocaleString()} {view === 'pc-sets' ? 'PC stations' : 'equipment records'}</span>
              <div>
                <button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} type="button"><ChevronLeft size={17} /></button>
                <span>Page {currentPage} of {pageCount}</span>
                <button aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} type="button"><ChevronRight size={17} /></button>
              </div>
            </footer>
          )}
        </section>
      </div>
      {modal?.kind === 'record' && (
        <InventoryRecordDialog
          campus={auth.user.campus || ''}
          categories={categories}
          faculty={faculty}
          item={modal.item}
          key={`${modal.recordType}:${modal.item && 'equipmentId' in modal.item ? modal.item.equipmentId : modal.item && 'setId' in modal.item ? modal.item.setId : 'new'}`}
          labs={labs}
          onClose={() => setModal(null)}
          onSaved={async () => {
            await loadData()
            setNotice('Inventory changes saved.')
          }}
          recordType={modal.recordType}
          sets={sets}
        />
      )}
      {modal?.kind === 'types' && (
        <ManageTypesDialog
          categories={categories}
          onClose={() => setModal(null)}
          onRefresh={loadData}
          onNotice={setNotice}
        />
      )}
      {modal?.kind === 'qr' && (
        <QrDialog record={modal.record} onClose={() => setModal(null)} />
      )}
      {modal?.kind === 'export' && (
        <QrExportDialog categories={categories} equipment={equipment} sets={sets} onClose={() => setModal(null)} />
      )}
      {modal?.kind === 'add-components' && (
        <AddComponentsDialog
          set={modal.set}
          onClose={() => setModal(null)}
          onSaved={async () => {
            const result = await fetchJson(`/api/equipment-sets/${encodeURIComponent(modal.set.setId)}`)
            const loaded = isRecord(result) && Array.isArray(result.components)
              ? result.components.map(parseEquipment).filter((value): value is Equipment => value !== null)
              : []
            setComponents((previous) => ({ ...previous, [modal.set.setId]: { loading: false, components: loaded, error: '' } }))
            await loadData()
            setNotice('Components added to the PC set.')
          }}
        />
      )}
      {modal?.kind === 'archive' && (
        <ConfirmDialog
          title={modal.record.type === 'equipment' ? 'Archive equipment?' : 'Archive PC set?'}
          description={modal.record.type === 'pc-set' && modal.record.item.componentCount > 0
            ? `This PC set still contains ${modal.record.item.componentCount} component(s). Remove or move them before archiving.`
            : `${recordLabel(modal.record)} will be hidden from active inventory and can be restored from Archived Records.`}
          confirmLabel={modal.record.type === 'equipment' ? 'Archive equipment' : 'Archive PC set'}
          disabled={modal.record.type === 'pc-set' && modal.record.item.componentCount > 0}
          error={archiveError}
          saving={archiving}
          onClose={() => { setArchiveError(''); setModal(null) }}
          onConfirm={() => void archiveRecord(modal.record)}
        />
      )}
      {modal?.kind === 'action' && (
        <WorkflowDialog
          action={modal.action}
          item={modal.item}
          sets={sets}
          onClose={() => setModal(null)}
          onSubmit={submitWorkflow}
        />
      )}
      {modal?.kind === 'history' && (
        <HistoryDialog item={modal.item} loading={modal.loading} records={modal.records} onClose={() => setModal(null)} />
      )}
    </>
  )
  return embedded ? content : (
    <PortalShell
      activeHref="/page/facilities"
      onRefresh={() => void refresh()}
      refreshing={refreshing}
      role="admin"
      title="Facilities & Inventory"
      user={auth.user}
    >
      {content}
    </PortalShell>
  )
}

function SummaryCard({
  active,
  icon,
  label,
  value,
  onClick,
}: {
  active: boolean
  icon: ReactNode
  label: string
  value: number
  onClick: () => void
}) {
  return (
    <button className={`fi-summary-card facilities-summary-card${active ? ' is-active' : ''}`} onClick={onClick} type="button">
      <span className="fi-summary-icon">{icon}</span>
      <span className="fi-summary-copy"><small>{label}</small><strong>{value.toLocaleString()}</strong></span>
      <ChevronRight className="fi-summary-arrow" size={16} />
    </button>
  )
}

function FragmentSetRow({
  set,
  availability,
  componentState,
  expanded,
  menuOpen,
  onAddComponents,
  onArchive,
  onEdit,
  onExpand,
  onQr,
  onRemove,
  onEditComponent,
  onMenu,
}: {
  set: PCSet
  availability: { label: string; className: string }
  componentState?: ComponentLoad
  expanded: boolean
  menuOpen: boolean
  onAddComponents: () => void
  onArchive: () => void
  onEdit: () => void
  onExpand: () => void
  onQr: () => void
  onRemove: (component: Equipment) => Promise<void>
  onEditComponent: (component: Equipment) => void
  onMenu: () => void
}) {
  return (
    <>
      <tr className="fi-set-row">
        <td className="fi-expand-cell">
          <button aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'} ${set.displaySetId}`} className={`fi-expand-button${expanded ? ' is-expanded' : ''}`} onClick={onExpand} type="button">
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        </td>
        <td><span className="fi-code">{set.displaySetId}</span></td>
        <td><strong>{set.setName}</strong>{set.description && <small>{set.description}</small>}</td>
        <td><strong>{set.location || set.laboratoryRoom || '—'}</strong>{set.campus && <small>{set.campus}</small>}</td>
        <td>
          <strong>{set.componentCount} piece{set.componentCount === 1 ? '' : 's'}</strong>
          <small>{set.missingCount > 0 ? `${set.missingCount} missing` : set.unserviceableCount > 0 ? `${set.unserviceableCount} unserviceable` : set.lostCount > 0 ? `${set.lostCount} lost` : set.forRepairCount + set.forDisposalCount > 0 ? 'Review component condition' : 'All accounted for'}</small>
        </td>
        <td><StatusBadge className={availability.className} status={availability.label} /></td>
        <td className="fi-action-cell">
          <button aria-label={`View QR for ${set.displaySetId}`} className="fi-action-icon" onClick={onQr} title="View QR" type="button"><QrCode size={16} /></button>
          <div className="fi-row-menu-wrap">
            <button aria-expanded={menuOpen} aria-label={`Actions for ${set.displaySetId}`} className="fi-action-icon" onClick={onMenu} type="button"><MoreHorizontal size={18} /></button>
            {menuOpen && <div className="fi-row-menu" role="menu">
              <button onClick={onEdit} role="menuitem" type="button"><Edit3 size={15} /> Edit PC set</button>
              <button onClick={onAddComponents} role="menuitem" type="button"><Plus size={15} /> Add components</button>
              <button onClick={onArchive} role="menuitem" type="button"><Archive size={15} /> Archive PC set</button>
            </div>}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="fi-expanded-row">
          <td colSpan={7}>
            <div className="fi-components-panel">
              <div className="fi-components-heading">
                <div>
                  <h3><Computer size={16} /> {set.setName} — Components</h3>
                  <p>Review the equipment assigned to this workstation.</p>
                </div>
                <button className="fi-button fi-button-primary fi-button-small" onClick={onAddComponents} type="button"><Plus size={15} /> Add components</button>
              </div>
              {componentState?.loading ? <div className="fi-component-state"><RefreshCw className="fi-spin" size={17} />Loading components…</div>
                : componentState?.error ? <div className="fi-component-state fi-error-message"><CircleAlert size={16} />{componentState.error}</div>
                  : componentState?.components.length ? (
                    <div className="fi-component-scroll">
                      <table className="fi-component-table">
                        <thead><tr><th>Equipment name</th><th>Type</th><th>Serial number</th><th>Condition</th><th>Actions</th></tr></thead>
                        <tbody>{componentState.components.map((component) => (
                          <tr key={component.id}>
                            <td><strong>{component.name}</strong><small>{component.equipmentId}</small></td>
                            <td>{component.category || '—'}</td>
                            <td className="fi-serial">{component.serialNumber || '—'}</td>
                            <td><StatusBadge status={component.status} /></td>
                            <td className="fi-action-cell">
                              <button aria-label={`Edit ${component.name}`} className="fi-action-icon" onClick={() => onEditComponent(component)} title="Edit component" type="button"><Edit3 size={15} /></button>
                              <button aria-label={`Remove ${component.name} from PC set`} className="fi-action-icon is-danger" disabled={component.status.toLowerCase() === 'missing'} onClick={() => void onRemove(component)} title={component.status.toLowerCase() === 'missing' ? 'Mark this item as found before removing it' : 'Remove component'} type="button"><Trash2 size={15} /></button>
                            </td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : <div className="fi-component-empty"><Boxes size={20} /><span>No equipment has been added to this PC set yet.</span></div>}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

function EmptyTableRow({ colSpan, title, description }: { colSpan: number; title: string; description: string }) {
  return <tr><td className="fi-empty-table" colSpan={colSpan}><div><Search size={22} /><strong>{title}</strong><span>{description}</span></div></td></tr>
}

function StatusBadge({ status, className }: { status: string; className?: string }) {
  return <span className={`fi-status-badge ${className || statusClass(status)}`}><i />{status}</span>
}

function ManageTypesDialog({
  categories,
  onClose,
  onRefresh,
  onNotice,
}: {
  categories: EquipmentCategory[]
  onClose: () => void
  onRefresh: () => Promise<void>
  onNotice: (message: string) => void
}) {
  const [name, setName] = useState('')
  const [prefix, setPrefix] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [archiveId, setArchiveId] = useState<number | string | null>(null)

  const saveCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      await fetchJson('/api/equipment-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), prefix: prefix.trim().toUpperCase() }),
      })
      setName('')
      setPrefix('')
      await onRefresh()
      onNotice('Equipment type added.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not add this equipment type.')
    } finally {
      setSaving(false)
    }
  }

  const archiveCategory = async (id: number | string) => {
    setError('')
    setSaving(true)
    try {
      await fetchJson(`/api/archive/equipment-category/${encodeURIComponent(String(id))}`, { method: 'POST' })
      setArchiveId(null)
      await onRefresh()
      onNotice('Equipment type archived.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not archive this equipment type.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog icon={<Tag size={19} />} onClose={onClose} subtitle="Add a type prefix or archive types no longer in use." title="Manage equipment types">
      <form className="fi-form" onSubmit={(event) => void saveCategory(event)}>
        <div className="fi-form-grid">
          <label className="fi-field"><span>Equipment type name</span><input className="fi-control" onChange={(event) => setName(event.target.value)} placeholder="e.g. 3D Printer" required value={name} /></label>
          <label className="fi-field"><span>Type prefix</span><input className="fi-control" onChange={(event) => setPrefix(event.target.value.toUpperCase())} placeholder="e.g. 3DP" required value={prefix} /></label>
        </div>
        <button className="fi-button fi-button-primary" disabled={saving} type="submit"><Plus size={16} />Add equipment type</button>
        <div className="fi-category-list">
          <h3>Active equipment types <span>{categories.length}</span></h3>
          {categories.map((category) => (
            <div className="fi-category-row" key={category.id}>
              <span><strong>{category.name}</strong><small>{category.prefix || 'No prefix'}</small></span>
              {category.name !== 'Access Point' && <button aria-label={`Archive ${category.name}`} className="fi-action-icon is-danger" disabled={saving} onClick={() => setArchiveId(category.id)} type="button"><Archive size={15} /></button>}
            </div>
          ))}
          {!categories.length && <p className="fi-secondary-text">No active equipment types were returned.</p>}
        </div>
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
      </form>
      {archiveId !== null && (
        <ConfirmDialog
          title="Archive this equipment type?"
          description="The type will no longer appear in inventory forms. You can restore it from Archived Records."
          confirmLabel="Archive type"
          error={error}
          saving={saving}
          onClose={() => setArchiveId(null)}
          onConfirm={() => void archiveCategory(archiveId)}
        />
      )}
    </Dialog>
  )
}

function QrDialog({ record, onClose }: { record: InventoryRecord; onClose: () => void }) {
  const [image, setImage] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const isEquipment = record.type === 'equipment'
  const id = recordLabel(record)
  const name = recordName(record)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const endpoint = isEquipment
          ? `/api/equipment/${encodeURIComponent(record.item.equipmentId)}/qr`
          : `/api/pc-stations/${encodeURIComponent(record.item.setId)}/qr`
        const result = await fetchJson(endpoint)
        if (!isRecord(result)) throw new Error('The QR response was invalid.')
        const qrImage = isEquipment ? text(result.qrImage) : text(result.qrCode)
        if (!qrImage.startsWith('data:image/')) throw new Error('The server did not return a QR image.')
        if (active) {
          setImage(qrImage)
          setUrl(text(result.url))
        }
      } catch (requestError) {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load this QR code.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [isEquipment, record])

  const download = () => {
    if (!image) return
    const anchor = document.createElement('a')
    anchor.href = image
    anchor.download = `${id.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-qr.png`
    anchor.click()
  }

  const print = () => {
    if (!image) return
    try {
      printQrLabels([{ id, name, image }], `${id} QR code`)
    } catch (printError) {
      setError(printError instanceof Error ? printError.message : 'Could not open the print dialog.')
    }
  }

  return (
    <Dialog icon={<QrCode size={19} />} onClose={onClose} subtitle={isEquipment ? 'Equipment information and printable sticker.' : 'Scan to open this PC station workflow.'} title={isEquipment ? 'Equipment QR code' : 'PC station QR code'}>
      <div className="fi-qr-content">
        <div className="fi-qr-preview">
          {loading ? <RefreshCw className="fi-spin" size={24} /> : image ? <img alt={`QR code for ${id}`} src={image} /> : <CircleAlert size={24} />}
        </div>
        <div className="fi-qr-details">
          <span className="fi-code">{id}</span>
          <h3>{name}</h3>
          {isEquipment ? (
            <>
              <QrDetail label="Serial number" value={record.item.serialNumber || '—'} />
              <QrDetail label="PC set" value={record.item.setId || 'Not assigned'} />
              <QrDetail label="Laboratory" value={record.item.laboratoryRoom || '—'} />
              <QrDetail label="Campus" value={record.item.campus || '—'} />
              <QrDetail label="Status" value={record.item.status} />
              <QrDetail label="Date added" value={formatDate(record.item.dateAdded)} />
            </>
          ) : (
            <>
              <QrDetail label="Location" value={record.item.location || record.item.laboratoryRoom || '—'} />
              <QrDetail label="Campus" value={record.item.campus || '—'} />
              <QrDetail label="Equipment" value={`${record.item.componentCount} components`} />
            </>
          )}
        </div>
      </div>
      {url && <p className="fi-qr-url"><span>QR destination</span><a href={url} rel="noreferrer" target="_blank">{url}</a></p>}
      {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
      <footer className="fi-dialog-actions">
        <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Close</button>
        <button className="fi-button fi-button-subtle" disabled={!image} onClick={download} type="button"><Download size={16} />Download PNG</button>
        <button className="fi-button fi-button-primary" disabled={!image} onClick={print} type="button"><FileText size={16} />Print sticker</button>
      </footer>
    </Dialog>
  )
}

function QrDetail({ label, value }: { label: string; value: string }) {
  return <div className="fi-qr-detail"><span>{label}</span><strong>{value}</strong></div>
}

function QrExportDialog({
  categories,
  equipment,
  sets,
  onClose,
}: {
  categories: EquipmentCategory[]
  equipment: Equipment[]
  sets: PCSet[]
  onClose: () => void
}) {
  const [type, setType] = useState<ExportType>('all')
  const [category, setCategory] = useState('')
  const [campus, setCampus] = useState('')
  const [lab, setLab] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [format, setFormat] = useState<'pdf' | 'doc'>('pdf')
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const catalog = useMemo<InventoryRecord[]>(() => [
    ...equipment.map((item) => ({ type: 'equipment' as const, item })),
    ...sets.map((item) => ({ type: 'pc-set' as const, item })),
  ], [equipment, sets])

  const candidates = useMemo(() => {
    const query = search.trim().toLowerCase()
    return catalog.filter((record) => {
      if (type !== 'all' && record.type !== (type === 'pc-sets' ? 'pc-set' : 'equipment')) return false
      if (category && (record.type !== 'equipment' || record.item.category.toLowerCase() !== category.toLowerCase())) return false
      if (campus && record.item.campus.toLowerCase() !== campus.toLowerCase()) return false
      if (lab && normalizeLab(displayLocation(record.item)) !== normalizeLab(lab)) return false
      if (status && record.item.status.toLowerCase() !== status.toLowerCase()) return false
      if (query && ![recordLabel(record), recordName(record), displayLocation(record.item), record.item.campus].some((value) => value.toLowerCase().includes(query))) return false
      return true
    })
  }, [campus, catalog, category, lab, search, status, type])

  const selectedRecords = selected.size
    ? catalog.filter((record) => selected.has(recordKey(record)))
    : candidates

  const download = async () => {
    setError('')
    setDownloading(true)
    let printWindow: Window | null = null
    if (format === 'pdf') {
      printWindow = window.open('', '_blank')
      if (printWindow) printWindow.opener = null
    }
    if (format === 'pdf' && !printWindow) {
      setError('Allow pop-ups to create the printable PDF sheet.')
      setDownloading(false)
      return
    }
    try {
      const records: { id: string; name: string; image: string }[] = []
      for (const record of selectedRecords) {
        const endpoint = record.type === 'equipment'
          ? `/api/equipment/${encodeURIComponent(record.item.equipmentId)}/qr`
          : `/api/pc-stations/${encodeURIComponent(record.item.setId)}/qr`
        const result = await fetchJson(endpoint)
        if (!isRecord(result)) throw new Error(`Could not create QR for ${recordLabel(record)}.`)
        const image = record.type === 'equipment' ? text(result.qrImage) : text(result.qrCode)
        if (!image.startsWith('data:image/')) throw new Error(`QR image unavailable for ${recordLabel(record)}.`)
        records.push({ id: recordLabel(record), name: recordName(record), image })
      }
      if (format === 'pdf' && printWindow) {
        writePrintableDocument(printWindow, 'Inventory QR Codes', <InventoryQrDocument records={records} generatedAt={new Date().toLocaleString()} />)
      } else {
        const html = renderDocumentHtml('Inventory QR Codes', <InventoryQrDocument records={records} generatedAt={new Date().toLocaleString()} />)
        const blob = new Blob([html], { type: 'application/msword' })
        const anchor = document.createElement('a')
        anchor.href = URL.createObjectURL(blob)
        anchor.download = 'inventory-qr-codes.doc'
        anchor.click()
        window.setTimeout(() => URL.revokeObjectURL(anchor.href), 1500)
      }
      onClose()
    } catch (requestError) {
      if (printWindow && !printWindow.closed) printWindow.close()
      setError(requestError instanceof Error ? requestError.message : 'Could not export QR codes.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog icon={<QrCode size={19} />} onClose={onClose} subtitle="Choose the QR codes and format to include." title="Export QR codes" wide>
      <div className="fi-form fi-export-form">
        <div className="fi-export-filters">
          <label className="fi-field"><span>Record type</span><select className="fi-control" onChange={(event) => setType(event.target.value as ExportType)} value={type}><option value="all">Equipment and PC sets</option><option value="equipment">Equipment only</option><option value="pc-sets">PC sets only</option></select></label>
          <label className="fi-field"><span>Equipment category</span><select className="fi-control" disabled={type === 'pc-sets'} onChange={(event) => setCategory(event.target.value)} value={category}><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></label>
          <label className="fi-field"><span>Campus</span><select className="fi-control" onChange={(event) => setCampus(event.target.value)} value={campus}><option value="">All campuses</option>{[...new Set(catalog.map((record) => record.item.campus).filter(Boolean))].sort().map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="fi-field"><span>Computer laboratory</span><select className="fi-control" onChange={(event) => setLab(event.target.value)} value={lab}><option value="">All ComLabs</option>{['COMLAB 1', 'COMLAB 2'].map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="fi-field"><span>Status</span><select className="fi-control" onChange={(event) => setStatus(event.target.value)} value={status}><option value="">All statuses</option>{[...new Set(catalog.map((record) => record.item.status).filter(Boolean))].sort().map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="fi-field"><span>File format</span><select className="fi-control" onChange={(event) => setFormat(event.target.value as 'pdf' | 'doc')} value={format}><option value="pdf">PDF / print</option><option value="doc">Word document (.doc)</option></select></label>
        </div>
        <div className="fi-export-list-heading">
          <label className="fi-field fi-export-search"><span>Select specific items or PC sets</span><input className="fi-control" onChange={(event) => setSearch(event.target.value)} placeholder="Search by ID or name" value={search} /></label>
          <div>
            <button className="fi-button fi-button-subtle fi-button-small" onClick={() => setSelected(new Set(candidates.slice(0, exportVisibleLimit).map(recordKey)))} type="button">Select shown</button>
            <button className="fi-button fi-button-subtle fi-button-small" disabled={!selected.size} onClick={() => setSelected(new Set())} type="button">Clear</button>
          </div>
        </div>
        <div className="fi-export-choice-list">
          {candidates.slice(0, exportVisibleLimit).map((record) => (
            <label className="fi-export-choice" key={recordKey(record)}>
              <input checked={selected.has(recordKey(record))} onChange={(event) => setSelected((previous) => {
                const next = new Set(previous)
                if (event.target.checked) next.add(recordKey(record))
                else next.delete(recordKey(record))
                return next
              })} type="checkbox" />
              <span><strong>{recordLabel(record)} · {recordName(record)}</strong><small>{record.type === 'equipment' ? record.item.category : 'PC set'} · {record.item.campus || 'Campus not set'}{displayLocation(record.item) ? ` · ${displayLocation(record.item)}` : ''}</small></span>
            </label>
          ))}
          {!candidates.length && <p className="fi-empty-export">No matching records. Adjust the filters or search.</p>}
          {candidates.length > exportVisibleLimit && <p className="fi-export-more">Showing {exportVisibleLimit} of {candidates.length}. Search to narrow the list.</p>}
        </div>
        <p className="fi-export-summary">{selected.size ? `${selectedRecords.length} selected QR code${selectedRecords.length === 1 ? '' : 's'} will be included.` : `${selectedRecords.length} QR code${selectedRecords.length === 1 ? '' : 's'} match the filters.`}</p>
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
        <footer className="fi-dialog-actions">
          <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Cancel</button>
          <button className="fi-button fi-button-primary" disabled={!selectedRecords.length || downloading} onClick={() => void download()} type="button">
            {downloading ? <RefreshCw className="fi-spin" size={16} /> : <Download size={16} />}
            {downloading ? 'Preparing…' : 'Download'}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}

function AddComponentsDialog({
  set,
  onClose,
  onSaved,
}: {
  set: PCSet
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [available, setAvailable] = useState<Equipment[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void fetchJson('/api/equipment/available-for-sets')
      .then((result) => {
        const list = isRecord(result) && Array.isArray(result.equipment)
          ? result.equipment
          : Array.isArray(result) ? result : []
        if (active) setAvailable(list.map(parseEquipment).filter((item): item is Equipment => item !== null))
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load unassigned equipment.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const filtered = available.filter((item) => {
    const query = search.trim().toLowerCase()
    const sameLab = !set.location || !item.laboratoryRoom || normalizeLab(set.location) === normalizeLab(item.laboratoryRoom)
    return sameLab && (!query || [item.equipmentId, item.name, item.category, item.serialNumber].some((value) => value.toLowerCase().includes(query)))
  })

  const submit = async () => {
    if (!selected.size) return
    setSaving(true)
    setError('')
    try {
      await fetchJson(`/api/equipment-sets/${encodeURIComponent(set.setId)}/components`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ equipmentIds: [...selected] }),
      })
      await onSaved()
      onClose()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not add components to this PC set.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog icon={<Plus size={19} />} onClose={onClose} subtitle={`Choose equipment to add to ${set.displaySetId}.`} title="Add components to PC set" wide>
      <div className="fi-form">
        <label className="fi-search-field fi-component-search"><Search size={16} /><input onChange={(event) => setSearch(event.target.value)} placeholder="Search equipment ID, type, or serial number" value={search} /></label>
        <div className="fi-add-component-list">
          {loading ? <div className="fi-component-state"><RefreshCw className="fi-spin" size={17} />Loading unassigned equipment…</div>
            : filtered.map((item) => (
              <label className="fi-add-component-option" key={item.id}>
                <input checked={selected.has(item.id)} onChange={(event) => setSelected((previous) => {
                  const next = new Set(previous)
                  if (event.target.checked) next.add(item.id)
                  else next.delete(item.id)
                  return next
                })} type="checkbox" />
                <span><strong>{item.name}</strong><small>{item.equipmentId} · {item.category} · {item.serialNumber || 'No serial number'}</small></span>
                <StatusBadge status={item.status} />
              </label>
            ))}
          {!loading && !filtered.length && <p className="fi-empty-export">No available equipment matches this PC set and search.</p>}
        </div>
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
        <footer className="fi-dialog-actions">
          <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Cancel</button>
          <button className="fi-button fi-button-primary" disabled={!selected.size || saving} onClick={() => void submit()} type="button">
            {saving ? <RefreshCw className="fi-spin" size={16} /> : <Plus size={16} />}
            {saving ? 'Adding…' : `Add ${selected.size || ''} component${selected.size === 1 ? '' : 's'}`}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}

function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
  disabled = false,
  error = '',
  saving = false,
}: {
  title: string
  description: string
  confirmLabel: string
  onClose: () => void
  onConfirm: () => void
  disabled?: boolean
  error?: string
  saving?: boolean
}) {
  return (
    <Dialog icon={<Archive size={19} />} onClose={onClose} subtitle={description} title={title}>
      <div className="fi-form">
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
        <footer className="fi-dialog-actions">
          <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Cancel</button>
          <button className="fi-button fi-button-danger" disabled={disabled || saving} onClick={onConfirm} type="button">{saving ? <RefreshCw className="fi-spin" size={16} /> : <Archive size={16} />}{saving ? 'Archiving…' : confirmLabel}</button>
        </footer>
      </div>
    </Dialog>
  )
}

function WorkflowDialog({
  action,
  item,
  sets,
  onClose,
  onSubmit,
}: {
  action: 'missing' | 'found' | 'transfer'
  item: Equipment
  sets: PCSet[]
  onClose: () => void
  onSubmit: (action: 'missing' | 'found' | 'transfer', item: Equipment, reason: string, targetSetId: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [targetSetId, setTargetSetId] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const title = action === 'missing' ? 'Report equipment missing' : action === 'found' ? 'Mark equipment as found' : 'Transfer to another PC set'
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (action !== 'found' && !reason.trim()) {
      setError(action === 'missing' ? 'Provide a reason for reporting this item missing.' : 'Provide a reason for this transfer.')
      return
    }
    setSaving(true)
    try {
      await onSubmit(action, item, reason.trim(), targetSetId)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The equipment workflow could not be completed.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog icon={action === 'found' ? <Check size={19} /> : action === 'missing' ? <CircleAlert size={19} /> : <Boxes size={19} />} onClose={onClose} subtitle={`${item.name} · ${item.equipmentId}`} title={title}>
      <form className="fi-form" onSubmit={(event) => void submit(event)}>
        {action === 'transfer' && <label className="fi-field"><span>Destination PC set</span><select className="fi-control" onChange={(event) => setTargetSetId(event.target.value)} value={targetSetId}><option value="">Remove from current PC set</option>{sets.filter((set) => set.setId !== item.setId).map((set) => <option key={set.setId} value={set.setId}>{set.displaySetId} · {set.setName}</option>)}</select></label>}
        {action !== 'found' && <label className="fi-field"><span>{action === 'missing' ? 'Reason' : 'Transfer reason'}</span><textarea className="fi-control fi-textarea" onChange={(event) => setReason(event.target.value)} required rows={3} value={reason} /></label>}
        {action === 'found' && <label className="fi-field"><span>Notes <small>(optional)</small></span><textarea className="fi-control fi-textarea" onChange={(event) => setReason(event.target.value)} rows={3} value={reason} /></label>}
        {error && <p className="fi-error-message" role="alert"><CircleAlert size={16} />{error}</p>}
        <footer className="fi-dialog-actions">
          <button className="fi-button fi-button-subtle" onClick={onClose} type="button">Cancel</button>
          <button className={`fi-button ${action === 'missing' ? 'fi-button-danger' : 'fi-button-primary'}`} disabled={saving} type="submit">{saving ? <RefreshCw className="fi-spin" size={16} /> : <Check size={16} />}{saving ? 'Saving…' : action === 'missing' ? 'Mark as missing' : action === 'found' ? 'Mark as found' : 'Transfer equipment'}</button>
        </footer>
      </form>
    </Dialog>
  )
}

function HistoryDialog({ item, records, loading, onClose }: { item: Equipment; records: Record<string, unknown>[]; loading: boolean; onClose: () => void }) {
  return (
    <Dialog icon={<Clock3 size={19} />} onClose={onClose} subtitle={`${item.equipmentId} · ${item.name}`} title="Equipment history" wide>
      <div className="fi-history-list">
        {loading ? <div className="fi-component-state"><RefreshCw className="fi-spin" size={17} />Loading equipment history…</div>
          : records.map((record, index) => (
            <article className="fi-history-item" key={`${text(record.eventType)}-${index}`}>
              <span className="fi-history-marker"><Clock3 size={14} /></span>
              <div>              <strong>{text(record.eventType, record.error ? 'Unable to load history' : 'Inventory update').replace(/_/g, ' ')}</strong><p>{text(record.error, text(record.reason, text(record.notes, text(record.missingReason, 'No additional notes.'))))}</p>
                <small>{formatDate(text(record.reportedAt, text(record.actionTimestamp))) }{text(record.reportedByDisplayName) ? ` · ${text(record.reportedByDisplayName)}` : ''}</small>
              </div>
            </article>
          ))}
        {!loading && !records.length && <div className="fi-component-empty">No recorded history is available for this item.</div>}
      </div>
      <footer className="fi-dialog-actions"><button className="fi-button fi-button-subtle" onClick={onClose} type="button">Close</button></footer>
    </Dialog>
  )
}

export default FacilitiesInventoryPage

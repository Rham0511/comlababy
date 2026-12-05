export type StudentRecord = Record<string, unknown>

function isRecord(value: unknown): value is StudentRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function requestStudentJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const response = await fetch(url, {
    ...options,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const contentType = response.headers.get('content-type') || ''
  const payload: unknown = contentType.includes('application/json')
    ? await response.json()
    : null
  if (response.status === 401) {
    window.location.replace('/login')
    throw new Error('Your session has expired. Please sign in again.')
  }
  if (!response.ok) {
    const message = isRecord(payload) ? payload.error || payload.message : null
    throw new Error(String(message || `Request failed (HTTP ${response.status}).`))
  }
  if (payload === null) throw new Error(`The server returned an unexpected response (HTTP ${response.status}).`)
  return payload as T
}

export function studentRecord(value: unknown): StudentRecord | null {
  return isRecord(value) ? value : null
}

export function studentRecords(value: unknown, keys: string[] = ['records', 'data', 'items']): StudentRecord[] {
  if (Array.isArray(value)) return value.filter(isRecord)
  if (!isRecord(value)) return []
  for (const key of keys) {
    if (Array.isArray(value[key])) return (value[key] as unknown[]).filter(isRecord)
  }
  return []
}

export function studentText(value: unknown, fallback = '') {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() || fallback : fallback
}

export function studentField(record: StudentRecord, ...keys: string[]) {
  for (const key of keys) {
    if (record[key] !== null && record[key] !== undefined && record[key] !== '') return record[key]
  }
  return undefined
}

export function studentFormatDate(value: unknown, includeTime = false) {
  if (value === null || value === undefined || value === '') return '—'
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, includeTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' }).format(date)
}

export function studentErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.') {
  return error instanceof Error ? error.message : fallback
}

export function studentStatusClass(value: unknown) {
  const status = studentText(value).toLocaleLowerCase().replace(/[_-]+/g, ' ')
  if (['approved', 'returned', 'resolved', 'completed', 'available', 'active'].includes(status)) return 'is-good'
  if (['pending', 'pending approval', 'borrowed', 'in review', 'in progress', 'overdue'].includes(status)) return 'is-warn'
  if (['rejected', 'cancelled', 'canceled', 'lost', 'unserviceable', 'unavailable'].includes(status)) return 'is-bad'
  return 'is-neutral'
}

export function studentBorrowStatus(record: StudentRecord) {
  const status = studentText(record.status, 'Pending')
  if (studentText(record.effectiveStatus).toLocaleLowerCase() === 'overdue') return 'Overdue'
  const due = studentText(studentField(record, 'expectedReturnDate', 'returnDate'))
  if (status.toLocaleLowerCase() === 'borrowed' && due) {
    const dueDate = new Date(`${due.slice(0, 10)}T${studentText(record.expectedReturnTime, '23:59')}`)
    if (!Number.isNaN(dueDate.getTime()) && dueDate.getTime() < Date.now()) return 'Overdue'
  }
  return status
}

export function studentEquipmentId(record: StudentRecord) {
  return studentText(studentField(record, 'equipmentId', 'assetId', 'serialNumber', 'id'), '—')
}

export function studentEquipmentName(record: StudentRecord) {
  return studentText(studentField(record, 'equipmentName', 'name', 'itemName'), 'Equipment')
}

export function studentIsAvailableEquipment(record: StudentRecord) {
  const status = studentText(record.status, 'Serviceable').toLocaleLowerCase()
  const quantity = Number(studentField(record, 'availableQuantity', 'quantity') ?? 0)
  const active = record.hasActiveBorrowRecord === true
  const nonBorrowable = /\b(?:air\s?con(?:ditioner)?|cbt|cabinets?)\b/i.test(
    `${studentText(record.category)} ${studentEquipmentName(record)}`,
  )
  const accountableFaculty = studentField(record, 'accountableFacultyUserId', 'accountableFacultyName')
  return quantity > 0 && !active && !nonBorrowable && record.nonBorrowable !== true &&
    accountableFaculty !== null && accountableFaculty !== undefined && accountableFaculty !== '' &&
    !['unserviceable', 'lost', 'missing', 'under maintenance', 'in use', 'for repair', 'for disposal'].includes(status)
}

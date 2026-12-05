import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Pencil,
  Search,
  ShieldCheck,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import PortalShell, { type PortalUser } from './portal-shell'
import { renderDocumentHtml } from '../document-export'
import { UserDirectoryDocument } from '../document-export-templates'
import './user-management.css'

type Account = {
  id: number
  name: string
  email: string
  role: string
  student_number?: string | null
  card_no?: string | null
  year_section?: string | null
  college?: string | null
  program?: string | null
  year?: string | null
  section?: string | null
  campus?: string | null
  photo?: string | null
  email_verified?: boolean | number | null
  createdAt?: string | null
  last_login_at?: string | null
}

type AccountRole = 'all' | 'admin' | 'faculty' | 'student' | 'technician' | 'other'
type AccountStatus = 'all' | 'verified' | 'unverified' | 'display_only'
type AccountGroup = Exclude<AccountRole, 'all'>

type AccountForm = {
  name: string
  email: string
  role: string
  student_number: string
  college: string
  program: string
  year: string
  section: string
  campus: string
  password: string
}

type ExportField =
  | 'name'
  | 'email'
  | 'role'
  | 'student_number'
  | 'year_section'
  | 'college'
  | 'program'
  | 'email_verified'
  | 'createdAt'
  | 'last_login_at'

type ExportFormat = 'xlsx' | 'docx' | 'pdf'

const noYearSectionFilter = '__no_year_section__'
const campuses = ['Bongabong', 'Calapan', 'Victoria']
const colleges = ['IABE', 'CBM', 'CCS', 'CAS', 'CTE', 'CCJE', 'CAAF', 'IF', 'GS']
const programs = ['BSIT', 'BSCPE']
const yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year']
const sections = ['F1', 'F2', 'F3']
const roles: { key: AccountRole; label: string }[] = [
  { key: 'all', label: 'All accounts' },
  { key: 'admin', label: 'Admins' },
  { key: 'faculty', label: 'Faculty' },
  { key: 'student', label: 'Students' },
  { key: 'technician', label: 'Technicians' },
]
const exportFields: { key: ExportField; label: string }[] = [
  { key: 'name', label: 'Full name' },
  { key: 'email', label: 'Email' },
  { key: 'role', label: 'Role' },
  { key: 'student_number', label: 'Student ID' },
  { key: 'year_section', label: 'Student Year / Section' },
  { key: 'college', label: 'College' },
  { key: 'program', label: 'Program' },
  { key: 'email_verified', label: 'Email status' },
  { key: 'createdAt', label: 'Created date' },
  { key: 'last_login_at', label: 'Last login' },
]
const roleLabels: Record<string, string> = {
  admin: 'Administrator',
  administrator: 'Administrator',
  faculty: 'Faculty',
  instructor: 'Instructor',
  student: 'Student',
  technician: 'Technician',
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function fetchJson(url: string, options: RequestInit = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (response.status === 401) window.location.replace('/login')
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new Error(response.redirected
      ? 'Your session may have expired. Sign in again and retry.'
      : `The server returned an unexpected response (HTTP ${response.status}).`)
  }
  const payload: unknown = await response.json()
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : 'The request could not be completed.'
    throw new Error(message)
  }
  return payload
}

function normalizeRole(role: unknown) {
  return String(role || '').trim().toLowerCase().replace(/[\s_-]+/g, '')
}

function groupForRole(role: unknown): AccountGroup {
  const normalized = normalizeRole(role)
  if (normalized.includes('admin')) return 'admin'
  if (normalized === 'faculty' || normalized === 'instructor') return 'faculty'
  if (normalized === 'student') return 'student'
  if (normalized.includes('technician')) return 'technician'
  return 'other'
}

function isCentralAdmin(role: string) {
  return ['superadmin', 'centraladmin', 'systemadmin'].includes(normalizeRole(role))
}

function accountStatus(account: Account): AccountStatus {
  if (/@students\.clfms\.invalid$/i.test(account.email)) return 'display_only'
  return account.email_verified === true || account.email_verified === 1 ? 'verified' : 'unverified'
}

function displayEmail(email: string) {
  const match = email.match(/^([^@]+)@students\.clfms\.invalid$/i)
  return match ? `${match[1]}@gmail.com` : email
}

function formatRole(role: string) {
  const normalized = role.trim().toLowerCase().replace(/[_-]+/g, ' ')
  return roleLabels[normalized] || normalized.replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Unknown'
}

function accountYearSection(account: Account) {
  const year = String(account.year || '').trim().replace(/\s+/g, ' ')
  const section = String(account.section || '').trim().replace(/\s+/g, ' ')
  if (year && section) return `${year} - ${section}`
  return String(account.year_section || '').trim().replace(/\s+/g, ' ') || [year, section].filter(Boolean).join(' - ')
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(date)
}

function formatExportValue(account: Account, field: ExportField) {
  if (field === 'email') return displayEmail(account.email)
  if (field === 'role') return formatRole(account.role)
  if (field === 'year_section') return accountYearSection(account)
  if (field === 'email_verified') {
    return accountStatus(account) === 'display_only'
      ? 'Display only'
      : accountStatus(account) === 'verified' ? 'Verified' : 'Unverified'
  }
  if (field === 'createdAt' || field === 'last_login_at') {
    const value = account[field]
    return value ? new Date(value).toLocaleString() : ''
  }
  return String(account[field] || '')
}

function compareYearSection(left: string, right: string) {
  const yearPattern = /^(\d+)(?:st|nd|rd|th)?\s+year(?:\s*-\s*(.*))?$/i
  const leftMatch = left.match(yearPattern)
  const rightMatch = right.match(yearPattern)
  if (leftMatch && rightMatch) {
    const yearDifference = Number(leftMatch[1]) - Number(rightMatch[1])
    if (yearDifference) return yearDifference
    return collator.compare(leftMatch[2] || '', rightMatch[2] || '')
  }
  if (leftMatch || rightMatch) return leftMatch ? -1 : 1
  return collator.compare(left, right)
}

function roleHeading(role: AccountRole) {
  const headings: Partial<Record<AccountRole, string>> = {
    admin: 'Administrator accounts',
    faculty: 'Faculty accounts',
    student: 'Student accounts',
    technician: 'Technician accounts',
    other: 'Other accounts',
  }
  return headings[role] || 'Account management'
}

function emptyForm(role = ''): AccountForm {
  return {
    name: '',
    email: '',
    role,
    student_number: '',
    college: '',
    program: '',
    year: '',
    section: '',
    campus: '',
    password: '',
  }
}

function Modal({
  title,
  eyebrow,
  onClose,
  children,
  wide = false,
}: {
  title: string
  eyebrow: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="users-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      role="presentation"
    >
      <section
        aria-labelledby="users-modal-title"
        aria-modal="true"
        className={`users-modal${wide ? ' users-modal-wide' : ''}`}
        role="dialog"
      >
        <header className="users-modal-heading">
          <div>
            <span className="users-eyebrow">{eyebrow}</span>
            <h2 id="users-modal-title">{title}</h2>
          </div>
          <button aria-label="Close dialog" className="users-icon-button" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

function Field({
  label,
  children,
  wide = false,
}: {
  label: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <label className={`users-field${wide ? ' users-field-wide' : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  )
}

function SelectOptions({ values, placeholder }: { values: string[]; placeholder: string }) {
  return (
    <>
      <option value="">{placeholder}</option>
      {values.map((value) => <option key={value} value={value}>{value}</option>)}
    </>
  )
}

function getInitialRoleFilter(): AccountRole {
  const requestedRole = new URLSearchParams(window.location.search).get('role')?.trim().toLowerCase()
  return requestedRole === 'faculty' ? 'faculty' : 'all'
}

function UserManagementPage({ embedded = false }: { embedded?: boolean }) {
  const [auth, setAuth] = useState<{ status: 'loading' } | { status: 'denied'; message: string } | { status: 'ready'; user: PortalUser }>({ status: 'loading' })
  const [users, setUsers] = useState<Account[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [pageNotice, setPageNotice] = useState<{ text: string; tone: 'error' | 'success' | '' }>({ text: '', tone: '' })
  const [roleFilter, setRoleFilter] = useState<AccountRole>(getInitialRoleFilter)
  const [statusFilter, setStatusFilter] = useState<AccountStatus>('all')
  const [yearSectionFilter, setYearSectionFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [editUser, setEditUser] = useState<Account | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [createForm, setCreateForm] = useState<AccountForm>(emptyForm())
  const [editForm, setEditForm] = useState<AccountForm>(emptyForm())
  const [createNotice, setCreateNotice] = useState<{ text: string; tone: 'error' | 'success' | '' }>({ text: '', tone: '' })
  const [editNotice, setEditNotice] = useState<{ text: string; tone: 'error' | 'success' | '' }>({ text: '', tone: '' })
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [savingCreate, setSavingCreate] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [exportRole, setExportRole] = useState<AccountRole | 'all'>('all')
  const [exportYearSection, setExportYearSection] = useState('')
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xlsx')
  const [selectedFields, setSelectedFields] = useState<ExportField[]>(['name', 'email', 'student_number'])
  const [exportNotice, setExportNotice] = useState<{ text: string; tone: 'error' | 'success' | '' }>({ text: '', tone: '' })
  const [exporting, setExporting] = useState(false)

  const loadUsers = useCallback(async () => {
    try {
      const result: unknown = await fetchJson('/api/users')
      if (!Array.isArray(result)) throw new Error('The server returned an unrecognized account list.')
      setUsers(result.filter((item): item is Account =>
        isRecord(item) &&
        typeof item.id === 'number' &&
        typeof item.name === 'string' &&
        typeof item.email === 'string' &&
        typeof item.role === 'string',
      ))
      setPageNotice({ text: '', tone: '' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load user accounts.'
      setPageNotice({ text: message, tone: 'error' })
    } finally {
      setLoadingUsers(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const loadContext = async () => {
      try {
        const result: unknown = await fetchJson('/api/admin/context')
        if (!isRecord(result) || !isRecord(result.user)) {
          throw new Error('The server returned incomplete administrator details.')
        }
        const user = result.user
        if (typeof user.name !== 'string' || typeof user.email !== 'string' || typeof user.role !== 'string') {
          throw new Error('The server returned incomplete administrator details.')
        }
        if (active) {
          setAuth({
            status: 'ready',
            user: {
              name: user.name,
              email: user.email,
              role: user.role,
              photo: typeof user.photo === 'string' ? user.photo : null,
              campus: typeof user.campus === 'string' ? user.campus : null,
            },
          })
          void loadUsers()
        }
      } catch (error) {
        if (!active) return
        setAuth({
          status: 'denied',
          message: error instanceof Error ? error.message : 'Unable to verify administrator access.',
        })
      }
    }
    void loadContext()
    return () => { active = false }
  }, [loadUsers])

  const centralAdmin = auth.status === 'ready' && isCentralAdmin(auth.user.role)
  const filteredByRoleAndStatus = useMemo(() => users.filter((account) =>
    (roleFilter === 'all' || groupForRole(account.role) === roleFilter) &&
    (statusFilter === 'all' || accountStatus(account) === statusFilter),
  ), [users, roleFilter, statusFilter])

  const yearSectionOptions = useMemo(() => {
    const counts = new Map<string, number>()
    let withoutYear = 0
    filteredByRoleAndStatus
      .filter((account) => groupForRole(account.role) === 'student')
      .forEach((account) => {
        const value = accountYearSection(account)
        if (value) counts.set(value, (counts.get(value) || 0) + 1)
        else withoutYear += 1
      })
    return {
      counts: [...counts.entries()].sort(([left], [right]) => compareYearSection(left, right)),
      withoutYear,
    }
  }, [filteredByRoleAndStatus])

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase()
    return filteredByRoleAndStatus
      .filter((account) => {
        if (yearSectionFilter) {
          if (groupForRole(account.role) !== 'student') return false
          const value = accountYearSection(account)
          if (yearSectionFilter === noYearSectionFilter ? Boolean(value) : value !== yearSectionFilter) return false
        }
        return !query || [
          account.name,
          displayEmail(account.email),
          account.email,
          account.role,
          account.student_number,
          account.card_no,
          account.campus,
        ].some((value) => String(value || '').toLowerCase().includes(query))
      })
      .sort((left, right) =>
        Number(accountStatus(right) === 'display_only') - Number(accountStatus(left) === 'display_only'),
      )
  }, [filteredByRoleAndStatus, search, yearSectionFilter])

  const pages = Math.max(1, Math.ceil(visibleUsers.length / 20))
  const currentPage = Math.min(page, pages)
  const pageUsers = visibleUsers.slice((currentPage - 1) * 20, currentPage * 20)
  const showStudentId = roleFilter === 'all' || roleFilter === 'student'
  const heading = roleFilter === 'all' ? 'Account management' : roleHeading(roleFilter)

  const exportBaseUsers = useMemo(() => visibleUsers.filter((account) =>
    exportRole === 'all' || groupForRole(account.role) === exportRole,
  ), [visibleUsers, exportRole])
  const exportYearOptions = useMemo(() => {
    const counts = new Map<string, number>()
    let withoutYear = 0
    exportBaseUsers
      .filter((account) => groupForRole(account.role) === 'student')
      .forEach((account) => {
        const value = accountYearSection(account)
        if (value) counts.set(value, (counts.get(value) || 0) + 1)
        else withoutYear += 1
      })
    return {
      counts: [...counts.entries()].sort(([left], [right]) => compareYearSection(left, right)),
      withoutYear,
    }
  }, [exportBaseUsers])
  const exportRows = useMemo(() => exportBaseUsers
    .filter((account) => {
      if (!exportYearSection) return true
      if (groupForRole(account.role) !== 'student') return false
      const value = accountYearSection(account)
      return exportYearSection === noYearSectionFilter ? !value : value === exportYearSection
    })
    .sort((left, right) => collator.compare(left.name, right.name)), [exportBaseUsers, exportYearSection])

  const onRefresh = useCallback(() => {
    setLoadingUsers(true)
    void loadUsers()
  }, [loadUsers])

  useEffect(() => {
    const handleWorkspaceRefresh = () => onRefresh()
    window.addEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
    return () => window.removeEventListener('comlab:admin-refresh', handleWorkspaceRefresh)
  }, [onRefresh])
  const changeFilter = (callback: () => void) => {
    callback()
    setPage(1)
  }

  const openCreateDialog = () => {
    const role = roleFilter === 'all' || (roleFilter === 'admin' && !centralAdmin) ? '' : roleFilter
    setCreateForm({ ...emptyForm(role), campus: String(auth.status === 'ready' ? auth.user.campus || '' : '').replace(/\s*Campus\s*$/i, '') })
    setCreateNotice({ text: '', tone: '' })
    setTemporaryPassword('')
    setShowPassword(false)
    setCreateOpen(true)
  }

  const setCreateField = (field: keyof AccountForm, value: string) => {
    setCreateForm((form) => ({ ...form, [field]: value }))
    if (field === 'role') {
      setCreateNotice({ text: '', tone: '' })
      setTemporaryPassword('')
    }
  }

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!createForm.role) {
      setCreateNotice({ text: 'Select an account role.', tone: 'error' })
      return
    }
    if ((createForm.role === 'student' || createForm.role === 'faculty') &&
        !createForm.campus && !(auth.status === 'ready' && auth.user.campus)) {
      setCreateNotice({ text: 'Assign a campus to your administrator account before creating this role.', tone: 'error' })
      return
    }
    setSavingCreate(true)
    setCreateNotice({ text: 'Creating account…', tone: '' })
    try {
      const result = await fetchJson('/api/staff-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createForm.name,
          email: createForm.email,
          role: createForm.role,
          password: createForm.password,
          student_number: createForm.student_number,
          college: createForm.college,
          program: createForm.program,
          year: createForm.year,
          section: createForm.section,
          campus: centralAdmin ? createForm.campus : auth.status === 'ready' ? auth.user.campus : '',
        }),
      })
      if (!isRecord(result) || !isRecord(result.account)) throw new Error('The account was created, but the response could not be read.')
      const account = result.account
      const name = typeof account.name === 'string' ? account.name : createForm.name
      const accountRole = typeof account.role === 'string' ? formatRole(account.role) : formatRole(createForm.role)
      const campus = typeof account.campus === 'string' && account.campus ? ` Assigned to ${account.campus}.` : ' A Central Admin can assign a campus under Users > Edit.'
      setTemporaryPassword(createForm.password)
      setCreateForm((form) => ({ ...emptyForm(form.role), campus: centralAdmin ? '' : String(auth.status === 'ready' ? auth.user.campus || '' : '').replace(/\s*Campus\s*$/i, '') }))
      setCreateNotice({ text: `${name} was added as ${accountRole}.${campus}`, tone: 'success' })
      setPageNotice({ text: `${name} account created successfully.`, tone: 'success' })
      await loadUsers()
    } catch (error) {
      setCreateNotice({ text: error instanceof Error ? error.message : 'Unable to create the account.', tone: 'error' })
    } finally {
      setSavingCreate(false)
    }
  }

  const openEditDialog = (account: Account) => {
    setEditUser(account)
    setEditForm({
      ...emptyForm(account.role.toLowerCase()),
      name: account.name,
      email: account.email,
      student_number: account.student_number || '',
      college: account.college || '',
      program: account.program || '',
      year: account.year || '',
      section: account.section || '',
      campus: account.campus || '',
    })
    setEditNotice({ text: '', tone: '' })
  }

  const saveAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editUser) return
    setSavingEdit(true)
    setEditNotice({ text: 'Saving account changes…', tone: '' })
    const payload: Record<string, string | null> = {
      name: editForm.name.trim(),
      email: editForm.email.trim(),
      student_number: editForm.student_number.trim() || null,
      college: editForm.college || null,
      program: editForm.program || null,
      year: editForm.year || null,
      section: editForm.section || null,
      year_section: [editForm.year, editForm.section].filter(Boolean).join(' - ') || null,
    }
    if (centralAdmin && normalizeRole(editForm.role) !== normalizeRole(editUser.role)) payload.role = editForm.role
    if (centralAdmin) payload.campus = editForm.campus || null

    try {
      const result: unknown = await fetchJson(`/api/users/${encodeURIComponent(editUser.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const verificationPath = isRecord(result) && typeof result.verificationPath === 'string'
        ? result.verificationPath
        : null
      setEditUser(null)
      setPageNotice({
        text: `Account updated successfully.${verificationPath ? ` Email changed and is now unverified. Share this verification link securely: ${window.location.origin}${verificationPath}` : ''}`,
        tone: 'success',
      })
      await loadUsers()
    } catch (error) {
      setEditNotice({ text: error instanceof Error ? error.message : 'Unable to update the account.', tone: 'error' })
    } finally {
      setSavingEdit(false)
    }
  }

  const openExportDialog = () => {
    setExportRole('all')
    setExportYearSection('')
    setExportNotice({ text: '', tone: '' })
    setExportOpen(true)
  }

  const handleExport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!exportRows.length) {
      setExportNotice({ text: 'Choose at least one account to export.', tone: 'error' })
      return
    }
    if (!selectedFields.length) {
      setExportNotice({ text: 'Choose at least one information field.', tone: 'error' })
      return
    }
    if (exportRows.length > 5000) {
      setExportNotice({ text: 'The export can include up to 5,000 accounts. Narrow the role or year-section selection.', tone: 'error' })
      return
    }
    if (exportFormat === 'pdf') {
      const printWindow = window.open('', '_blank')
      if (!printWindow) {
        setExportNotice({ text: 'Allow pop-ups to create a printable PDF export.', tone: 'error' })
        return
      }
      const headings = selectedFields.map((field) => exportFields.find((item) => item.key === field)?.label || field)
      const rows = exportRows.map((account) => selectedFields.map((field) => formatExportValue(account, field)))
      printWindow.document.open()
      printWindow.document.write(renderDocumentHtml(
        'ComLab User Directory',
        <UserDirectoryDocument count={exportRows.length} generatedAt={new Date().toLocaleString()} headings={headings} rows={rows} />,
        true,
      ))
      printWindow.document.close()
      setExportOpen(false)
      return
    }

    setExporting(true)
    setExportNotice({ text: 'Preparing your export…', tone: '' })
    try {
      const response = await fetch('/api/users/export', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/octet-stream, application/json' },
        body: JSON.stringify({
          userIds: exportRows.map((account) => account.id),
          fields: selectedFields,
          format: exportFormat,
        }),
      })
      if (!response.ok) {
        const contentType = response.headers.get('content-type') || ''
        const payload: unknown = contentType.includes('application/json') ? await response.json() : null
        throw new Error(isRecord(payload) && typeof payload.error === 'string'
          ? payload.error
          : `Export failed (HTTP ${response.status}).`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `comlab-users-${new Date().toISOString().slice(0, 10)}.${exportFormat}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      setExportOpen(false)
    } catch (error) {
      setExportNotice({ text: error instanceof Error ? error.message : 'Unable to create the export.', tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  if (auth.status === 'loading') {
    return <div className="admin-access-state" role="status"><span className="admin-loading-spinner" /><strong>Verifying administrator access…</strong></div>
  }

  if (auth.status === 'denied') {
    return (
      <div className="admin-access-state">
        <div className="admin-access-card">
          <CircleAlert aria-hidden="true" size={28} />
          <h1>User management unavailable</h1>
          <p>{auth.message}</p>
          <a href="/">Return to ComLab</a>
        </div>
      </div>
    )
  }

  const content = (
    <>
      <section className="users-panel" aria-labelledby="directory-heading">
        <header className="users-panel-heading">
          <h2 id="directory-heading">{heading}</h2>
          <span className="users-eyebrow">Directory</span>
        </header>

        <div className="users-role-filter-row">
          <div aria-label="Filter users by role" className="users-role-tabs" role="tablist">
            {roles.map(({ key, label }) => {
              const count = key === 'all'
                ? users.length
                : users.filter((account) => groupForRole(account.role) === key).length
              const Icon = key === 'all' ? Users : UserRound
              return (
                <button
                  aria-selected={roleFilter === key}
                  className="users-role-tab"
                  key={key}
                  onClick={() => changeFilter(() => {
                    setRoleFilter(key)
                    setYearSectionFilter('')
                  })}
                  role="tab"
                  type="button"
                >
                  <Icon aria-hidden="true" size={14} />
                  <span>{label}</span>
                  <span className="users-role-count">{count.toLocaleString()}</span>
                </button>
              )
            })}
          </div>
          <label className="users-status-filter">
            <span className="sr-only">Filter accounts by status</span>
            <select
              onChange={(event) => changeFilter(() => {
                setStatusFilter(event.target.value as AccountStatus)
                setYearSectionFilter('')
              })}
              value={statusFilter}
            >
              <option value="all">All statuses</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
              <option value="display_only">Display only</option>
            </select>
          </label>
        </div>

        <div className="users-toolbar">
          <div className="users-toolbar-filters">
            <label className="users-search">
              <Search aria-hidden="true" size={17} />
              <span className="sr-only">Search accounts</span>
              <input
                onChange={(event) => changeFilter(() => setSearch(event.target.value))}
                placeholder="Search name, email, ID, or campus"
                type="search"
                value={search}
              />
            </label>
            {yearSectionOptions.counts.length + yearSectionOptions.withoutYear > 0 && (
              <label className="users-directory-filter">
                <span>Student Year / Section</span>
                <select
                  onChange={(event) => changeFilter(() => setYearSectionFilter(event.target.value))}
                  value={yearSectionFilter}
                >
                  <option value="">All accounts · {filteredByRoleAndStatus.length.toLocaleString()} accounts</option>
                  {yearSectionOptions.counts.map(([value, count]) => (
                    <option key={value} value={value}>{value} · {count} student{count === 1 ? '' : 's'}</option>
                  ))}
                  {yearSectionOptions.withoutYear > 0 && (
                    <option value={noYearSectionFilter}>Students without Year / Section · {yearSectionOptions.withoutYear} students</option>
                  )}
                </select>
              </label>
            )}
          </div>
          <div className="users-toolbar-actions">
            <span aria-live="polite" className="users-result-count">
              {loadingUsers
                ? 'Loading accounts…'
                : visibleUsers.length
                  ? `Showing ${(currentPage - 1) * 20 + 1}–${Math.min(currentPage * 20, visibleUsers.length)} of ${visibleUsers.length.toLocaleString()} accounts`
                  : 'Showing 0 accounts'}
            </span>
            <button
              className="users-button users-button-secondary users-button-small"
              disabled={roleFilter === 'admin' && !centralAdmin}
              onClick={openCreateDialog}
              title={roleFilter === 'admin' && !centralAdmin ? 'Only a Central Admin can create Administrator accounts.' : undefined}
              type="button"
            >
              <UserPlus aria-hidden="true" size={14} />
              {roleFilter === 'all' || (roleFilter === 'admin' && !centralAdmin)
                ? 'Add account'
                : `Add ${roles.find((role) => role.key === roleFilter)?.label.replace(/s$/, '')}`}
            </button>
            <button className="users-button users-button-secondary users-button-small" onClick={openExportDialog} type="button">
              <ArrowDownToLine aria-hidden="true" size={14} />
              Export
            </button>
          </div>
        </div>

        {pageNotice.text && (
          <p className={`users-notice is-${pageNotice.tone}`} role="status">{pageNotice.text}</p>
        )}

        <div className="users-table-wrap">
          <table className="users-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Account status</th>
                <th scope="col">Role</th>
                {showStudentId && <th scope="col">Student ID</th>}
                <th scope="col">Created</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {loadingUsers && users.length === 0 ? (
                <tr><td className="users-empty-cell" colSpan={showStudentId ? 7 : 6}>Loading user accounts…</td></tr>
              ) : pageUsers.length === 0 ? (
                <tr><td className="users-empty-cell" colSpan={showStudentId ? 7 : 6}>
                  {pageNotice.tone === 'error' ? pageNotice.text : 'No accounts match this filter.'}
                </td></tr>
              ) : pageUsers.map((account) => {
                const status = accountStatus(account)
                return (
                  <tr key={account.id}>
                    <td className="users-name-cell">
                      <span className="users-name-content">
                        <span className="users-profile-avatar">
                          {account.photo
                            ? <img alt="" onError={(event) => event.currentTarget.remove()} src={account.photo} />
                            : <UserRound aria-hidden="true" size={17} />}
                        </span>
                        <strong>{account.name || 'Unnamed account'}</strong>
                      </span>
                    </td>
                    <td className="users-email-cell">{displayEmail(account.email) || '—'}</td>
                    <td>
                      <span className={`users-verify-badge${status === 'verified' ? '' : ' is-unverified'}`}>
                        {status === 'display_only' ? 'Display only' : status === 'verified' ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td><span className="users-role-badge">{formatRole(account.role)}</span></td>
                    {showStudentId && <td>{account.student_number || '—'}</td>}
                    <td className="users-date-cell">{formatDate(account.createdAt)}</td>
                    <td>
                      <button
                        aria-label={`Edit ${account.name}`}
                        className="users-edit-button"
                        onClick={() => openEditDialog(account)}
                        type="button"
                      >
                        <Pencil aria-hidden="true" size={13} />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <nav aria-label="User account pages" className="users-pagination">
            <button
              aria-label="Previous page"
              className="users-page-button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              type="button"
            >
              <ChevronLeft size={15} />
              Previous
            </button>
            {Array.from({ length: pages }, (_, index) => index + 1)
              .filter((number) => pages <= 7 || number === 1 || number === pages || Math.abs(number - currentPage) <= 1)
              .map((number, index, list) => (
                <span className="users-page-item" key={number}>
                  {index > 0 && list[index - 1] !== number - 1 && <span aria-hidden="true">…</span>}
                  <button
                    aria-current={currentPage === number ? 'page' : undefined}
                    className={`users-page-button${currentPage === number ? ' is-active' : ''}`}
                    onClick={() => setPage(number)}
                    type="button"
                  >
                    {number}
                  </button>
                </span>
              ))}
            <button
              aria-label="Next page"
              className="users-page-button"
              disabled={currentPage === pages}
              onClick={() => setPage(currentPage + 1)}
              type="button"
            >
              Next
              <ChevronRight size={15} />
            </button>
          </nav>
        )}
      </section>

      {createOpen && (
        <Modal
          eyebrow="Account administration"
          onClose={() => setCreateOpen(false)}
          title={createForm.role ? `Create ${formatRole(createForm.role)} Account` : 'Create Account'}
        >
          <form className="users-dialog-form" onSubmit={(event) => void createAccount(event)}>
            <p className="users-dialog-help">
              New accounts are verified and can sign in using the temporary password. Required details depend on the selected role.
            </p>
            <div className="users-form-grid">
              <Field label="Full name" wide>
                <input autoComplete="name" maxLength={120} onChange={(event) => setCreateField('name', event.target.value)} placeholder="e.g. Alex Santos" required value={createForm.name} />
              </Field>
              <Field label="Email address" wide>
                <input autoComplete="email" maxLength={190} onChange={(event) => setCreateField('email', event.target.value)} placeholder="name@school.edu" required type="email" value={createForm.email} />
              </Field>
              <Field label="Account role" wide>
                <select onChange={(event) => setCreateField('role', event.target.value)} required value={createForm.role}>
                  <option value="">Select role</option>
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="technician">Technician</option>
                  {centralAdmin && <option value="admin">Administrator</option>}
                </select>
              </Field>
              {createForm.role === 'student' && (
                <>
                  <Field label="Student ID" wide>
                    <input maxLength={255} onChange={(event) => setCreateField('student_number', event.target.value)} placeholder="Enter official Student ID" required value={createForm.student_number} />
                  </Field>
                  <Field label="Program">
                    <select onChange={(event) => setCreateField('program', event.target.value)} required value={createForm.program}>
                      <SelectOptions placeholder="Select program" values={programs} />
                    </select>
                  </Field>
                  <Field label="Year level">
                    <select onChange={(event) => setCreateField('year', event.target.value)} required value={createForm.year}>
                      <SelectOptions placeholder="Select year level" values={yearLevels} />
                    </select>
                  </Field>
                  <Field label="Section">
                    <select onChange={(event) => setCreateField('section', event.target.value)} required value={createForm.section}>
                      <SelectOptions placeholder="Select section" values={sections} />
                    </select>
                  </Field>
                </>
              )}
              {createForm.role === 'faculty' && (
                <Field label="College / institute">
                  <select onChange={(event) => setCreateField('college', event.target.value)} required value={createForm.college}>
                    <SelectOptions placeholder="Select college / institute" values={colleges} />
                  </select>
                </Field>
              )}
              {(createForm.role === 'student' || createForm.role === 'faculty') && (
                <Field label="Campus" wide>
                  <select
                    disabled={!centralAdmin}
                    onChange={(event) => setCreateField('campus', event.target.value)}
                    required={centralAdmin}
                    value={createForm.campus}
                  >
                    <SelectOptions placeholder="Select campus" values={campuses} />
                  </select>
                  <small className="users-field-help">
                    {centralAdmin
                      ? 'Choose the campus for this account.'
                      : `This account will be assigned to your campus: ${createForm.campus ? `${createForm.campus} Campus` : 'not assigned'}.`}
                  </small>
                </Field>
              )}
              <Field label="Temporary password" wide>
                <span className="users-password-control">
                  <input
                    autoComplete="new-password"
                    maxLength={128}
                    minLength={8}
                    onChange={(event) => setCreateField('password', event.target.value)}
                    placeholder="At least 8 characters"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={createForm.password}
                  />
                  <button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="users-icon-button"
                    onClick={() => setShowPassword(!showPassword)}
                    type="button"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </span>
              </Field>
            </div>
            <p className="users-dialog-help">Use a unique password with at least 8 characters. Share it through a secure channel.</p>
            {createNotice.text && <p className={`users-notice is-${createNotice.tone}`} role="status">{createNotice.text}</p>}
            {temporaryPassword && (
              <div className="users-credential-card">
                <strong><ShieldCheck aria-hidden="true" size={16} /> Temporary password</strong>
                <p>Share this with the account holder through a secure channel.</p>
                <div className="users-credential-value">
                  <code>{temporaryPassword}</code>
                  <button
                    className="users-button users-button-secondary users-button-small"
                    onClick={() => {
                      void navigator.clipboard.writeText(temporaryPassword)
                        .then(() => setCreateNotice({ text: 'Temporary password copied. Share it securely.', tone: 'success' }))
                        .catch(() => setCreateNotice({ text: 'Copy is unavailable. Select the password and share it securely.', tone: 'error' }))
                    }}
                    type="button"
                  >
                    <Copy size={14} /> Copy
                  </button>
                </div>
              </div>
            )}
            <footer className="users-dialog-actions">
              <button className="users-button users-button-secondary" onClick={() => setCreateOpen(false)} type="button">Cancel</button>
              <button className="users-button users-button-primary" disabled={savingCreate} type="submit">
                <UserPlus size={15} /> {savingCreate ? 'Creating…' : 'Create account'}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {editUser && (
        <Modal eyebrow="Account details" onClose={() => setEditUser(null)} title={`Edit ${editUser.name}`}>
          <form className="users-dialog-form" onSubmit={(event) => void saveAccount(event)}>
            <p className="users-dialog-help">
              Only Central Admin can change account roles or campus. Changing an email address marks it unverified.
            </p>
            <div className="users-form-grid">
              <Field label="Full name" wide>
                <input maxLength={120} onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} required value={editForm.name} />
              </Field>
              <Field label="Email address" wide>
                <input maxLength={190} onChange={(event) => setEditForm({ ...editForm, email: event.target.value })} required type="email" value={editForm.email} />
              </Field>
              <Field label="Role">
                <select disabled={!centralAdmin} onChange={(event) => setEditForm({ ...editForm, role: event.target.value })} value={editForm.role}>
                  {['student', 'faculty', 'instructor', 'technician', 'admin'].map((role) => (
                    <option key={role} value={role}>{formatRole(role)}</option>
                  ))}
                </select>
              </Field>
              {groupForRole(editForm.role) === 'student' && (
                <Field label="Student ID">
                  <input maxLength={255} onChange={(event) => setEditForm({ ...editForm, student_number: event.target.value })} value={editForm.student_number} />
                </Field>
              )}
              {['student', 'faculty'].includes(groupForRole(editForm.role)) && (
                <Field label="College">
                  <select onChange={(event) => setEditForm({ ...editForm, college: event.target.value })} value={editForm.college}>
                    <SelectOptions placeholder="Select college" values={[...new Set([...colleges, editForm.college].filter(Boolean))]} />
                  </select>
                </Field>
              )}
              {groupForRole(editForm.role) === 'student' && (
                <>
                  <Field label="Program">
                    <select onChange={(event) => setEditForm({ ...editForm, program: event.target.value })} value={editForm.program}>
                      <SelectOptions placeholder="Select program" values={[...new Set([...programs, editForm.program].filter(Boolean))]} />
                    </select>
                  </Field>
                  <Field label="Year level">
                    <select onChange={(event) => setEditForm({ ...editForm, year: event.target.value })} value={editForm.year}>
                      <SelectOptions placeholder="Select year level" values={[...new Set([...yearLevels, editForm.year].filter(Boolean))]} />
                    </select>
                  </Field>
                  <Field label="Section">
                    <select onChange={(event) => setEditForm({ ...editForm, section: event.target.value })} value={editForm.section}>
                      <SelectOptions placeholder="Select section" values={[...new Set([...sections, editForm.section].filter(Boolean))]} />
                    </select>
                  </Field>
                </>
              )}
              <Field label="Campus" wide>
                <select
                  disabled={!centralAdmin}
                  onChange={(event) => setEditForm({ ...editForm, campus: event.target.value })}
                  value={editForm.campus}
                >
                  <SelectOptions placeholder="Select campus" values={[...new Set([...campuses, ...users.map((account) => account.campus || ''), editForm.campus].filter(Boolean))].sort(collator.compare)} />
                </select>
              </Field>
            </div>
            {editNotice.text && <p className={`users-notice is-${editNotice.tone}`} role="status">{editNotice.text}</p>}
            <footer className="users-dialog-actions">
              <button className="users-button users-button-secondary" onClick={() => setEditUser(null)} type="button">Cancel</button>
              <button className="users-button users-button-primary" disabled={savingEdit} type="submit">
                <Check size={15} /> {savingEdit ? 'Saving…' : 'Save changes'}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {exportOpen && (
        <Modal eyebrow="Custom export" onClose={() => setExportOpen(false)} title="Choose export details" wide>
          <form className="users-dialog-form users-export-form" onSubmit={(event) => void handleExport(event)}>
            <fieldset className="users-export-section">
              <legend>File format</legend>
              <div className="users-format-options">
                {([
                  { value: 'xlsx', label: 'Excel', detail: '.xlsx spreadsheet', Icon: FileSpreadsheet },
                  { value: 'docx', label: 'Word', detail: '.docx document', Icon: FileText },
                  { value: 'pdf', label: 'PDF', detail: 'Print-ready document', Icon: FileText },
                ] as const).map(({ value, label, detail, Icon }) => (
                  <label className={`users-format-option${exportFormat === value ? ' is-selected' : ''}`} key={value}>
                    <input checked={exportFormat === value} onChange={() => setExportFormat(value)} name="format" type="radio" value={value} />
                    <span className={`users-format-icon is-${value}`}><Icon aria-hidden="true" size={17} /></span>
                    <span><strong>{label}</strong><small>{detail}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="users-export-filters">
              <Field label="Account role">
                <select onChange={(event) => {
                  setExportRole(event.target.value as AccountRole | 'all')
                  setExportYearSection('')
                }} value={exportRole}>
                  <option value="all">All account roles</option>
                  <option value="student">Students only</option>
                  <option value="faculty">Faculty only</option>
                  <option value="admin">Admins only</option>
                  <option value="technician">Technicians only</option>
                  <option value="other">Other roles</option>
                </select>
              </Field>
              <Field label="Student Year / Section">
                <select
                  disabled={!exportYearOptions.counts.length && !exportYearOptions.withoutYear}
                  onChange={(event) => setExportYearSection(event.target.value)}
                  value={exportYearSection}
                >
                  <option value="">All accounts · {exportBaseUsers.length.toLocaleString()} accounts</option>
                  {exportYearOptions.counts.map(([value, count]) => (
                    <option key={value} value={value}>{value} · {count} students</option>
                  ))}
                  {exportYearOptions.withoutYear > 0 && <option value={noYearSectionFilter}>Students without Year / Section · {exportYearOptions.withoutYear} students</option>}
                </select>
              </Field>
            </div>
            <fieldset className="users-export-section">
              <legend>Information to include</legend>
              <div className="users-export-fields">
                {exportFields.map(({ key, label }) => (
                  <label key={key}>
                    <input
                      checked={selectedFields.includes(key)}
                      onChange={(event) => setSelectedFields((fields) =>
                        event.target.checked ? [...fields, key] : fields.filter((field) => field !== key),
                      )}
                      type="checkbox"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <section aria-labelledby="export-preview-title" className="users-export-preview">
              <header className="users-export-preview-heading">
                <div>
                  <h3 id="export-preview-title">Export preview</h3>
                  <p aria-live="polite">{exportRows.length.toLocaleString()} accounts · {selectedFields.length} fields</p>
                </div>
                <span><Eye size={13} /> Live preview</span>
              </header>
              <div className="users-export-preview-wrap">
                <table className="users-export-preview-table">
                  <thead>
                    <tr>{selectedFields.map((field) => <th key={field}>{exportFields.find((item) => item.key === field)?.label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {!selectedFields.length ? (
                      <tr><td className="users-preview-empty">Select at least one information field to preview.</td></tr>
                    ) : !exportRows.length ? (
                      <tr><td className="users-preview-empty">No accounts match this selection.</td></tr>
                    ) : exportRows.slice(0, 8).map((account) => (
                      <tr key={account.id}>
                        {selectedFields.map((field) => <td key={field}>{formatExportValue(account, field) || '—'}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="users-preview-note">
                {exportRows.length > 8 ? `Showing the first 8 of ${exportRows.length.toLocaleString()} accounts. The export includes all matches.` : `Previewing all ${exportRows.length.toLocaleString()} matching accounts.`}
              </p>
            </section>
            {exportNotice.text && <p className={`users-notice is-${exportNotice.tone}`} role="status">{exportNotice.text}</p>}
            <footer className="users-dialog-actions">
              <button className="users-button users-button-secondary" onClick={() => setExportOpen(false)} type="button">Cancel</button>
              <button
                className="users-button users-button-primary"
                disabled={exporting || !exportRows.length || !selectedFields.length || exportRows.length > 5000}
                type="submit"
              >
                <ArrowDownToLine size={15} /> {exporting ? 'Preparing…' : 'Download export'}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  )
  return embedded ? content : (
    <PortalShell
      activeHref="/user-management"
      onRefresh={onRefresh}
      refreshing={loadingUsers}
      role="admin"
      title="User Management"
      user={auth.user}
    >
      {content}
    </PortalShell>
  )
}

export default UserManagementPage

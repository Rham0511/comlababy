import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { BadgeCheck, Camera, KeyRound, Mail, Save, UserRound } from 'lucide-react'
import type { PortalUser } from '@/features/admin/portal-shell'

type ProfileRole = 'admin' | 'student' | 'technician'
type ProfileSettings = PortalUser & {
  student_number?: string | null
  college?: string | null
  program?: string | null
  year?: string | null
  section?: string | null
}

type Props = {
  role: ProfileRole
  user: PortalUser
  onUserUpdated: (changes: Partial<PortalUser>) => void
}

const colleges = [
  ['IABE', 'Institute of Agriculture & Biosystem Engineering'],
  ['CBM', 'College of Business and Management'],
  ['CCS', 'College of Computer Studies'],
  ['CAS', 'College of Arts and Sciences'],
  ['CTE', 'College of Teacher Education'],
  ['CCJE', 'College of Criminal Justice Education'],
  ['CAAF', 'College of Agriculture & Allied Fields'],
  ['IF', 'Institute of Fisheries'],
  ['GS', 'Graduate School'],
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stringValue(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

async function requestJson(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, {
    ...init,
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
  })
  const contentType = response.headers.get('content-type') || ''
  const payload: unknown = contentType.includes('application/json')
    ? await response.json()
    : await response.text()
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string'
      ? payload.error
      : `Request failed (HTTP ${response.status}).`
    throw new Error(message)
  }
  if (!isRecord(payload)) throw new Error('The server returned an invalid response.')
  return payload
}

function readProfile(role: ProfileRole, payload: unknown): ProfileSettings {
  const data = role === 'admin' && isRecord(payload) && isRecord(payload.user)
    ? payload.user
    : payload
  if (!isRecord(data) || typeof data.name !== 'string' || typeof data.email !== 'string' || typeof data.role !== 'string') {
    throw new Error('The server returned incomplete profile details.')
  }
  return {
    name: data.name,
    email: data.email,
    role: data.role,
    photo: typeof data.photo === 'string' ? data.photo : null,
    campus: typeof data.campus === 'string' ? data.campus : null,
    student_number: typeof data.student_number === 'string' ? data.student_number : null,
    college: typeof data.college === 'string' ? data.college : null,
    program: typeof data.program === 'string' ? data.program : null,
    year: typeof data.year === 'string' ? data.year : null,
    section: typeof data.section === 'string' ? data.section : null,
  }
}

async function fileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Unable to read the selected image.'))
    }
    reader.onerror = () => reject(reader.error || new Error('Unable to read the selected image.'))
    reader.readAsDataURL(file)
  })
}

export default function ProfileSettingsPage({ role, user, onUserUpdated }: Props) {
  const [profile, setProfile] = useState<ProfileSettings>({
    ...user,
    student_number: null,
    college: null,
    program: null,
    year: null,
    section: null,
  })
  const [name, setName] = useState(user.name)
  const [studentNumber, setStudentNumber] = useState('')
  const [college, setCollege] = useState('')
  const [program, setProgram] = useState('')
  const [year, setYear] = useState('')
  const [section, setSection] = useState('')
  const [campus, setCampus] = useState(user.campus || '')
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    const endpoint = role === 'admin' ? '/api/admin/context' : '/api/profile'
    void requestJson(endpoint)
      .then((payload) => {
        const nextProfile = readProfile(role, payload)
        if (!active) return
        setProfile(nextProfile)
        setName(nextProfile.name)
        setStudentNumber(nextProfile.student_number || '')
        setCollege(nextProfile.college || '')
        setProgram(nextProfile.program || '')
        setYear(nextProfile.year || '')
        setSection(nextProfile.section || '')
        setCampus(nextProfile.campus || '')
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load your profile.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [role])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const normalizedName = name.trim().replace(/\s+/g, ' ')
      if (role === 'technician' && normalizedName.split(' ').filter(Boolean).length < 3) {
        throw new Error('Enter your first name, middle initial, and last name.')
      }

      const body: Record<string, string> = { name: normalizedName }
      if (role === 'student') {
        const values: Array<[string, string, string]> = [
          ['student_number', studentNumber.trim(), profile.student_number || ''],
          ['college', college, profile.college || ''],
          ['program', program, profile.program || ''],
          ['year', year, profile.year || ''],
          ['section', section, profile.section || ''],
          ['campus', campus, profile.campus || ''],
        ]
        for (const [field, value, existingValue] of values) {
          if (value && value !== existingValue) body[field] = value
        }
      }
      const payload = await requestJson(
        role === 'admin' ? '/api/admin/profile' : '/api/profile',
        {
          method: role === 'admin' ? 'PATCH' : 'POST',
          body: JSON.stringify(body),
        },
      )
      if (payload.success !== true) throw new Error('Unable to save your profile.')

      const updatedProfile = isRecord(payload.profile) ? payload.profile : {}
      const savedName = stringValue(updatedProfile.name, normalizedName)
      setName(savedName)
      setProfile((current) => ({ ...current, ...updatedProfile, name: savedName }))
      if (typeof updatedProfile.campus === 'string') setCampus(updatedProfile.campus)
      onUserUpdated({ name: savedName })
      setSuccess('Your profile has been updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save your profile.')
    } finally {
      setSaving(false)
    }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG, or WEBP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image file size must be 5 MB or less.')
      return
    }

    setError('')
    setSuccess('')
    setUploading(true)
    try {
      const image = await fileAsDataUrl(file)
      const payload = await requestJson('/api/student/photo', {
        method: 'POST',
        body: JSON.stringify({ image, fileName: file.name }),
      })
      if (payload.success !== true || typeof payload.photo !== 'string') {
        throw new Error('The server did not confirm the profile photo upload.')
      }
      setProfile((current) => ({ ...current, photo: payload.photo as string }))
      onUserUpdated({ photo: payload.photo })
      setSuccess('Your profile photo has been updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload your profile photo.')
    } finally {
      setUploading(false)
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPasswordError('')
    setPasswordSuccess('')
    setChangingPassword(true)
    try {
      const payload = await requestJson('/api/admin/profile/password', {
        method: 'PATCH',
        body: JSON.stringify(passwords),
      })
      if (payload.success !== true) throw new Error('Unable to change your password.')
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPasswordSuccess('Your password has been changed.')
    } catch (reason) {
      setPasswordError(reason instanceof Error ? reason.message : 'Unable to change your password.')
    } finally {
      setChangingPassword(false)
    }
  }

  const roleTitle = role === 'admin' ? 'Administrator' : role === 'student' ? 'Student' : 'Technician'

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5">
      <header className="grid gap-1">
        <p className="m-0 text-xs font-bold uppercase tracking-[.15em] text-emerald-700">Account settings</p>
        <h2 className="m-0 text-2xl font-bold">My profile</h2>
        <p className="m-0 text-sm text-slate-500">Review and update the account details used across ComLab.</p>
      </header>

      {error && <p className="m-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {success && <p className="m-0 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500" role="status">Loading your profile…</div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(230px,.7fr)_minmax(0,1.5fr)]">
          <section className="grid justify-items-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="grid size-24 place-items-center overflow-hidden rounded-full bg-emerald-100 text-2xl font-bold text-emerald-800">
              {profile.photo
                ? <img alt="" className="size-full object-cover" src={profile.photo} />
                : profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || <UserRound size={32} />}
            </div>
            <div className="grid gap-1">
              <h3 className="m-0 text-lg font-bold">{profile.name || roleTitle}</h3>
              <span className="text-sm text-slate-500">{profile.role}</span>
            </div>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => void uploadPhoto(event)}
              ref={photoInput}
              type="file"
            />
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              disabled={uploading}
              onClick={() => photoInput.current?.click()}
              type="button"
            >
              <Camera size={15} /> {uploading ? 'Uploading…' : 'Upload profile photo'}
            </button>
            <p className="m-0 text-xs text-slate-500">JPG, PNG, or WEBP up to 5 MB.</p>
          </section>

          <div className="grid gap-5">
            <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div>
                <h3 className="m-0 text-base font-bold">Account details</h3>
                <p className="mb-0 mt-1 text-sm text-slate-500">Update the name and information shown in ComLab records.</p>
              </div>
              <form className="grid gap-4" onSubmit={(event) => void saveProfile(event)}>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Full name
                  <input autoComplete="name" className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" maxLength={120} onChange={(event) => setName(event.target.value)} required value={name} />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Email address
                  <span className="relative">
                    <Mail aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input autoComplete="email" className="min-h-11 w-full rounded-lg border border-slate-300 pl-9 pr-3 font-normal" readOnly value={profile.email} />
                  </span>
                </label>
                {role === 'admin' && (
                  <>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      Role
                      <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" readOnly value={profile.role} />
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      Campus
                      <input className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" readOnly value={profile.campus || '—'} />
                    </label>
                  </>
                )}
                {role === 'student' && (
                  <>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      Student ID
                      <input autoComplete="off" className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" maxLength={255} onChange={(event) => setStudentNumber(event.target.value)} value={studentNumber} />
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      Course
                      <select className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setProgram(event.target.value)} value={program}>
                        <option value="">Select course</option><option value="BSIT">BSIT</option><option value="BSCPE">BSCPE</option>
                      </select>
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                        Year
                        <select className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setYear(event.target.value)} value={year}>
                          <option value="">Select year</option>{['1st Year', '2nd Year', '3rd Year', '4th Year'].map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                        Section
                        <select className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setSection(event.target.value)} value={section}>
                          <option value="">Select section</option>{['F1', 'F2', 'F3'].map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                      </label>
                    </div>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      Campus
                      <select className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setCampus(event.target.value)} value={campus}>
                        <option value="">Choose your campus</option>{['Bongabong', 'Victoria', 'Calapan'].map((value) => <option key={value} value={value}>{value}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                      College / Institute
                      <select className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setCollege(event.target.value)} value={college}>
                        <option value="">Select College / Institute</option>{colleges.map(([value, label]) => <option key={value} value={value}>{value} — {label}</option>)}
                      </select>
                    </label>
                  </>
                )}
                <div>
                  <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60" disabled={saving || loading} type="submit">
                    <Save size={15} /> {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            </section>

            {role === 'admin' && (
              <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div>
                  <h3 className="m-0 inline-flex items-center gap-2 text-base font-bold"><KeyRound size={16} /> Change password</h3>
                  <p className="mb-0 mt-1 text-sm text-slate-500">Confirm your current password before choosing a new one.</p>
                </div>
                {passwordError && <p className="m-0 text-sm text-red-700" role="alert">{passwordError}</p>}
                {passwordSuccess && <p className="m-0 text-sm text-emerald-700" role="status">{passwordSuccess}</p>}
                <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void changePassword(event)}>
                  <label className="grid gap-1.5 text-sm font-semibold text-slate-700 sm:col-span-2">
                    Current password
                    <input autoComplete="current-password" className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))} required type="password" value={passwords.currentPassword} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                    New password
                    <input autoComplete="new-password" className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" maxLength={128} minLength={8} onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))} required type="password" value={passwords.newPassword} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                    Confirm new password
                    <input autoComplete="new-password" className="min-h-11 rounded-lg border border-slate-300 px-3 font-normal" maxLength={128} minLength={8} onChange={(event) => setPasswords((current) => ({ ...current, confirmPassword: event.target.value }))} required type="password" value={passwords.confirmPassword} />
                  </label>
                  <button className="inline-flex min-h-10 w-fit items-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:col-span-2" disabled={changingPassword} type="submit">
                    <BadgeCheck size={15} /> {changingPassword ? 'Updating…' : 'Update password'}
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

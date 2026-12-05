import { useEffect, useState, type FormEvent } from 'react'
import { BadgeCheck, Mail, Save, UserRound } from 'lucide-react'
import { FacultyAlert, FacultyCard, FacultyLoading, FacultyPageHeader } from './faculty-ui'
import { facultyText, getFacultyErrorMessage, isFacultyRecord, requestFacultyJson } from './faculty-api'

type FacultyProfile = {
  name: string
  email: string
  role: string
  photo: string | null
}

function parseProfile(value: unknown): FacultyProfile {
  if (!isFacultyRecord(value)) throw new Error('The server returned an invalid profile.')
  return {
    name: facultyText(value.name),
    email: facultyText(value.email),
    role: facultyText(value.role, 'Faculty'),
    photo: typeof value.photo === 'string' ? value.photo : null,
  }
}

export default function FacultyProfilePage() {
  const [profile, setProfile] = useState<FacultyProfile | null>(null)
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    void requestFacultyJson<unknown>('/api/profile')
      .then(parseProfile)
      .then((result) => {
        if (!active) return
        setProfile(result)
        setName(result.name)
      })
      .catch((reason: unknown) => {
        if (active) setError(getFacultyErrorMessage(reason))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)
    try {
      const result = await requestFacultyJson<unknown>('/api/profile', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim() }),
      })
      if (!isFacultyRecord(result) || result.success !== true) {
        throw new Error('Unable to save your profile right now.')
      }
      const savedName = facultyText(name).trim().replace(/\s+/g, ' ')
      setName(savedName)
      setProfile((current) => current ? { ...current, name: savedName } : current)
      setSuccess('Your profile name has been updated.')
      window.dispatchEvent(new Event('comlab:faculty-profile-updated'))
    } catch (reason) {
      setError(getFacultyErrorMessage(reason))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="faculty-feature">
      <FacultyPageHeader
        eyebrow="Account settings"
        title="My profile"
      />
      {error && <FacultyAlert>{error}</FacultyAlert>}
      {success && <FacultyAlert tone="success">{success}</FacultyAlert>}
      {loading ? <FacultyLoading label="Loading your profile…" /> : profile && (
        <div className="faculty-two-column">
          <FacultyCard title="Personal information" description="Your name is shown in schedules, equipment accountability, and activity history.">
            <form className="faculty-feature" onSubmit={(event) => void saveProfile(event)}>
              <div className="faculty-profile-grid">
                <label className="faculty-field">
                  <span>Full name</span>
                  <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={120} required />
                </label>
                <label className="faculty-field">
                  <span>Email address</span>
                  <input value={profile.email} type="email" autoComplete="email" readOnly />
                </label>
              </div>
              <div className="faculty-inline-actions">
                <button className="faculty-button faculty-button-primary" type="submit" disabled={saving || !name.trim() || name.trim() === profile.name}>
                  <Save size={14} /> {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </FacultyCard>
          <FacultyCard title="Account overview" description="Account role and email are managed by your institution.">
            <div className="faculty-list">
              <div className="faculty-list-row">
                <span className="faculty-icon-box"><UserRound size={16} /></span>
                <div className="faculty-list-row-main"><strong>{profile.name || 'Faculty member'}</strong><span>Profile name</span></div>
              </div>
              <div className="faculty-list-row">
                <span className="faculty-icon-box"><Mail size={16} /></span>
                <div className="faculty-list-row-main"><strong>{profile.email || 'No email available'}</strong><span>Email address</span></div>
              </div>
              <div className="faculty-list-row">
                <span className="faculty-icon-box"><BadgeCheck size={16} /></span>
                <div className="faculty-list-row-main"><strong>{profile.role}</strong><span>Account role</span></div>
              </div>
            </div>
          </FacultyCard>
        </div>
      )}
    </main>
  )
}

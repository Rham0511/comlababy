import { AlertCircle, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'

export function FacultyPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <header className="faculty-page-heading">
      <div>
        {eyebrow && <span className="admin-section-kicker">{eyebrow}</span>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="faculty-heading-actions">{actions}</div>}
    </header>
  )
}

export function FacultyCard({
  title,
  description,
  actions,
  children,
  bodyClassName = 'faculty-card-body',
}: {
  title: string
  description?: string
  actions?: ReactNode
  children: ReactNode
  bodyClassName?: string
}) {
  return (
    <section className="faculty-card">
      <header className="faculty-card-header">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="faculty-heading-actions">{actions}</div>}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

export function FacultyMetric({
  label,
  value,
  icon,
  detail,
}: {
  label: string
  value: string | number
  icon: ReactNode
  detail?: string
}) {
  return (
    <article className="faculty-metric-card">
      <div>
        <span className="faculty-metric-label">{label}</span>
        <strong className="faculty-metric-value">{value}</strong>
        {detail && <small className="faculty-metric-label">{detail}</small>}
      </div>
      <span className="faculty-metric-icon" aria-hidden="true">{icon}</span>
    </article>
  )
}

export function FacultyStatus({ value }: { value: unknown }) {
  const status = String(value || 'Unknown')
  const normalized = status.trim().toLowerCase()
  const tone = ['returned', 'resolved', 'completed', 'approved', 'serviceable'].includes(normalized)
    ? 'is-success'
    : ['pending', 'in review', 'in progress', 'borrowed'].includes(normalized)
      ? 'is-warning'
      : ['rejected', 'cancelled', 'canceled', 'overdue', 'missing', 'unserviceable'].includes(normalized)
        ? 'is-danger'
        : ''
  return <span className={`faculty-status${tone ? ` ${tone}` : ''}`}>{status}</span>
}

export function FacultyEmpty({ children }: { children: ReactNode }) {
  return <div className="faculty-empty">{children}</div>
}

export function FacultyLoading({ label = 'Loading data…' }: { label?: string }) {
  return (
    <div className="faculty-loading" role="status">
      <LoaderCircle className="faculty-spin" size={18} aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function FacultyAlert({
  children,
  tone = 'error',
}: {
  children: ReactNode
  tone?: 'error' | 'success'
}) {
  return (
    <div className={`faculty-alert is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'error' && <AlertCircle size={16} aria-hidden="true" />}
      <span>{children}</span>
    </div>
  )
}

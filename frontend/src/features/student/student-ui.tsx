import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { studentStatusClass } from './student-api'

export function StudentPageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <header className="student-page-heading">
      <div>
        <span className="student-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  )
}

export function StudentPanel({
  children,
  className = '',
  title,
  description,
  action,
}: {
  children: ReactNode
  className?: string
  title?: string
  description?: string
  action?: ReactNode
}) {
  return (
    <section className={`student-panel ${className}`.trim()}>
      {(title || description || action) && (
        <header className="student-panel-heading">
          <div>
            {title && <h3>{title}</h3>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function StudentMetric({
  icon,
  label,
  value,
  detail,
  href,
}: {
  icon: ReactNode
  label: string
  value: string | number
  detail?: string
  href?: string
}) {
  const content = (
    <>
      <span className="student-metric-icon">{icon}</span>
      <span className="student-metric-copy">
        <span>{label}</span>
        <strong>{value}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </>
  )
  return href
    ? <a className="student-metric" href={href}>{content}</a>
    : <article className="student-metric">{content}</article>
}

export function StudentStatus({ value }: { value: unknown }) {
  const label = typeof value === 'string' && value.trim() ? value.trim() : 'Unknown'
  return <span className={`student-status ${studentStatusClass(label)}`}>{label}</span>
}

export function StudentNotice({
  children,
  tone = 'info',
}: {
  children: ReactNode
  tone?: 'info' | 'success' | 'error' | 'warning'
}) {
  return <div className={`student-notice is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}

export function StudentEmpty({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="student-empty">
      <span aria-hidden="true" className="student-empty-icon"><Inbox size={20} /></span>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}

export function StudentLoading({ label = 'Loading…' }: { label?: string }) {
  return <div className="student-loading" role="status"><span className="student-spinner" />{label}</div>
}

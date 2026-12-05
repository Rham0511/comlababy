import type { ReactNode } from 'react'

type UserDirectoryDocumentProps = {
  count: number
  generatedAt: string
  headings: string[]
  rows: string[][]
}

export type QrDocumentRecord = {
  id: string
  name: string
  image: string
}

function DocumentFrame({
  title,
  summary,
  children,
}: {
  title: string
  summary: string
  children: ReactNode
}) {
  return (
    <main className="document">
      <header className="document-header">
        <p className="document-brand">ComLab Facilities Management</p>
        <h1>{title}</h1>
        <p className="document-meta">{summary}</p>
      </header>
      {children}
    </main>
  )
}

export function UserDirectoryDocument({ count, generatedAt, headings, rows }: UserDirectoryDocumentProps) {
  return (
    <DocumentFrame
      title="User Directory"
      summary={`${count.toLocaleString()} account${count === 1 ? '' : 's'} · Generated ${generatedAt}`}
    >
      <table className="document-table">
        <thead><tr>{headings.map((heading, index) => <th key={`${heading}-${index}`}>{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{value || '—'}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </DocumentFrame>
  )
}

export function InventoryQrDocument({
  records,
  generatedAt,
  title = 'Inventory QR Codes',
}: {
  records: QrDocumentRecord[]
  generatedAt: string
  title?: string
}) {
  const rows: QrDocumentRecord[][] = []
  for (let index = 0; index < records.length; index += 3) {
    rows.push(records.slice(index, index + 3))
  }

  return (
    <DocumentFrame
      title={title}
      summary={`${records.length.toLocaleString()} QR code${records.length === 1 ? '' : 's'} · Generated ${generatedAt}`}
    >
      <table className="document-qr-grid">
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {Array.from({ length: 3 }, (_, columnIndex) => {
                const record = row[columnIndex]
                return (
                  <td key={columnIndex}>
                    {record && <article className="document-qr-card">
                      <img src={record.image} alt={`QR code for ${record.id}`} />
                      <h2>{record.id}</h2>
                      <p>{record.name}</p>
                    </article>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </DocumentFrame>
  )
}

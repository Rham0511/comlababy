import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const documentStyles = `
  @page{size:A4;margin:14mm}
  *{box-sizing:border-box}
  body{margin:0;background:#fff;color:#17241b;font:12px/1.45 Arial,sans-serif}
  .document{max-width:1100px;margin:0 auto;padding:24px}
  .document-header{border-bottom:2px solid #166534;margin-bottom:18px;padding-bottom:12px}
  .document-brand{color:#166534;font-size:10px;font-weight:700;letter-spacing:.12em;margin:0 0 5px;text-transform:uppercase}
  .document-header h1{color:#14532d;font-size:22px;letter-spacing:.01em;margin:0}
  .document-meta{color:#64746a;font-size:11px;margin:5px 0 0}
  .document-table{border-collapse:collapse;table-layout:auto;width:100%}
  .document-table th,.document-table td{border:1px solid #d5e2d8;overflow-wrap:anywhere;padding:7px 8px;text-align:left;vertical-align:top}
  .document-table th{background:#166534;color:#fff;font-size:9px;letter-spacing:.05em;text-transform:uppercase}
  .document-table tbody tr:nth-child(even){background:#f1f7f2}
  .document-qr-grid{border-collapse:separate;border-spacing:8px;table-layout:fixed;width:100%}
  .document-qr-grid td{padding:0;vertical-align:top;width:33.333%}
  .document-qr-card{border:1px solid #cbd5e1;border-radius:10px;break-inside:avoid;padding:14px;text-align:center}
  .document-qr-card img{display:block;height:auto;max-width:190px;width:100%}
  .document-qr-card h2{color:#14532d;font-size:14px;margin:8px 0 3px;overflow-wrap:anywhere}
  .document-qr-card p{color:#475569;font-size:11px;margin:0;overflow-wrap:anywhere}
  @media print{
    .document{max-width:none;padding:0}
    .document-table thead{display:table-header-group}
    .document-table tr,.document-qr-card{break-inside:avoid;page-break-inside:avoid}
    .document-qr-grid{border-spacing:6px}
  }
`

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character)
}

export function renderDocumentHtml(title: string, template: ReactNode, autoPrint = false) {
  const printScript = autoPrint
    ? '<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),250),{once:true})</script>'
    : ''
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${documentStyles}</style></head><body>${renderToStaticMarkup(template)}${printScript}</body></html>`
}

export function writePrintableDocument(printable: Window, title: string, template: ReactNode) {
  printable.document.open()
  printable.document.write(renderDocumentHtml(title, template, true))
  printable.document.close()
}

import React from 'react';
import HTMLtoDOCX from 'html-to-docx';
import {
  Document as PdfDocument,
  Image as PdfImage,
  Page as PdfPage,
  StyleSheet,
  Text as PdfText,
  View as PdfView,
  renderToBuffer
} from '@react-pdf/renderer';
import { renderToStaticMarkup } from 'react-dom/server';

const h = React.createElement;
const GREEN = '#166534';
const DARK_GREEN = '#14532D';
const PALE_GREEN = '#F1F7F2';
const BORDER_GREEN = '#D5E2D8';
const TEXT = '#26332B';
const MUTED = '#68766D';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character] || character);
}

const pdfStyles = StyleSheet.create({
  page: { paddingTop: 44, paddingRight: 48, paddingBottom: 52, paddingLeft: 48, color: TEXT, fontFamily: 'Helvetica', fontSize: 9 },
  letterhead: { alignItems: 'center', borderBottomColor: GREEN, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, paddingBottom: 12 },
  logo: { height: 48, objectFit: 'contain', width: 48 },
  headerCenter: { alignItems: 'center', flexGrow: 1, paddingHorizontal: 8 },
  school: { color: DARK_GREEN, fontSize: 12, fontWeight: 'bold', marginBottom: 3 },
  campus: { color: TEXT, fontSize: 9, marginBottom: 3 },
  brand: { color: DARK_GREEN, fontSize: 10, fontWeight: 'bold' },
  title: { color: DARK_GREEN, fontSize: 15, fontWeight: 'bold', marginBottom: 12, textAlign: 'center' },
  sectionTitle: { borderBottomColor: BORDER_GREEN, borderBottomWidth: 1, color: DARK_GREEN, fontSize: 10, fontWeight: 'bold', marginBottom: 7, marginTop: 12, paddingBottom: 4 },
  infoRow: { borderBottomColor: BORDER_GREEN, borderBottomWidth: 0.5, flexDirection: 'row' },
  infoLabel: { backgroundColor: PALE_GREEN, color: DARK_GREEN, fontWeight: 'bold', padding: 6, width: '22%' },
  infoValue: { padding: 6, width: '28%' },
  serviceRow: { borderColor: BORDER_GREEN, borderWidth: 0.5, flexDirection: 'row' },
  serviceLabel: { backgroundColor: PALE_GREEN, color: DARK_GREEN, fontWeight: 'bold', padding: 7, width: '30%' },
  serviceValue: { padding: 7, width: '70%' },
  signatures: { flexDirection: 'row', marginTop: 22 },
  signature: { borderColor: BORDER_GREEN, borderWidth: 0.5, padding: 10, width: '50%' },
  signatureLabel: { color: DARK_GREEN, fontWeight: 'bold', marginBottom: 34, textAlign: 'center' },
  signatureLine: { borderBottomColor: '#59635C', borderBottomWidth: 0.5, marginHorizontal: 8, marginBottom: 5 },
  centered: { textAlign: 'center' },
  muted: { color: MUTED },
  footer: { bottom: 20, color: MUTED, fontSize: 7, left: 48, position: 'absolute', right: 48, textAlign: 'center' },
  genericSection: { marginBottom: 12 },
  genericHeading: { color: DARK_GREEN, fontSize: 10, fontWeight: 'bold', marginBottom: 4 },
  genericBody: { lineHeight: 1.4 }
});

function documentHtml(title, content) {
  const styles = `
    @page{size:A4;margin:1.6cm}
    body{color:#26332b;font:11pt Arial,sans-serif}
    h1{color:#14532d;font-size:20pt;margin:0 0 8pt;text-align:center}
    h2{color:#14532d;font-size:13pt;margin:14pt 0 6pt}
    p{margin:4pt 0}
    table{border-collapse:collapse;table-layout:fixed;width:100%}
    th,td{border:1px solid #d5e2d8;padding:6pt;vertical-align:top}
    th{background:#166534;color:#fff;font-weight:bold}
    .document-brand{color:#166534;font-size:9pt;font-weight:bold;letter-spacing:1pt;text-align:center;text-transform:uppercase}
    .document-meta{color:#68766d;font-size:9pt;text-align:center}
    .document-label{background:#f1f7f2;color:#14532d;font-weight:bold;width:22%}
    .document-signature{padding:10pt;text-align:center;width:50%}
  `;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${styles}</style></head><body>${renderToStaticMarkup(content)}</body></html>`;
}

export async function createReactDocx(title, content, options = {}) {
  const orientation = options.orientation || 'portrait';
  return HTMLtoDOCX(documentHtml(title, content), null, {
    orientation,
    pageSize: { width: 11906, height: 16838 },
    margins: { top: 900, right: 720, bottom: 900, left: 720, footer: 420 },
    font: 'Arial',
    fontSize: 22,
    pageNumber: true,
    footer: true,
    footerHTMLString: '<p style="font-family:Arial;font-size:8pt;color:#68766d;text-align:center">ComLab Facilities Management System · Page</p>',
    table: { row: { cantSplit: true, repeatTableHeader: true } },
    title,
    creator: 'ComLab Facilities Management System',
    description: title,
    ...options
  });
}

function HtmlDocument({ title, summary, brandContent, children }) {
  return h('main', { style: { color: TEXT, fontFamily: 'Arial, sans-serif', fontSize: '11pt' } },
    h('header', { style: { borderBottom: `2px solid ${GREEN}`, marginBottom: 16, paddingBottom: 10 } },
      brandContent,
      h('p', { className: 'document-brand', style: { color: GREEN, fontSize: '9pt', fontWeight: 'bold', letterSpacing: '1pt', margin: 0, textAlign: 'center', textTransform: 'uppercase' } }, 'ComLab Facilities Management'),
      h('h1', { style: { color: DARK_GREEN, fontSize: '20pt', margin: '6pt 0', textAlign: 'center' } }, title),
      h('p', { className: 'document-meta', style: { color: MUTED, fontSize: '9pt', margin: 0, textAlign: 'center' } }, summary)
    ),
    children
  );
}

function HtmlTable({ headers, rows }) {
  return h('table', { style: { borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' } },
    h('thead', null, h('tr', null, headers.map((header, index) => h('th', {
      key: `${header}-${index}`,
      style: { backgroundColor: GREEN, border: `1px solid ${BORDER_GREEN}`, color: '#fff', fontSize: '9pt', padding: '6pt', textAlign: 'left' }
    }, header)))),
    h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((value, cellIndex) => h('td', {
      key: cellIndex,
      style: { backgroundColor: rowIndex % 2 ? PALE_GREEN : '#fff', border: `1px solid ${BORDER_GREEN}`, padding: '6pt', verticalAlign: 'top' }
    }, value || '—')))))
  );
}

export function UserDirectoryHtmlDocument({ groups, labels, generatedAt, count }) {
  return h(HtmlDocument, {
    title: 'USER DIRECTORY EXPORT',
    summary: `${count.toLocaleString()} account${count === 1 ? '' : 's'} · Generated ${generatedAt}`,
    children: groups.map((group) => h('section', { key: group.label, style: { marginTop: 12 } },
      h('h2', { style: { color: DARK_GREEN, fontSize: '12pt', margin: '12pt 0 5pt' } }, `${group.label} (${group.accounts.length})`),
      h(HtmlTable, { headers: labels, rows: group.accounts })
    ))
  });
}

export function AttendanceHtmlDocument({ schedule, records, counts, subject, courseSection }) {
  const headers = ['Student ID', 'Student name', 'Course / section', 'Class date', 'Status', 'Time in', 'PC set', 'Recorded at'];
  return h(HtmlDocument, {
    title: 'Student Attendance History',
    summary: `${subject} · ${courseSection} · ${schedule.campus || 'Campus not set'}`,
    children: h(React.Fragment, null,
      h('table', { style: { borderCollapse: 'collapse', marginBottom: 14, width: '100%' } },
        h('tbody', null, [
          ['Instructor', schedule.instructor || 'Not set', 'Laboratory', schedule.laboratoryRoom || 'Not set'],
          ['Day', schedule.dayOfWeek || 'Not set', 'Scheduled time', [schedule.startTime, schedule.endTime].filter(Boolean).join(' – ') || 'Not set'],
          ['Present', counts.present, 'Late', counts.late],
          ['Absent', counts.absent, 'Total records', records.length]
        ].map((row, rowIndex) => h('tr', { key: rowIndex }, row.map((value, cellIndex) => h('td', {
          key: cellIndex,
          style: { backgroundColor: cellIndex % 2 === 0 ? PALE_GREEN : '#fff', border: `1px solid ${BORDER_GREEN}`, padding: '6pt', width: '25%' }
        }, value))))
      )),
      h(HtmlTable, { headers, rows: records })
    )
  });
}

export function TechnicianHtmlDocument({ title, report, blocks }) {
  const metadata = [
    ['Report ID', report.reportId || `TECH-${report.id}`],
    ['Report date', report.reportDate || 'Not specified'],
    ['Technician', report.technicianName || 'Technician'],
    ['Campus', report.campusId || 'Not specified']
  ];
  return h(HtmlDocument, {
    title,
    summary: `Report ${report.reportId || `TECH-${report.id}`}`,
    children: h(React.Fragment, null,
      h(HtmlTable, { headers: ['Report details', 'Value'], rows: metadata }),
      h('h2', { style: { color: DARK_GREEN, fontSize: '13pt', margin: '14pt 0 6pt' } }, 'Service details'),
      ...blocks.filter((block) => block.heading || block.body).map((block, index) => h('section', { key: index, style: { marginBottom: 8 } },
        block.heading && h('h3', { style: { color: GREEN, fontSize: '10pt', margin: '8pt 0 3pt' } }, block.heading),
        block.body && h('p', { style: { lineHeight: 1.4, margin: '3pt 0', whiteSpace: 'pre-wrap' } }, block.body)
      )),
      report.recommendations && h('section', { style: { marginTop: 12 } },
        h('h2', { style: { color: DARK_GREEN, fontSize: '13pt' } }, 'Follow-up recommendations'),
        h('p', { style: { whiteSpace: 'pre-wrap' } }, report.recommendations)
      ),
      report.reviewComments && h('section', { style: { marginTop: 12 } },
        h('h2', { style: { color: DARK_GREEN, fontSize: '13pt' } }, 'Administrator notes'),
        h('p', { style: { whiteSpace: 'pre-wrap' } }, report.reviewComments)
      )
    )
  });
}

export function createTechnicianReportDocx(report, title, blocks) {
  const content = h(TechnicianHtmlDocument, { title, report, blocks });
  return createReactDocx(`${title} ${report.reportId || report.id}`, content);
}

export async function createAttendanceDocx({ schedule, records, counts, subject, courseSection }) {
  const content = h(AttendanceHtmlDocument, { schedule, records, counts, subject, courseSection });
  return createReactDocx('Student Attendance History', content, { orientation: 'landscape' });
}

export function MaintenanceServiceHtmlDocument({ data, infoRows, serviceRows, logos }) {
  const infoHeaders = ['Field', 'Value', 'Field', 'Value'];
  return h(HtmlDocument, {
    title: 'MAINTENANCE SERVICE REPORT',
    summary: `${data.campusHeader} · Report ${data.reportId}`,
    brandContent: h('table', { style: { borderCollapse: 'collapse', marginBottom: 8, tableLayout: 'fixed', width: '100%' } },
      h('tbody', null, h('tr', null,
        h('td', { style: { padding: 4, textAlign: 'left', width: '15%' } },
          h('img', { alt: 'Mindoro State University logo', height: '58', src: logos.university, width: '58' })
        ),
        h('td', { style: { padding: 4, textAlign: 'center', width: '70%' } },
          h('p', { style: { color: DARK_GREEN, fontSize: '14pt', fontWeight: 'bold', margin: '2pt 0' } }, 'Republic of the Philippines'),
          h('p', { style: { color: DARK_GREEN, fontSize: '14pt', fontWeight: 'bold', margin: '2pt 0' } }, 'MINDORO STATE UNIVERSITY'),
          h('p', { style: { fontSize: '10pt', margin: '2pt 0' } }, data.campusHeader)
        ),
        h('td', { style: { padding: 4, textAlign: 'right', width: '15%' } },
          h('img', { alt: 'College of Computer Studies logo', height: '58', src: logos.ccs, width: '58' })
        )
      ))
    ),
    children: h(React.Fragment, null,
      h('h2', { style: { color: DARK_GREEN, fontSize: '13pt', margin: '12pt 0 6pt' } }, 'Report information'),
      h(HtmlTable, { headers: infoHeaders, rows: infoRows }),
      h('h2', { style: { color: DARK_GREEN, fontSize: '13pt', margin: '14pt 0 6pt' } }, 'Service details'),
      h(HtmlTable, { headers: ['Service item', 'Details'], rows: serviceRows }),
      h('table', { style: { borderCollapse: 'collapse', marginTop: 18, tableLayout: 'fixed', width: '100%' } },
        h('tbody', null, h('tr', null, [
          { label: 'Prepared by:', name: data.technician.toUpperCase(), role: 'Technician' },
          { label: 'Noted by:', name: data.notedBy ? data.notedBy.toUpperCase() : '', role: 'Laboratory In-charge / Supervisor' },
          ...(data.approvedBy ? [{ label: 'Approved by:', name: data.approvedBy.toUpperCase(), role: data.approvedByRole }] : [])
        ].map((signer) => h('td', {
          key: signer.label,
          style: { border: `1px solid ${BORDER_GREEN}`, padding: '10pt', textAlign: 'center', width: `${100 / (data.approvedBy ? 3 : 2)}%` }
        },
        h('strong', { style: { color: DARK_GREEN, display: 'block', marginBottom: 34 } }, signer.label),
        h('div', { style: { borderBottom: '1px solid #59635C', margin: '0 8pt 4pt' } }),
        h('strong', null, signer.name || ' '),
        h('p', { style: { margin: '3pt 0' } }, signer.role),
        h('p', { style: { margin: '3pt 0' } }, 'Date:')))))
    )
  )
  });
}

function PdfMaintenanceReport({ data, infoRows, serviceRows, logos }) {
  return h(PdfDocument, { title: `Maintenance Service Report ${data.reportId}`, author: 'ComLab Facilities Management System' },
    h(PdfPage, { size: 'A4', style: pdfStyles.page, wrap: true },
      h(PdfView, { style: pdfStyles.letterhead },
        h(PdfImage, { src: logos.university, style: pdfStyles.logo }),
        h(PdfView, { style: pdfStyles.headerCenter },
          h(PdfText, { style: pdfStyles.school }, 'MINDORO STATE UNIVERSITY'),
          h(PdfText, { style: pdfStyles.campus }, data.campusHeader),
          h(PdfText, { style: pdfStyles.brand }, 'ComLab Facilities Management')
        ),
        h(PdfImage, { src: logos.ccs, style: pdfStyles.logo })
      ),
      h(PdfText, { style: pdfStyles.title }, 'MAINTENANCE SERVICE REPORT'),
      h(PdfText, { style: pdfStyles.sectionTitle }, 'Report Information'),
      ...infoRows.map((row, index) => h(PdfView, { key: `info-${index}`, style: pdfStyles.infoRow, wrap: false },
        h(PdfText, { style: pdfStyles.infoLabel }, row[0]),
        h(PdfText, { style: pdfStyles.infoValue }, row[1] || 'N/A'),
        h(PdfText, { style: pdfStyles.infoLabel }, row[2]),
        h(PdfText, { style: pdfStyles.infoValue }, row[3] || 'N/A')
      )),
      h(PdfText, { style: pdfStyles.sectionTitle }, 'Service Details'),
      ...serviceRows.map((row, index) => h(PdfView, { key: `service-${index}`, style: pdfStyles.serviceRow },
        h(PdfText, { style: pdfStyles.serviceLabel }, row[0]),
        h(PdfText, { style: pdfStyles.serviceValue }, row[1] || 'N/A')
      )),
      h(PdfView, { style: pdfStyles.signatures, wrap: false },
        ...[
          { label: 'Prepared by:', name: data.technician.toUpperCase(), role: 'Technician' },
          { label: 'Noted by:', name: data.notedBy ? data.notedBy.toUpperCase() : '', role: 'Laboratory In-charge / Supervisor' },
          ...(data.approvedBy ? [{ label: 'Approved by:', name: data.approvedBy.toUpperCase(), role: data.approvedByRole }] : [])
        ].map((signer) => h(PdfView, { key: signer.label, style: { ...pdfStyles.signature, width: data.approvedBy ? '33.333%' : '50%' } },
          h(PdfText, { style: pdfStyles.signatureLabel }, signer.label),
          h(PdfView, { style: pdfStyles.signatureLine }),
          h(PdfText, { style: pdfStyles.centered }, signer.name || ' '),
          h(PdfText, { style: [pdfStyles.centered, pdfStyles.muted] }, signer.role),
          h(PdfText, { style: [pdfStyles.centered, pdfStyles.muted] }, 'Date:')
        ))
      ),
      h(PdfText, {
        fixed: true,
        style: pdfStyles.footer,
        render: ({ pageNumber, totalPages }) => `Report ID: ${data.reportId}  |  Page ${pageNumber} of ${totalPages}  |  Generated by ComLab Facilities Management System`
      })
    )
  );
}

export function renderMaintenanceServicePdf({ data, infoRows, serviceRows, logos }) {
  return renderToBuffer(h(PdfMaintenanceReport, { data, infoRows, serviceRows, logos }));
}

function PdfTechnicianReport({ report, title, blocks }) {
  return h(PdfDocument, { title: `${title} ${report.reportId || report.id}`, author: 'ComLab Facilities Management System' },
    h(PdfPage, { size: 'A4', style: pdfStyles.page },
      h(PdfView, { style: { backgroundColor: DARK_GREEN, marginBottom: 15, padding: 16 } },
        h(PdfText, { style: { color: '#fff', fontSize: 18, fontWeight: 'bold' } }, 'COMLAB'),
        h(PdfText, { style: { color: '#C4E8D0', fontSize: 9, marginTop: 5 } }, title)
      ),
      h(PdfText, { style: { color: DARK_GREEN, fontSize: 14, fontWeight: 'bold', marginBottom: 7 } }, report.reportId || `TECH-${report.id}`),
      h(PdfText, { style: [pdfStyles.muted, { marginBottom: 4 }] }, `Report date: ${report.reportDate || 'Not specified'}`),
      h(PdfText, { style: { marginBottom: 4 } }, `Technician: ${report.technicianName || 'Technician'}`),
      h(PdfText, { style: [pdfStyles.muted, { marginBottom: 9 }] }, `Campus: ${report.campusId || 'Not specified'}`),
      ...blocks.filter((block) => block.heading || block.body).map((block, index) => h(PdfView, { key: index, style: pdfStyles.genericSection },
        block.heading && h(PdfText, { style: pdfStyles.genericHeading }, block.heading),
        block.body && h(PdfText, { style: pdfStyles.genericBody }, block.body)
      )),
      report.recommendations && h(PdfView, { style: pdfStyles.genericSection },
        h(PdfText, { style: pdfStyles.sectionTitle }, 'Follow-up recommendations'),
        h(PdfText, { style: pdfStyles.genericBody }, report.recommendations)
      ),
      report.reviewComments && h(PdfView, { style: pdfStyles.genericSection },
        h(PdfText, { style: pdfStyles.sectionTitle }, 'Administrator notes'),
        h(PdfText, { style: pdfStyles.genericBody }, report.reviewComments)
      ),
      h(PdfText, {
        fixed: true,
        style: pdfStyles.footer,
        render: ({ pageNumber, totalPages }) => `${report.reportId || `TECH-${report.id}`}  |  Page ${pageNumber} of ${totalPages}`
      })
    )
  );
}

export function renderTechnicianReportPdf(report, title, blocks) {
  return renderToBuffer(h(PdfTechnicianReport, { report, title, blocks }));
}

import React from 'react';
import { readFileSync } from 'node:fs';
import {
  formatReportDate,
  formatSubmittedAt,
  getMaintenanceReportDetails
} from './maintenanceReportData.js';
import {
  createReactDocx,
  MaintenanceServiceHtmlDocument,
  renderMaintenanceServicePdf
} from './reactDocumentTemplates.js';

const h = React.createElement;
const UNIVERSITY_LOGO = readFileSync(new URL('../public/images/minsu-logo.png.jpg', import.meta.url));
const CCS_LOGO = readFileSync(new URL('../img/ccs_logo.png', import.meta.url));
const LOGOS = {
  university: `data:image/jpeg;base64,${UNIVERSITY_LOGO.toString('base64')}`,
  ccs: `data:image/png;base64,${CCS_LOGO.toString('base64')}`
};

const normalizeHyphens = (value) => String(value ?? '').replace(/[‐‑‒–—−]/g, '-');

function compactEquipmentArea(value, campusName = '') {
  let segments = normalizeHyphens(value).split(/\s*[·•]\s*/).map((part) => part.trim()).filter(Boolean);
  if (!segments.length || segments[0].toUpperCase() === 'N/A') return 'N/A';
  const campusKey = normalizeHyphens(campusName).replace(/\s+Campus$/i, '').trim().toLowerCase();
  let entireArea = false;
  segments = segments.flatMap((part) => {
    if (/^entire (?:laboratory )?area\b/i.test(part)) {
      entireArea = true;
      part = part.replace(/^entire (?:laboratory )?area\b/i, '').replace(/^\s*-\s*/, '').trim();
      if (!part) return [];
    }
    const campusAndRoom = part.match(/^(.+?\s+Campus)\s+-\s+(.+)$/i);
    if (campusAndRoom) part = campusAndRoom[2].trim();
    const normalizedPart = part.replace(/\s+Campus$/i, '').trim().toLowerCase();
    if (/\s+Campus$/i.test(part) || (campusKey && normalizedPart === campusKey)) return [];
    const equipmentIdAndName = part.match(/^([A-Z0-9]+(?:[-_][A-Z0-9]+)+)\s+-\s+(.+)$/i);
    if (equipmentIdAndName) part = equipmentIdAndName[2].trim();
    return [part];
  });
  if (entireArea) segments.unshift('Entire laboratory area');
  return segments.map((part) => part.replace(/\s+-\s+/g, ', ')).join(' · ') || (entireArea ? 'Entire laboratory area' : 'N/A');
}

function normalizeCampusName(value) {
  return normalizeHyphens(value || 'N/A').trim().replace(/\s+Campus$/i, '').trim() || 'N/A';
}

function statusLabel(value) {
  const status = String(value || 'draft');
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function getDocumentData(report = {}) {
  const technicianName = normalizeHyphens(report.technicianName || '').trim().replace(/\s+/g, ' ');
  if (!technicianName || ['technician', 'lab technician', 'laboratory technician', 'n/a'].includes(technicianName.toLowerCase())) {
    throw new Error('A full technician name is required. Complete your profile before downloading this report.');
  }
  const campus = normalizeCampusName(report.campusId);
  const details = getMaintenanceReportDetails(report);
  for (const [key, value] of Object.entries(details)) details[key] = normalizeHyphens(value || 'N/A');
  details.equipmentArea = compactEquipmentArea(details.equipmentArea, campus);
  return {
    reportId: normalizeHyphens(report.reportId || `TECH-${report.id || 'N/A'}`),
    reportDate: normalizeHyphens(formatReportDate(report.reportDate)),
    submittedAt: normalizeHyphens(formatSubmittedAt(report.submittedAt)),
    technician: technicianName,
    notedBy: normalizeHyphens(report.notedByName || '').trim(),
    approvedBy: normalizeHyphens(report.approvedByName || '').trim(),
    approvedByRole: normalizeHyphens(report.approvedByRole || 'Approving Authority'),
    equipmentPropertyNo: normalizeHyphens(report.equipmentPropertyNo || '').trim() || 'N/A',
    campus,
    campusHeader: campus === 'N/A' ? 'N/A Campus' : `${campus} Campus`,
    status: statusLabel(report.status),
    details,
    recommendations: normalizeHyphens(report.recommendations || '').trim() || 'N/A'
  };
}

function createServiceRows(data) {
  const start = String(data.details.timeStarted || '').trim();
  const end = String(data.details.timeCompleted || '').trim();
  let duration = 'N/A';
  if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(end) && end >= start) {
    const minutes = Number(end.slice(0, 2)) * 60 + Number(end.slice(3, 5)) - (Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)));
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    duration = `${hours ? `${hours} hr${hours === 1 ? '' : 's'}` : ''}${hours && remainder ? ' ' : ''}${remainder ? `${remainder} min${remainder === 1 ? '' : 's'}` : ''}${!hours && !remainder ? '0 mins' : ''}`;
  }
  const timeSummary = [
    start && start !== 'N/A' ? `Start: ${start}` : '',
    end && end !== 'N/A' ? `Completed: ${end}` : '',
    duration !== 'N/A' ? `Duration: ${duration}` : ''
  ].filter(Boolean).join('\n') || 'N/A';
  return [
    ['Equipment / area', data.details.equipmentArea || 'N/A'],
    ['Equipment ID / Property No.', data.equipmentPropertyNo],
    ['Reported issue or assigned task', data.details.reportedIssue || 'N/A'],
    ['Inspection findings', data.details.inspectionFindings || 'N/A'],
    ['Parts or materials used', data.details.partsMaterialsUsed || 'N/A'],
    ['Work performed', data.details.workPerformed || 'N/A'],
    ['Outcome and verification', data.details.outcomeVerification || 'N/A'],
    ['Time and duration', timeSummary],
    ['Recommended follow-up', data.recommendations]
  ];
}

function reportInformationRows(data) {
  return [
    ['Report ID', data.reportId, 'Report date', data.reportDate],
    ['Date submitted', data.submittedAt, 'Status', data.status],
    ['Technician', data.technician, 'Campus', data.campus]
  ];
}

export async function createMaintenanceServiceDocx(report) {
  const data = getDocumentData(report);
  const title = `Maintenance Service Report ${data.reportId}`;
  const content = h(MaintenanceServiceHtmlDocument, {
    data,
    infoRows: reportInformationRows(data),
    serviceRows: createServiceRows(data),
    logos: LOGOS
  });
  return createReactDocx(title, content);
}

export function createMaintenanceServicePdf(report) {
  const data = getDocumentData(report);
  return renderMaintenanceServicePdf({
    data,
    infoRows: reportInformationRows(data),
    serviceRows: createServiceRows(data),
    logos: LOGOS
  });
}

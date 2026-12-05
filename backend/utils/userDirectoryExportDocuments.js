import React from 'react';
import {
  createReactDocx,
  UserDirectoryHtmlDocument
} from './reactDocumentTemplates.js';

function isVerified(value) {
  return value === true || value === 1 || String(value).trim().toLowerCase() === 'true';
}

function formatYearSection(user) {
  const year = String(user.year || '').trim().replace(/\s+/g, ' ');
  const section = String(user.section || '').trim().replace(/\s+/g, ' ');
  if (year && section) return `${year} - ${section}`;
  const savedValue = String(user.year_section || '').trim().replace(/\s+/g, ' ');
  if (savedValue) return savedValue;
  return [year, section].filter(Boolean).join(' - ');
}

function getYearSectionSortValue(user) {
  const value = formatYearSection(user);
  if (!value) return { rank: 999, section: '', label: 'No Year / Section' };

  const match = value.match(/(?:^|[\s-])(I{1,4}|IV|V?I{0,3}|[1-4])(?:st|nd|rd|th)?\s*(?:Year)?(?:\s*[-]\s*)?/i);
  let rank = 999;
  if (match) {
    const number = match[1].toUpperCase();
    if (/^\d+$/.test(number)) rank = Number(number);
    else {
      const roman = { I: 1, II: 2, III: 3, IV: 4 };
      rank = roman[number] || 999;
    }
  }

  const ordinalMatch = value.match(/([1-4])(?:st|nd|rd|th)\s+year/i);
  if (ordinalMatch) rank = Number(ordinalMatch[1]);
  const sectionMatch = value.match(/(?:-\s*)?(F\d+|[A-Z]\d*)\s*$/i);
  return {
    rank,
    section: sectionMatch ? sectionMatch[1].toUpperCase() : value,
    label: value
  };
}

export function compareUsersByYearSection(left, right) {
  const leftValue = getYearSectionSortValue(left);
  const rightValue = getYearSectionSortValue(right);
  if (leftValue.rank !== rightValue.rank) return leftValue.rank - rightValue.rank;
  if (leftValue.section !== rightValue.section) return leftValue.section.localeCompare(rightValue.section, 'en', { numeric: true });
  return String(left.name || '').localeCompare(String(right.name || ''), 'en', { sensitivity: 'base', numeric: true });
}

export function sortUsersByYearSection(users) {
  return [...users].sort(compareUsersByYearSection);
}

export function groupUsersByYearSection(users) {
  const groups = new Map();
  sortUsersByYearSection(users).forEach((user) => {
    const label = formatYearSection(user) || 'No Year / Section';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(user);
  });
  return [...groups.entries()].map(([label, accounts]) => ({ label, accounts }));
}

export function formatUserDirectoryValue(user, field) {
  if (field === 'year_section') return formatYearSection(user);
  if (field === 'email_verified') return isVerified(user.email_verified) ? 'Verified' : 'Unverified';

  const value = user[field];
  if (field === 'createdAt' || field === 'last_login_at') {
    if (!value) return '';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
  }
  return value == null ? '' : String(value);
}

function formatDocxValue(user, field) {
  if (field !== 'createdAt' && field !== 'last_login_at') {
    return formatUserDirectoryValue(user, field);
  }
  const value = user[field];
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export async function createUserDirectoryDocx({ users, fields, labels, generatedAt = new Date() }) {
  if (!Array.isArray(users) || !users.length) throw new Error('At least one account is required for a Word export.');
  if (!Array.isArray(fields) || !fields.length || !Array.isArray(labels) || fields.length !== labels.length) {
    throw new Error('Word export fields and labels must be provided in matching order.');
  }

  const groups = groupUsersByYearSection(users).map((group) => ({
    label: group.label,
    accounts: group.accounts.map((user) => fields.map((field) => formatDocxValue(user, field)))
  }));
  const generatedLabel = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(generatedAt);
  const content = React.createElement(UserDirectoryHtmlDocument, {
    groups,
    labels,
    generatedAt: generatedLabel,
    count: users.length
  });
  return createReactDocx('ComLab User Directory Export', content, {
    orientation: fields.length > 6 ? 'landscape' : 'portrait'
  });
}

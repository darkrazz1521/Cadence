import { parseDateKeyToUtcMs } from './recurrence.js';

export const FORBIDDEN_OBJECT_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);

export function isForbiddenObjectKey(key) {
  return typeof key !== 'string' || FORBIDDEN_OBJECT_KEYS.has(key);
}

export function isSafeCategoryKey(rawCategory) {
  if (typeof rawCategory !== 'string') return false;
  const trimmed = rawCategory.trim();
  if (!trimmed || trimmed.length > 40) return false;
  if (trimmed.startsWith('$') || trimmed.includes('.')) return false;
  return !FORBIDDEN_OBJECT_KEYS.has(trimmed);
}

export function parseBoundedFiniteNumber(
  raw,
  { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false, fieldName = 'value' } = {}
) {
  if (raw === null || raw === '' || typeof raw === 'boolean' || typeof raw === 'object') {
    return { error: `${fieldName} must be a finite number.` };
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return { error: `${fieldName} must be a finite number.` };
  }
  const normalized = integer ? Math.round(num) : num;
  if (normalized < min || normalized > max) {
    return { error: `${fieldName} must be between ${min} and ${max}.` };
  }
  return { value: normalized, error: null };
}

export function parseTimezoneOffsetMinutes(raw, defaultValue = 0) {
  if (raw === undefined || raw === null || raw === '') {
    return { value: defaultValue, error: null };
  }
  const parsed = parseBoundedFiniteNumber(raw, {
    min: -840,
    max: 840,
    integer: true,
    fieldName: 'Timezone offset',
  });
  return parsed;
}

export function isValidDateKey(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return false;
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return !Number.isNaN(utc.getTime()) && utc.toISOString().slice(0, 10) === dateKey;
}

export function getInclusiveDateSpanDays(startDateKey, endDateKey) {
  const startMs = parseDateKeyToUtcMs(startDateKey);
  const endMs = parseDateKeyToUtcMs(endDateKey);
  return Math.floor((endMs - startMs) / 86400000) + 1;
}

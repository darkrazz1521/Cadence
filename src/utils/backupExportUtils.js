import { getLocalDateKey } from './timeUtils.js';

const CSV_FORMULA_PREFIX_REGEX = /^[\s\u0000-\u001F]*[=+\-@]|^[\t\r]/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_JSON_BACKUP_BYTES = 2 * 1024 * 1024; // 2 MB guard
const MAX_RESTORE_TASKS = 1000;
const MAX_RESTORE_TEMPLATES = 50;
const MAX_RESTORE_SUBTASKS = 50;
const MAX_ACTUAL_SECONDS = 31622400;
const FORBIDDEN_BACKUP_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);
const ALLOWED_PRIORITIES = new Set(['p1', 'p2', 'p3']);
const ALLOWED_ENERGIES = new Set(['deep', 'light']);
const ALLOWED_STATUSES = new Set(['pending', 'in_progress', 'completed']);
const ALLOWED_RECURRENCES = new Set(['none', 'daily', 'weekdays', 'weekly']);

function stripUnsafeBackupKeys(value) {
  if (typeof value === 'string') {
    return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  }
  if (Array.isArray(value)) {
    return value.map(stripUnsafeBackupKeys);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.') || FORBIDDEN_BACKUP_KEYS.has(k)) {
        continue;
      }
      Object.defineProperty(out, k, {
        value: stripUnsafeBackupKeys(v),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}

function isValidCalendarDateKey(key) {
  if (typeof key !== 'string' || !DATE_KEY_REGEX.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return !Number.isNaN(dt.getTime()) && dt.toISOString().slice(0, 10) === key;
}

function sanitizeSafeCategory(rawCat) {
  if (typeof rawCat !== 'string') return 'Deep Work';
  const clean = rawCat.trim().slice(0, 40);
  if (!clean || clean.startsWith('$') || clean.includes('.') || FORBIDDEN_BACKUP_KEYS.has(clean)) {
    return 'Deep Work';
  }
  return clean;
}

function sanitizeBackupSubtasks(rawSubtasks) {
  if (!Array.isArray(rawSubtasks)) return [];
  return rawSubtasks
    .slice(0, MAX_RESTORE_SUBTASKS)
    .map((sub, idx) => {
      const title =
        typeof sub === 'string'
          ? sub.trim().slice(0, 160)
          : typeof sub?.title === 'string'
          ? sub.title.trim().slice(0, 160)
          : '';
      if (!title) return null;
      const id =
        typeof sub?.id === 'string' && sub.id.trim()
          ? sub.id.trim().slice(0, 64)
          : `sub_rest_${Date.now().toString(36)}_${idx}`;
      return {
        id,
        title,
        isCompleted: Boolean(sub?.isCompleted),
      };
    })
    .filter(Boolean);
}

function normalizeRestoredTask(raw, forceInbox = null) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
  if (!title) return null;

  const isInbox = forceInbox !== null ? forceInbox : Boolean(raw.isInbox);
  const priority = ALLOWED_PRIORITIES.has(raw.priority) ? raw.priority : 'p2';
  const energy = ALLOWED_ENERGIES.has(raw.energy) ? raw.energy : 'deep';
  const status = isInbox
    ? 'pending'
    : ALLOWED_STATUSES.has(raw.status)
    ? raw.status
    : 'pending';
  const recurrence = isInbox
    ? 'none'
    : ALLOWED_RECURRENCES.has(raw.recurrence)
    ? raw.recurrence
    : 'none';

  const timerMode = raw.timerMode === 'stopwatch' ? 'stopwatch' : 'countdown';
  const rawDuration = Number(raw.durationMinutes);
  const durationMinutes =
    timerMode === 'stopwatch'
      ? Number.isFinite(rawDuration) && rawDuration >= 0
        ? Math.min(1440, Math.round(rawDuration))
        : 0
      : Number.isFinite(rawDuration) && rawDuration >= 1
      ? Math.min(1440, Math.round(rawDuration))
      : 30;

  const rawActual = Number(raw.actualTimeSpentSeconds);
  const actualTimeSpentSeconds =
    !isInbox && Number.isFinite(rawActual) && rawActual >= 0
      ? Math.min(MAX_ACTUAL_SECONDS, Math.floor(rawActual))
      : 0;

  let scheduledStart = null;
  let scheduledEnd = null;
  if (!isInbox && raw.scheduledStart && raw.scheduledEnd) {
    const startDt = new Date(raw.scheduledStart);
    const endDt = new Date(raw.scheduledEnd);
    if (
      !Number.isNaN(startDt.getTime()) &&
      !Number.isNaN(endDt.getTime()) &&
      endDt.getTime() > startDt.getTime()
    ) {
      scheduledStart = startDt.toISOString();
      scheduledEnd = endDt.toISOString();
    }
  }

  let dateKey = null;
  if (!isInbox) {
    if (isValidCalendarDateKey(raw.dateKey)) {
      dateKey = raw.dateKey;
    } else if (scheduledStart) {
      dateKey = getLocalDateKey(new Date(scheduledStart));
    } else {
      dateKey = getLocalDateKey(new Date());
    }
  }

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : undefined,
    title,
    description:
      typeof raw.description === 'string' ? raw.description.trim().slice(0, 400) : '',
    category: sanitizeSafeCategory(raw.category),
    priority,
    energy,
    timerMode,
    status,
    scheduledStart,
    scheduledEnd,
    durationMinutes,
    actualTimeSpentSeconds,
    isInbox,
    dateKey,
    recurrence,
    subtasks: sanitizeBackupSubtasks(raw.subtasks),
  };
}

function normalizeRestoredTemplate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (!name || !Array.isArray(raw.tasks) || raw.tasks.length === 0) return null;

  const items = raw.tasks
    .slice(0, MAX_RESTORE_TEMPLATES)
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
      if (!title) return null;

      const rawDur = Number(item.durationMinutes);
      const durationMinutes =
        Number.isFinite(rawDur) && rawDur >= 1 ? Math.min(1440, Math.round(rawDur)) : 30;

      const startHHMM =
        typeof item.startHHMM === 'string' && HHMM_REGEX.test(item.startHHMM)
          ? item.startHHMM
          : null;
      const endHHMM =
        typeof item.endHHMM === 'string' && HHMM_REGEX.test(item.endHHMM)
          ? item.endHHMM
          : null;
      const validWindow = Boolean(startHHMM && endHHMM && endHHMM > startHHMM);

      return {
        title,
        description:
          typeof item.description === 'string' ? item.description.trim().slice(0, 400) : '',
        category: sanitizeSafeCategory(item.category),
        durationMinutes,
        startHHMM: validWindow ? startHHMM : null,
        endHHMM: validWindow ? endHHMM : null,
        subtasks: sanitizeBackupSubtasks(item.subtasks).map((s) => ({ title: s.title })),
      };
    })
    .filter(Boolean);

  if (items.length === 0) return null;
  return {
    name,
    description:
      typeof raw.description === 'string' ? raw.description.trim().slice(0, 240) : '',
    tasks: items,
  };
}

export function buildTaskBackupSignature(task) {
  const scope = task?.isInbox ? 'inbox' : task?.dateKey || '';
  const titleKey = String(task?.title || '').trim().toLowerCase();
  let startStamp = '';
  if (!task?.isInbox && task?.scheduledStart) {
    const dt = new Date(task.scheduledStart);
    if (!Number.isNaN(dt.getTime())) {
      startStamp = dt.toISOString().slice(0, 16);
    }
  }
  const dur = Number(task?.durationMinutes) || 30;
  return `${scope}|${titleKey}|${startStamp}|${dur}`;
}

export function parseAndValidateJsonBackup(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Selected backup file is empty.');
  }
  if (rawText.length > MAX_JSON_BACKUP_BYTES) {
    throw new Error('Backup file exceeds the 2 MB maximum size limit.');
  }

  let parsedRaw;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON syntax in backup file.');
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    throw new Error('Backup root must be a valid Cadence JSON object.');
  }

  const parsed = stripUnsafeBackupKeys(parsedRaw);
  const hasRecognizedKeys =
    parsed.app === 'Cadence' ||
    Array.isArray(parsed.tasks) ||
    Array.isArray(parsed.inboxTasks) ||
    Array.isArray(parsed.templates) ||
    Boolean(parsed.categoryGoals) ||
    Boolean(parsed.reflections);

  if (!hasRecognizedKeys) {
    throw new Error('JSON file does not match the Cadence backup format.');
  }

  let skippedInvalid = 0;
  const tasks = [];
  const inboxTasks = [];

  const rawDaily = Array.isArray(parsed.tasks) ? parsed.tasks.slice(0, MAX_RESTORE_TASKS) : [];
  for (const item of rawDaily) {
    const clean = normalizeRestoredTask(item, item?.isInbox === true ? true : false);
    if (!clean) {
      skippedInvalid += 1;
    } else if (clean.isInbox) {
      inboxTasks.push(clean);
    } else {
      tasks.push(clean);
    }
  }

  const remainingCapacity = Math.max(0, MAX_RESTORE_TASKS - tasks.length - inboxTasks.length);
  const rawInbox = Array.isArray(parsed.inboxTasks)
    ? parsed.inboxTasks.slice(0, remainingCapacity)
    : [];
  for (const item of rawInbox) {
    const clean = normalizeRestoredTask(item, true);
    if (!clean) {
      skippedInvalid += 1;
    } else {
      inboxTasks.push(clean);
    }
  }

  const templates = [];
  const rawTemplates = Array.isArray(parsed.templates)
    ? parsed.templates.slice(0, MAX_RESTORE_TEMPLATES)
    : [];
  for (const rawTpl of rawTemplates) {
    const cleanTpl = normalizeRestoredTemplate(rawTpl);
    if (!cleanTpl) {
      skippedInvalid += 1;
    } else {
      templates.push(cleanTpl);
    }
  }

  const categoryGoals = {};
  if (parsed.categoryGoals && typeof parsed.categoryGoals === 'object' && !Array.isArray(parsed.categoryGoals)) {
    for (const [rawKey, rawHours] of Object.entries(parsed.categoryGoals).slice(0, 25)) {
      const cleanKey = sanitizeSafeCategory(rawKey);
      const hours = Number(rawHours);
      if (cleanKey && Number.isFinite(hours) && hours > 0 && hours <= 168) {
        categoryGoals[cleanKey] = Math.round(hours * 10) / 10;
      }
    }
  }

  const reflections = {};
  const rawReflections = parsed.reflections;
  const reflectionList = Array.isArray(rawReflections)
    ? rawReflections
    : rawReflections && typeof rawReflections === 'object'
    ? Object.entries(rawReflections).map(([k, val]) =>
        val && typeof val === 'object' ? { dateKey: val.dateKey || k, ...val } : null
      )
    : [];

  for (const entry of reflectionList.slice(0, 365)) {
    if (!entry || !isValidCalendarDateKey(entry.dateKey)) continue;
    const winOfDay = typeof entry.winOfDay === 'string' ? entry.winOfDay.trim().slice(0, 500) : '';
    const completedCount = Number(entry.completedCount);
    const plannedCount = Number(entry.plannedCount);
    const focusedSeconds = Number(entry.focusedSeconds);
    reflections[entry.dateKey] = {
      dateKey: entry.dateKey,
      winOfDay,
      completedCount:
        Number.isFinite(completedCount) && completedCount >= 0
          ? Math.min(10000, Math.round(completedCount))
          : 0,
      plannedCount:
        Number.isFinite(plannedCount) && plannedCount >= 0
          ? Math.min(10000, Math.round(plannedCount))
          : 0,
      focusedSeconds:
        Number.isFinite(focusedSeconds) && focusedSeconds >= 0
          ? Math.min(MAX_ACTUAL_SECONDS, Math.floor(focusedSeconds))
          : 0,
    };
  }

  return {
    tasks,
    inboxTasks,
    templates,
    categoryGoals,
    reflections,
    skippedInvalid,
  };
}

export function escapeCsvCell(value) {
  let str = String(value ?? '').replace(/\u0000/g, '');
  if (CSV_FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJsonBackup({
  tasks = [],
  inboxTasks = [],
  templates = [],
  reflections = {},
  categoryGoals = {},
}) {
  const todayKey = getLocalDateKey(new Date());
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Cadence',
    version: 'phase-8',
    categoryGoals,
    reflections,
    templates,
    tasks,
    inboxTasks,
  };

  triggerFileDownload(
    `cadence-backup-${todayKey}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
  return { filename: `cadence-backup-${todayKey}.json`, count: tasks.length + inboxTasks.length };
}

export function downloadCsvBackup(allTasks = []) {
  const todayKey = getLocalDateKey(new Date());
  const headers = [
    'Date',
    'Title',
    'Category',
    'Priority',
    'Energy',
    'TimerMode',
    'Status',
    'ScheduledStart',
    'ScheduledEnd',
    'DurationMinutes',
    'ActualFocusedSeconds',
    'IsInbox',
    'Recurrence',
    'Description',
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];

  for (const task of allTasks) {
    const timerMode = task.timerMode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const row = [
      task.dateKey || '',
      task.title || '',
      task.category || 'Deep Work',
      task.priority || 'p2',
      task.energy || 'deep',
      timerMode,
      task.status || 'pending',
      task.scheduledStart || '',
      task.scheduledEnd || '',
      task.durationMinutes ?? (timerMode === 'stopwatch' ? 0 : 30),
      task.actualTimeSpentSeconds ?? 0,
      task.isInbox ? 'true' : 'false',
      task.recurrence || 'none',
      task.description || '',
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  }

  triggerFileDownload(
    `cadence-tasks-${todayKey}.csv`,
    `${rows.join('\r\n')}\r\n`,
    'text/csv;charset=utf-8'
  );
  return { filename: `cadence-tasks-${todayKey}.csv`, count: allTasks.length };
}

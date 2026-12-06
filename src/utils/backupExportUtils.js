import { getLocalDateKey } from './timeUtils.js';

const CSV_FORMULA_PREFIX_REGEX = /^[\s\u0000-\u001F]*[=+\-@]|^[\t\r]/;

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
    const row = [
      task.dateKey || '',
      task.title || '',
      task.category || 'Deep Work',
      task.priority || 'p2',
      task.energy || 'deep',
      task.status || 'pending',
      task.scheduledStart || '',
      task.scheduledEnd || '',
      task.durationMinutes ?? 30,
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

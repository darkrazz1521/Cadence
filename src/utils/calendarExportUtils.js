const SAFE_DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, '')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function resolveSafeDateLabel(dateKey) {
  const raw = typeof dateKey === 'string' ? dateKey.trim() : '';
  return SAFE_DATE_KEY_REGEX.test(raw) ? raw : escapeIcsText(raw || 'Schedule');
}

function resolveSafeFilenameKey(dateKey) {
  const raw = typeof dateKey === 'string' ? dateKey.trim() : '';
  if (SAFE_DATE_KEY_REGEX.test(raw)) return raw;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '') || 'schedule';
}

function formatIcsUtcTimestamp(dateInput) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return null;
  const iso = dt.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar string for scheduled blocks on dateKey.
 */
export function buildDailyIcsContent(tasks = [], dateKey) {
  const scheduled = tasks
    .filter((t) => !t.isInbox && t.dateKey === dateKey && t.scheduledStart && t.scheduledEnd)
    .sort(
      (a, b) => new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
    );

  const nowStamp = formatIcsUtcTimestamp(new Date());
  const safeCalLabel = resolveSafeDateLabel(dateKey);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence//Time-Blocking App//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:Cadence (${safeCalLabel})`,
  ];

  for (const task of scheduled) {
    const dtStart = formatIcsUtcTimestamp(task.scheduledStart);
    const dtEnd = formatIcsUtcTimestamp(task.scheduledEnd);
    if (!dtStart || !dtEnd) continue;

    const uid = `${String(task.id || task.title).replace(/[^a-zA-Z0-9_-]/g, '')}@cadence.app`;
    const subtaskLines =
      Array.isArray(task.subtasks) && task.subtasks.length > 0
        ? `\n\nSub-tasks:\n${task.subtasks
            .map((s) => `${s.isCompleted ? '[x]' : '[ ]'} ${s.title}`)
            .join('\n')}`
        : '';
    const fullDescription = `${task.description || ''}${subtaskLines}`.trim();

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${dtStart}`);
    lines.push(`DTEND:${dtEnd}`);
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    if (fullDescription) {
      lines.push(`DESCRIPTION:${escapeIcsText(fullDescription)}`);
    }
    if (task.category) {
      lines.push(`CATEGORIES:${escapeIcsText(task.category)}`);
    }
    lines.push(`STATUS:${task.status === 'completed' ? 'COMPLETED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return {
    content: `${lines.join('\r\n')}\r\n`,
    eventCount: scheduled.length,
  };
}

export function downloadDailyIcs(tasks = [], dateKey) {
  const { content, eventCount } = buildDailyIcsContent(tasks, dateKey);
  if (eventCount === 0) {
    return { downloaded: false, eventCount: 0 };
  }

  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cadence-${resolveSafeFilenameKey(dateKey)}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { downloaded: true, eventCount };
}

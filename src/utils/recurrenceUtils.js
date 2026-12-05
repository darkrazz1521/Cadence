import { generateId } from './taskUtils';

function parseDateKeyUtcMs(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function getWeekdayFromDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function doesRecurrenceMatchDate(sourceDateKey, recurrence, targetDateKey) {
  if (!sourceDateKey || !targetDateKey || !recurrence || recurrence === 'none') {
    return false;
  }
  if (targetDateKey <= sourceDateKey) {
    return false;
  }

  if (recurrence === 'daily') return true;

  const targetDay = getWeekdayFromDateKey(targetDateKey);
  if (recurrence === 'weekdays') {
    return targetDay >= 1 && targetDay <= 5;
  }
  if (recurrence === 'weekly') {
    return targetDay === getWeekdayFromDateKey(sourceDateKey);
  }
  return false;
}

export function shiftIsoByDateKeyDelta(isoString, sourceDateKey, targetDateKey) {
  if (!isoString) return null;
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return null;
  const deltaMs = parseDateKeyUtcMs(targetDateKey) - parseDateKeyUtcMs(sourceDateKey);
  return new Date(dt.getTime() + deltaMs).toISOString();
}

export function getRecurrenceLabel(recurrence) {
  switch (recurrence) {
    case 'daily':
      return 'Daily';
    case 'weekdays':
      return 'Weekdays';
    case 'weekly':
      return 'Weekly';
    default:
      return '';
  }
}

/**
 * Idempotently materializes recurring master tasks onto targetDateKey in Guest mode.
 */
export function materializeGuestRecurringTasks(allTasks, targetDateKey) {
  if (!targetDateKey) return { nextTasks: allTasks, created: [] };

  const masters = allTasks.filter(
    (t) =>
      !t.isInbox &&
      !t.recurrenceSourceId &&
      t.recurrence &&
      t.recurrence !== 'none' &&
      t.dateKey &&
      t.dateKey < targetDateKey
  );

  if (masters.length === 0) {
    return { nextTasks: allTasks, created: [] };
  }

  const existingSourceIds = new Set(
    allTasks
      .filter((t) => !t.isInbox && t.dateKey === targetDateKey)
      .map((t) => t.recurrenceSourceId || t.id)
  );

  const created = [];
  for (const master of masters) {
    if (existingSourceIds.has(master.id)) continue;
    if (!doesRecurrenceMatchDate(master.dateKey, master.recurrence, targetDateKey)) {
      continue;
    }

    created.push({
      ...master,
      id: generateId('task'),
      status: 'pending',
      scheduledStart: shiftIsoByDateKeyDelta(master.scheduledStart, master.dateKey, targetDateKey),
      scheduledEnd: shiftIsoByDateKeyDelta(master.scheduledEnd, master.dateKey, targetDateKey),
      actualTimeSpentSeconds: 0,
      dateKey: targetDateKey,
      recurrenceSourceId: master.id,
      templateId: null,
      templateItemId: null,
      subtasks: (master.subtasks || []).map((s) => ({
        id: generateId('sub'),
        title: s.title,
        isCompleted: false,
      })),
    });
    existingSourceIds.add(master.id);
  }

  if (created.length === 0) {
    return { nextTasks: allTasks, created: [] };
  }

  return {
    nextTasks: [...created, ...allTasks],
    created,
  };
}

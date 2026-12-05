const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDateKeyToUtcMs(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function getWeekdayFromDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 (Sun) .. 6 (Sat)
}

export function doesRecurrenceMatchDate(sourceDateKey, recurrence, targetDateKey) {
  if (!sourceDateKey || !targetDateKey || recurrence === 'none' || !recurrence) {
    return false;
  }
  if (targetDateKey <= sourceDateKey) {
    return false;
  }

  if (recurrence === 'daily') {
    return true;
  }

  const targetWeekday = getWeekdayFromDateKey(targetDateKey);
  if (recurrence === 'weekdays') {
    return targetWeekday >= 1 && targetWeekday <= 5;
  }

  if (recurrence === 'weekly') {
    return targetWeekday === getWeekdayFromDateKey(sourceDateKey);
  }

  return false;
}

export function shiftDateByKeyDelta(dateValue, sourceDateKey, targetDateKey) {
  if (!dateValue) return null;
  const dt = new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return null;
  const deltaMs = parseDateKeyToUtcMs(targetDateKey) - parseDateKeyToUtcMs(sourceDateKey);
  return new Date(dt.getTime() + deltaMs);
}

export function combineDateKeyAndHHMMToDate(dateKey, hhmm, timezoneOffsetMinutes = 0) {
  if (!dateKey || !hhmm || !HHMM_REGEX.test(hhmm)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hours, minutes] = hhmm.split(':').map(Number);
  const offsetMins = Number.isFinite(Number(timezoneOffsetMinutes))
    ? Number(timezoneOffsetMinutes)
    : 0;
  const utcMs = Date.UTC(y, m - 1, d, hours, minutes, 0, 0) + offsetMins * 60000;
  return new Date(utcMs);
}

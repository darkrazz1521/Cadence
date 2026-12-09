/**
 * Returns local calendar date string 'YYYY-MM-DD' without UTC shift issues.
 */
export function getLocalDateKey(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    return `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, '0')}-${String(fallback.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Formats a 'YYYY-MM-DD' key into a readable label like "Today · Sat, Dec 5".
 */
export function formatDateHeading(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const todayKey = getLocalDateKey(new Date());

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = getLocalDateKey(tomorrow);

  const formatted = dateObj.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  if (dateKey === todayKey) return { relative: 'Today', full: formatted };
  if (dateKey === yesterdayKey) return { relative: 'Yesterday', full: formatted };
  if (dateKey === tomorrowKey) return { relative: 'Tomorrow', full: formatted };
  return { relative: formatted, full: String(y) };
}

/**
 * Shifts a 'YYYY-MM-DD' date key by deltaDays.
 */
export function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dateObj);
}

/**
 * Combines 'YYYY-MM-DD' and 'HH:mm' (24-hour HTML input value) into an ISO string.
 */
export function combineDateAndTimeToIso(dateKey, hhmm) {
  if (!dateKey || !hhmm || !hhmm.includes(':')) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hours, minutes] = hhmm.split(':').map(Number);
  if ([y, m, d, hours, minutes].some((n) => Number.isNaN(n))) return null;
  const dt = new Date(y, m - 1, d, hours, minutes, 0, 0);
  return dt.toISOString();
}

/**
 * Extracts local 'HH:mm' for <input type="time"> from an ISO string.
 */
export function isoToHHMM(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

/**
 * Converts 'HH:mm' to total minutes since midnight.
 */
export function hhmmToMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Converts minutes since midnight (clamped 0..1439) to 'HH:mm'.
 */
export function minutesToHHMM(totalMinutes) {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats an ISO timestamp into 12-hour AM/PM (default) or 24-hour string.
 */
export function formatTimeDisplay(isoString, use12Hour = true) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: use12Hour,
  });
}

/**
 * Formats a start/end ISO pair into "9:30 AM – 10:15 AM".
 */
export function formatTimeRange(startIso, endIso, use12Hour = true) {
  if (!startIso || !endIso) return '';
  return `${formatTimeDisplay(startIso, use12Hour)} – ${formatTimeDisplay(endIso, use12Hour)}`;
}

/**
 * Formats duration in minutes to a compact label, e.g. "45m" or "1h 30m".
 */
export function formatDuration(minutes) {
  const mins = Math.max(0, Math.round(Number(minutes) || 0));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Formats actual tracked seconds into a clean badge string.
 */
export function formatActualSeconds(totalSeconds) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (secs === 0) return '0m';
  if (secs < 60) return `${secs}s`;
  const totalMins = Math.floor(secs / 60);
  if (totalMins < 60) return `${totalMins}m`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * Formats remaining milliseconds into tabular digital countdown strings.
 * Uses Math.ceil(ms / 1000) when ms > 0 so 30:00 stays 30:00 for the first full second
 * and 00:01 stays visible for the final second before hitting 00:00.
 */
export function formatCountdown(remainingMs) {
  const safeMs = Math.max(0, remainingMs);
  const totalSeconds = safeMs === 0 ? 0 : Math.ceil(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return {
      totalSeconds,
      formatted: `${hh}:${mm}:${ss}`,
    };
  }

  return {
    totalSeconds,
    formatted: `${mm}:${ss}`,
  };
}

/**
 * Formats elapsed stopwatch milliseconds into tabular count-up strings (MM:SS or HH:MM:SS).
 * Uses Math.floor so 00:00 increments to 00:01 after the first full second.
 */
export function formatElapsedTime(elapsedMs) {
  const safeMs = Math.max(0, Number(elapsedMs) || 0);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return {
      totalSeconds,
      formatted: `${hh}:${mm}:${ss}`,
    };
  }

  return {
    totalSeconds,
    formatted: `${mm}:${ss}`,
  };
}

/**
 * Validates startHHMM and endHHMM strings (FR-08).
 */
export function validateTimeWindow(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) {
    return { valid: false, error: 'Please choose both a Start Time and an End Time.' };
  }
  const startMins = hhmmToMinutes(startHHMM);
  const endMins = hhmmToMinutes(endHHMM);
  if (startMins === null || endMins === null) {
    return { valid: false, error: 'Invalid time format.' };
  }
  if (endMins <= startMins) {
    return { valid: false, error: 'End Time must be later than Start Time.' };
  }
  return { valid: true, durationMinutes: endMins - startMins, error: null };
}

/**
 * Detects any tasks whose scheduled intervals overlap with [candidateStartIso, candidateEndIso).
 * Back-to-back tasks (e.g. 10:00–10:30 and 10:30–11:00) do not overlap.
 */
export function findOverlappingTasks(
  candidateStartIso,
  candidateEndIso,
  tasks,
  excludeTaskId = null
) {
  if (!candidateStartIso || !candidateEndIso) return [];
  const s1 = new Date(candidateStartIso).getTime();
  const e1 = new Date(candidateEndIso).getTime();
  if (Number.isNaN(s1) || Number.isNaN(e1) || e1 <= s1) return [];

  return tasks.filter((task) => {
    if (excludeTaskId && task.id === excludeTaskId) return false;
    if (!task.scheduledStart || !task.scheduledEnd) return false;
    const s2 = new Date(task.scheduledStart).getTime();
    const e2 = new Date(task.scheduledEnd).getTime();
    if (Number.isNaN(s2) || Number.isNaN(e2)) return false;
    return s1 < e2 && s2 < e1;
  });
}

/**
 * Builds a map of taskId -> overlapping Task[] for all tasks in a list.
 */
export function computeOverlapMap(tasks) {
  const map = {};
  for (const task of tasks) {
    if (!task.scheduledStart || !task.scheduledEnd) {
      map[task.id] = [];
      continue;
    }
    map[task.id] = findOverlappingTasks(
      task.scheduledStart,
      task.scheduledEnd,
      tasks,
      task.id
    );
  }
  return map;
}

/**
 * Suggests a clean next available start HH:mm and end HH:mm for a new task on dateKey.
 */
export function suggestNextTimeSlot(dateKey, durationMinutes = 30, existingTasks = []) {
  const todayKey = getLocalDateKey(new Date());
  let baseMins = 9 * 60; // default 9:00 AM for future/other days

  if (dateKey === todayKey) {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    baseMins = Math.ceil(currentMins / 15) * 15;
    if (baseMins > 22 * 60) baseMins = Math.max(0, 23 * 60 + 45 - durationMinutes);
  }

  // If existing tasks are scheduled on this date, try starting after the latest non-late task or at baseMins
  const sameDayScheduled = existingTasks
    .filter((t) => t.dateKey === dateKey && t.scheduledStart && t.scheduledEnd)
    .map((t) => ({
      start: hhmmToMinutes(isoToHHMM(t.scheduledStart)),
      end: hhmmToMinutes(isoToHHMM(t.scheduledEnd)),
    }))
    .filter((slot) => slot.start !== null && slot.end !== null)
    .sort((a, b) => a.start - b.start);

  let candidateStart = baseMins;
  for (const slot of sameDayScheduled) {
    const candidateEnd = candidateStart + durationMinutes;
    if (candidateStart < slot.end && slot.start < candidateEnd) {
      candidateStart = slot.end;
    }
  }

  if (candidateStart + durationMinutes > 23 * 60 + 59) {
    candidateStart = Math.max(0, 23 * 60 + 55 - durationMinutes);
  }

  const endMins = Math.min(23 * 60 + 59, candidateStart + durationMinutes);
  return {
    startHHMM: minutesToHHMM(candidateStart),
    endHHMM: minutesToHHMM(endMins),
  };
}

/**
 * Formats an integer hour (0..23) into 12-hour ("6 AM") or 24-hour ("06:00") label.
 */
export function formatHourLabel(hour, use12Hour = true) {
  if (!use12Hour) {
    return `${String(hour).padStart(2, '0')}:00`;
  }
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${period}`;
}

/**
 * Computes proportional vertical positions and side-by-side column geometry
 * for overlapping blocks in the Hourly Daily Timeline View (FR-14).
 */
export function layoutTimelineBlocks(scheduledTasks, gridStartHour = 6, gridEndHour = 24) {
  const minGridMins = gridStartHour * 60;
  const maxGridMins = gridEndHour * 60;

  const items = scheduledTasks
    .map((task) => {
      const startMins = hhmmToMinutes(isoToHHMM(task.scheduledStart));
      const endMins = hhmmToMinutes(isoToHHMM(task.scheduledEnd));
      if (startMins === null || endMins === null || endMins <= startMins) return null;

      const clampedStart = Math.max(minGridMins, startMins);
      const clampedEnd = Math.min(maxGridMins, endMins);
      if (clampedEnd <= minGridMins || clampedStart >= maxGridMins) return null;

      return {
        task,
        startMins: clampedStart,
        endMins: Math.max(clampedStart + 15, clampedEnd), // minimum visual tap height 15m equivalent
        actualEndMins: clampedEnd,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.startMins - b.startMins || b.endMins - a.endMins);

  // Partition into connected overlap clusters
  const clusters = [];
  let currentCluster = [];
  let clusterMaxEnd = -1;

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMins < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.actualEndMins);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.actualEndMins;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  // Assign greedy columns inside each cluster
  const positioned = [];
  for (const cluster of clusters) {
    const colEndTimes = [];
    const placed = [];

    for (const item of cluster) {
      let colIndex = colEndTimes.findIndex((endTime) => endTime <= item.startMins);
      if (colIndex === -1) {
        colIndex = colEndTimes.length;
        colEndTimes.push(item.actualEndMins);
      } else {
        colEndTimes[colIndex] = item.actualEndMins;
      }
      placed.push({ ...item, colIndex });
    }

    const totalCols = colEndTimes.length;
    for (const item of placed) {
      positioned.push({
        ...item,
        totalCols,
        hasOverlap: totalCols > 1,
      });
    }
  }

  return positioned;
}

/**
 * Finds unallocated free gaps >= minGapMinutes inside the timeline window.
 */
export function findTimelineFreeGaps(
  scheduledTasks,
  gridStartHour = 6,
  gridEndHour = 24,
  minGapMinutes = 30
) {
  const minGridMins = gridStartHour * 60;
  const maxGridMins = gridEndHour * 60;

  const intervals = scheduledTasks
    .map((task) => {
      const s = hhmmToMinutes(isoToHHMM(task.scheduledStart));
      const e = hhmmToMinutes(isoToHHMM(task.scheduledEnd));
      if (s === null || e === null || e <= s) return null;
      return {
        start: Math.max(minGridMins, s),
        end: Math.min(maxGridMins, e),
      };
    })
    .filter((i) => i && i.end > i.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const iv of intervals) {
    if (merged.length === 0 || iv.start > merged[merged.length - 1].end) {
      merged.push({ ...iv });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end);
    }
  }

  const gaps = [];
  let cursor = minGridMins;
  for (const iv of merged) {
    if (iv.start - cursor >= minGapMinutes) {
      gaps.push({
        startMins: cursor,
        endMins: iv.start,
        durationMinutes: iv.start - cursor,
      });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (maxGridMins - cursor >= minGapMinutes) {
    gaps.push({
      startMins: cursor,
      endMins: maxGridMins,
      durationMinutes: maxGridMins - cursor,
    });
  }

  return gaps;
}

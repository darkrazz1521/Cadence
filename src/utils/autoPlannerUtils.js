import {
  combineDateAndTimeToIso,
  getLocalDateKey,
  hhmmToMinutes,
  isoToHHMM,
  minutesToHHMM,
} from './timeUtils';

const PRIORITY_RANK = { p1: 1, p2: 2, p3: 3 };
const ENERGY_RANK = { deep: 1, light: 2 };

function roundUpTo15(mins) {
  return Math.ceil(mins / 15) * 15;
}

function getDateMidnightMs(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

/**
 * Extracts minute intervals [startMins, endMins] overlapping `dateKey` from Tasks and external Busy events.
 */
function buildBlockedIntervals(scheduledTasks = [], busyEvents = [], dateKey, minMins, maxMins) {
  const intervals = [];

  for (const task of scheduledTasks) {
    if (!task.scheduledStart || !task.scheduledEnd) continue;
    const s = hhmmToMinutes(isoToHHMM(task.scheduledStart));
    const e = hhmmToMinutes(isoToHHMM(task.scheduledEnd));
    if (s !== null && e !== null && e > s) {
      intervals.push({
        start: Math.max(minMins, s),
        end: Math.min(maxMins, e),
      });
    }
  }

  const dayStartMs = getDateMidnightMs(dateKey);
  const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;

  for (const evt of busyEvents) {
    const startMs = new Date(evt.start).getTime();
    const endMs = new Date(evt.end).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= dayStartMs || startMs >= dayEndMs) {
      continue;
    }
    const clampedStart = Math.max(dayStartMs, startMs);
    const clampedEnd = Math.min(dayEndMs, endMs);
    const sMins = Math.floor((clampedStart - dayStartMs) / 60000);
    const eMins = Math.ceil((clampedEnd - dayStartMs) / 60000);
    if (eMins > sMins) {
      intervals.push({
        start: Math.max(minMins, sMins),
        end: Math.min(maxMins, eMins),
      });
    }
  }

  const sorted = intervals
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const iv of sorted) {
    if (merged.length === 0 || iv.start > merged[merged.length - 1].end) {
      merged.push({ ...iv });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end);
    }
  }

  return merged;
}

/**
 * Computes non-overlapping gap assignments for unscheduled tasks prioritized by priority + energy.
 */
export function planDayTasks({
  selectedDate,
  flexibleTasks = [],
  selectedInboxTasks = [],
  scheduledTasks = [],
  busyEvents = [],
  startHour = 8,
  endHour = 22,
  respectCurrentTime = true,
}) {
  const minWindowMins = Math.max(0, startHour * 60);
  const maxWindowMins = Math.min(23 * 60 + 59, endHour * 60);

  let effectiveStart = minWindowMins;
  const now = new Date();
  if (respectCurrentTime && selectedDate === getLocalDateKey(now)) {
    const nowRounded = roundUpTo15(now.getHours() * 60 + now.getMinutes());
    effectiveStart = Math.max(effectiveStart, Math.min(nowRounded, maxWindowMins));
  }

  const blocked = buildBlockedIntervals(
    scheduledTasks,
    busyEvents,
    selectedDate,
    effectiveStart,
    maxWindowMins
  );

  // Build mutable free gap intervals
  const gaps = [];
  let cursor = effectiveStart;
  for (const iv of blocked) {
    if (iv.start - cursor >= 15) {
      gaps.push({ start: cursor, end: iv.start });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (maxWindowMins - cursor >= 15) {
    gaps.push({ start: cursor, end: maxWindowMins });
  }

  // Gather candidates (only non-completed items)
  const candidates = [
    ...flexibleTasks
      .filter((t) => t.status !== 'completed')
      .map((task) => ({ task, source: 'today' })),
    ...selectedInboxTasks.map((task) => ({ task, source: 'inbox' })),
  ].sort((a, b) => {
    const pDiff =
      (PRIORITY_RANK[a.task.priority] || 2) - (PRIORITY_RANK[b.task.priority] || 2);
    if (pDiff !== 0) return pDiff;

    const eDiff = (ENERGY_RANK[a.task.energy] || 1) - (ENERGY_RANK[b.task.energy] || 1);
    if (eDiff !== 0) return eDiff;

    if (a.source !== b.source) return a.source === 'today' ? -1 : 1;
    return (Number(b.task.durationMinutes) || 30) - (Number(a.task.durationMinutes) || 30);
  });

  const proposals = [];
  const unplaced = [];

  for (const candidate of candidates) {
    const dur = Math.max(15, Math.round(Number(candidate.task.durationMinutes) || 30));
    const gapIndex = gaps.findIndex((g) => g.end - g.start >= dur);

    if (gapIndex === -1) {
      unplaced.push(candidate);
      continue;
    }

    const gap = gaps[gapIndex];
    const startMins = roundUpTo15(gap.start);
    const endMins = startMins + dur;

    if (endMins > gap.end) {
      const nextGapIdx = gaps.findIndex((g) => g.end - roundUpTo15(g.start) >= dur);
      if (nextGapIdx === -1) {
        unplaced.push(candidate);
        continue;
      }
      const nextGap = gaps[nextGapIdx];
      const s = roundUpTo15(nextGap.start);
      const e = s + dur;
      nextGap.start = e;
      proposals.push({
        task: candidate.task,
        source: candidate.source,
        startHHMM: minutesToHHMM(s),
        endHHMM: minutesToHHMM(e),
        durationMinutes: dur,
        scheduledStart: combineDateAndTimeToIso(selectedDate, minutesToHHMM(s)),
        scheduledEnd: combineDateAndTimeToIso(selectedDate, minutesToHHMM(e)),
      });
      continue;
    }

    gap.start = endMins;
    proposals.push({
      task: candidate.task,
      source: candidate.source,
      startHHMM: minutesToHHMM(startMins),
      endHHMM: minutesToHHMM(endMins),
      durationMinutes: dur,
      scheduledStart: combineDateAndTimeToIso(selectedDate, minutesToHHMM(startMins)),
      scheduledEnd: combineDateAndTimeToIso(selectedDate, minutesToHHMM(endMins)),
    });
  }

  proposals.sort((a, b) => a.startHHMM.localeCompare(b.startHHMM));

  return { proposals, unplaced, effectiveStartHHMM: minutesToHHMM(effectiveStart) };
}

import { getWeekdayFromDateKey } from './recurrence.js';
import { isSafeCategoryKey } from './validation.js';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function shiftDateKeyUtc(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getMondayOfWeekKey(dateKey) {
  const weekday = getWeekdayFromDateKey(dateKey); // 0 Sun .. 6 Sat
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
  return shiftDateKeyUtc(dateKey, -daysSinceMonday);
}

export function formatShortDayLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    shortDay: WEEKDAY_NAMES[dt.getUTCDay()],
    shortDate: `${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`,
  };
}

export function getHeatmapLevel(focusedSeconds) {
  if (!focusedSeconds || focusedSeconds <= 0) return 0;
  const mins = focusedSeconds / 60;
  if (mins < 30) return 1;
  if (mins < 90) return 2;
  if (mins < 180) return 3;
  return 4;
}

export function buildTaskAnalytics(tasks, { days = 90, todayKey }) {
  const startDateKey = shiftDateKeyUtc(todayKey, -(days - 1));
  const weekStartKey = getMondayOfWeekKey(todayKey);

  // Initialize continuous day buckets oldest -> newest
  const dayMap = new Map();
  for (let i = 0; i < days; i += 1) {
    const key = shiftDateKeyUtc(startDateKey, i);
    dayMap.set(key, {
      dateKey: key,
      plannedMinutes: 0,
      focusedSeconds: 0,
      focusedMinutes: 0,
      completedTasks: 0,
      totalTasks: 0,
      level: 0,
    });
  }

  const weeklyCategorySeconds = Object.create(null);
  const categoryStats = new Map();
  let totalFocusedSecondsRange = 0;

  for (const task of tasks) {
    if (!task || task.isInbox || !task.dateKey) continue;
    const key = task.dateKey;
    const isStopwatch = task.timerMode === 'stopwatch';
    const rawPlanned = Number(task.durationMinutes);
    const plannedMins =
      !isStopwatch && Number.isFinite(rawPlanned) && rawPlanned > 0 ? rawPlanned : 0;
    const rawActual = Number(task.actualTimeSpentSeconds);
    const actualSecs = Number.isFinite(rawActual) && rawActual > 0 ? rawActual : 0;
    const category = isSafeCategoryKey(task.category)
      ? task.category.trim().slice(0, 40)
      : 'Deep Work';

    const bucket = dayMap.get(key);
    if (bucket) {
      bucket.plannedMinutes += plannedMins;
      bucket.focusedSeconds += actualSecs;
      bucket.totalTasks += 1;
      if (task.status === 'completed') {
        bucket.completedTasks += 1;
      }
      totalFocusedSecondsRange += actualSecs;
    }

    if (key >= weekStartKey && key <= todayKey && actualSecs > 0) {
      const prev = Object.hasOwn(weeklyCategorySeconds, category)
        ? weeklyCategorySeconds[category]
        : 0;
      weeklyCategorySeconds[category] = prev + actualSecs;
    }

    if (!isStopwatch && bucket && actualSecs > 0 && plannedMins > 0) {
      const current = categoryStats.get(category) || {
        category,
        sampleCount: 0,
        totalPlannedSeconds: 0,
        totalActualSeconds: 0,
      };
      current.sampleCount += 1;
      current.totalPlannedSeconds += plannedMins * 60;
      current.totalActualSeconds += actualSecs;
      categoryStats.set(category, current);
    }
  }

  const heatmap = Array.from(dayMap.values()).map((bucket) => ({
    ...bucket,
    focusedMinutes: Math.round(bucket.focusedSeconds / 60),
    level: getHeatmapLevel(bucket.focusedSeconds),
  }));

  // Compute streaks over the heatmap window
  let activeDays = 0;
  let longestStreak = 0;
  let running = 0;
  for (const bucket of heatmap) {
    if (bucket.focusedSeconds > 0) {
      activeDays += 1;
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  if (heatmap.length > 0) {
    let idx = heatmap.length - 1;
    // Preserve active streak if today hasn't had focused time logged yet
    if (heatmap[idx].focusedSeconds <= 0 && idx > 0 && heatmap[idx - 1].focusedSeconds > 0) {
      idx -= 1;
    }
    while (idx >= 0 && heatmap[idx].focusedSeconds > 0) {
      currentStreak += 1;
      idx -= 1;
    }
  }

  const last7Days = heatmap.slice(-7).map((bucket) => {
    const labels = formatShortDayLabel(bucket.dateKey);
    return {
      dateKey: bucket.dateKey,
      shortDay: labels.shortDay,
      shortDate: labels.shortDate,
      plannedMinutes: bucket.plannedMinutes,
      actualMinutes: bucket.focusedMinutes,
      focusedSeconds: bucket.focusedSeconds,
      completedTasks: bucket.completedTasks,
      totalTasks: bucket.totalTasks,
    };
  });

  const estimationAccuracy = Array.from(categoryStats.values())
    .map((entry) => {
      const variancePercent = Math.round(
        ((entry.totalActualSeconds - entry.totalPlannedSeconds) / entry.totalPlannedSeconds) *
          100
      );
      let insightText = `On target for ${entry.category}`;
      if (variancePercent > 0) {
        insightText = `+${variancePercent}% longer than planned on ${entry.category}`;
      } else if (variancePercent < 0) {
        insightText = `${variancePercent}% faster than planned on ${entry.category}`;
      }
      return {
        category: entry.category,
        sampleCount: entry.sampleCount,
        totalPlannedMinutes: Math.round(entry.totalPlannedSeconds / 60),
        totalActualMinutes: Math.round(entry.totalActualSeconds / 60),
        variancePercent,
        insightText,
      };
    })
    .sort((a, b) => b.sampleCount - a.sampleCount || b.totalActualMinutes - a.totalActualMinutes);

  return {
    range: {
      days,
      startDateKey,
      endDateKey: todayKey,
      weekStartKey,
    },
    streaks: {
      currentStreak,
      longestStreak,
      activeDays,
      totalFocusedMinutes: Math.round(totalFocusedSecondsRange / 60),
      totalFocusedSeconds: totalFocusedSecondsRange,
    },
    heatmap,
    last7Days,
    weeklyCategorySeconds: { ...weeklyCategorySeconds },
    estimationAccuracy,
  };
}

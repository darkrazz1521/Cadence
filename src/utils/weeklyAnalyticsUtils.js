import { getLocalDateKey } from './timeUtils';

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

function shiftDateKeyUtc(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function getMondayOfWeekKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 Sun .. 6 Sat
  const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
  return shiftDateKeyUtc(dateKey, -daysSinceMonday);
}

function formatShortDayLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    shortDay: WEEKDAY_NAMES[dt.getUTCDay()],
    shortDate: `${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`,
  };
}

function getHeatmapLevel(focusedSeconds) {
  if (!focusedSeconds || focusedSeconds <= 0) return 0;
  const mins = focusedSeconds / 60;
  if (mins < 30) return 1;
  if (mins < 90) return 2;
  if (mins < 180) return 3;
  return 4;
}

/**
 * Mirrors GET /api/tasks/analytics output structure for Guest localStorage mode.
 */
export function computeMultiDayAnalytics(allTasks = [], { days = 90, todayKey } = {}) {
  const resolvedToday = todayKey || getLocalDateKey(new Date());
  const startDateKey = shiftDateKeyUtc(resolvedToday, -(days - 1));
  const weekStartKey = getMondayOfWeekKey(resolvedToday);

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

  const weeklyCategorySeconds = {};
  const categoryStats = new Map();
  let totalFocusedSecondsRange = 0;

  for (const task of allTasks) {
    if (!task || task.isInbox || !task.dateKey) continue;
    const key = task.dateKey;
    const isStopwatch = task.timerMode === 'stopwatch';
    const plannedMins = !isStopwatch ? Math.max(0, Number(task.durationMinutes) || 0) : 0;
    const actualSecs = Math.max(0, Number(task.actualTimeSpentSeconds) || 0);
    const category = task.category || 'Deep Work';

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

    if (key >= weekStartKey && key <= resolvedToday && actualSecs > 0) {
      weeklyCategorySeconds[category] = (weeklyCategorySeconds[category] || 0) + actualSecs;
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
      endDateKey: resolvedToday,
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
    weeklyCategorySeconds,
    estimationAccuracy,
  };
}

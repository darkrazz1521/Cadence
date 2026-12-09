import { getCategoryStyle } from '../constants/defaults';

/**
 * Computes Day-End Summary & Analytics metrics comparing planned vs actual time (FR-17).
 */
export function computeDailyAnalytics(tasks = []) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'completed').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress').length;
  const pendingTasks = tasks.filter((t) => t.status === 'pending').length;

  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  let totalSubtasks = 0;
  let completedSubtasks = 0;
  let plannedMinutes = 0;
  let actualFocusedSeconds = 0;

  const categoryMap = new Map();

  for (const task of tasks) {
    const subs = Array.isArray(task.subtasks) ? task.subtasks : [];
    totalSubtasks += subs.length;
    completedSubtasks += subs.filter((s) => s.isCompleted).length;

    const isStopwatch = task.timerMode === 'stopwatch';
    const taskPlannedMins = !isStopwatch ? Number(task.durationMinutes) || 0 : 0;
    const taskActualSecs = Number(task.actualTimeSpentSeconds) || 0;

    plannedMinutes += taskPlannedMins;
    actualFocusedSeconds += taskActualSecs;

    const categoryName = task.category || 'Deep Work';
    const existing = categoryMap.get(categoryName) || {
      category: categoryName,
      style: getCategoryStyle(categoryName),
      taskCount: 0,
      completedCount: 0,
      plannedMinutes: 0,
      actualSeconds: 0,
    };

    existing.taskCount += 1;
    if (task.status === 'completed') existing.completedCount += 1;
    existing.plannedMinutes += taskPlannedMins;
    existing.actualSeconds += taskActualSecs;

    categoryMap.set(categoryName, existing);
  }

  const subtaskCompletionRate =
    totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  const plannedSeconds = plannedMinutes * 60;
  const executionRatioPercent =
    plannedSeconds > 0 ? Math.round((actualFocusedSeconds / plannedSeconds) * 100) : 0;

  const categoryBreakdown = Array.from(categoryMap.values()).sort(
    (a, b) => b.plannedMinutes - a.plannedMinutes || b.actualSeconds - a.actualSeconds
  );

  return {
    totalTasks,
    completedTasks,
    inProgressTasks,
    pendingTasks,
    completionRate,
    totalSubtasks,
    completedSubtasks,
    subtaskCompletionRate,
    plannedMinutes,
    plannedSeconds,
    actualFocusedSeconds,
    executionRatioPercent,
    varianceSeconds: actualFocusedSeconds - plannedSeconds,
    categoryBreakdown,
  };
}

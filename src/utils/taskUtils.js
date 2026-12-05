/**
 * Generates unique client-side IDs compatible with future server sync mapping.
 */
export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Sanitizes and bounds user text inputs (SRS Sec. 5.2).
 */
export function sanitizeText(value, maxLength = 200) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

/**
 * Calculates live sub-task completion ratio and progress percentage (FR-04).
 */
export function calculateTaskProgress(task) {
  const subtasks = Array.isArray(task?.subtasks) ? task.subtasks : [];
  const total = subtasks.length;

  if (total === 0) {
    const isDone = task?.status === 'completed';
    return {
      hasSubtasks: false,
      completed: isDone ? 1 : 0,
      total: 0,
      percent: isDone ? 100 : 0,
    };
  }

  const completed = subtasks.filter((sub) => Boolean(sub.isCompleted)).length;
  const percent = Math.round((completed / total) * 100);

  return {
    hasSubtasks: true,
    completed,
    total,
    percent,
  };
}

/**
 * Returns a human-readable status label and style tokens.
 */
export function getStatusMeta(status) {
  switch (status) {
    case 'completed':
      return {
        label: 'Completed',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
        dotClass: 'bg-emerald-500',
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        dotClass: 'bg-indigo-500',
      };
    default:
      return {
        label: 'Scheduled',
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200/80',
        dotClass: 'bg-slate-400',
      };
  }
}

export function getPriorityMeta(priority) {
  switch (priority) {
    case 'p1':
      return {
        id: 'p1',
        label: 'P1 High',
        shortLabel: 'P1',
        rank: 1,
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
      };
    case 'p3':
      return {
        id: 'p3',
        label: 'P3 Low',
        shortLabel: 'P3',
        rank: 3,
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-200/80',
      };
    default:
      return {
        id: 'p2',
        label: 'P2 Med',
        shortLabel: 'P2',
        rank: 2,
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80',
      };
  }
}

export function getEnergyMeta(energy) {
  if (energy === 'light') {
    return {
      id: 'light',
      label: 'Light Admin',
      shortLabel: 'Light',
      badgeClass: 'bg-teal-50 text-teal-700 border-teal-200/80',
    };
  }
  return {
    id: 'deep',
    label: 'Deep Focus',
    shortLabel: 'Deep',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200/80',
  };
}

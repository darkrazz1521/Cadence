export const STORAGE_KEYS = {
  TASKS: 'cadence_tasks_v1',
  TEMPLATES: 'cadence_templates_v1',
  GOALS: 'cadence_goals_v1',
  REFLECTIONS: 'cadence_reflections_v1',
  OFFLINE_QUEUE: 'cadence_offline_queue_v1',
  SCRATCHPAD: 'cadence_scratchpad_v1',
  ROLLOVER_DISMISSED_DATE: 'cadence_rollover_dismissed_date_v1',
  ACTIVE_SESSION: 'cadence_active_session_v1',
  PREFERENCES: 'cadence_preferences_v1',
  INITIALIZED: 'cadence_initialized_v1',
};

export const PRIORITY_OPTIONS = [
  { id: 'p1', label: 'P1 · High', shortLabel: 'P1', rank: 1 },
  { id: 'p2', label: 'P2 · Med', shortLabel: 'P2', rank: 2 },
  { id: 'p3', label: 'P3 · Low', shortLabel: 'P3', rank: 3 },
];

export const ENERGY_OPTIONS = [
  { id: 'deep', label: 'Deep Focus', shortLabel: 'Deep' },
  { id: 'light', label: 'Light Admin', shortLabel: 'Light' },
];

export const DEFAULT_USER_ID = 'guest_local';

export const DURATION_PRESETS = [15, 30, 45, 60, 90];

export const CYCLE_PRESETS = {
  off: {
    id: 'off',
    label: 'Continuous',
    shortLabel: 'Off',
    focusMinutes: null,
    breakMinutes: 0,
  },
  '25_5': {
    id: '25_5',
    label: '25m Focus / 5m Break',
    shortLabel: '25 / 5',
    focusMinutes: 25,
    breakMinutes: 5,
  },
  '45_5': {
    id: '45_5',
    label: '45m Focus / 5m Break',
    shortLabel: '45 / 5',
    focusMinutes: 45,
    breakMinutes: 5,
  },
};

export const AMBIENT_SOUNDS = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'white', label: 'White Noise' },
  { id: 'rain', label: 'Soft Rain' },
];

export const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays (Mon–Fri)' },
  { value: 'weekly', label: 'Weekly' },
];

export const CATEGORY_PRESETS = [
  {
    id: 'deep-work',
    label: 'Deep Work',
    pillBg: 'bg-indigo-50',
    pillText: 'text-indigo-700',
    pillBorder: 'border-indigo-200/70',
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-500',
  },
  {
    id: 'study',
    label: 'Study',
    pillBg: 'bg-sky-50',
    pillText: 'text-sky-700',
    pillBorder: 'border-sky-200/70',
    dot: 'bg-sky-500',
    bar: 'bg-sky-500',
  },
  {
    id: 'engineering',
    label: 'Engineering',
    pillBg: 'bg-violet-50',
    pillText: 'text-violet-700',
    pillBorder: 'border-violet-200/70',
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
  },
  {
    id: 'planning',
    label: 'Planning',
    pillBg: 'bg-amber-50',
    pillText: 'text-amber-700',
    pillBorder: 'border-amber-200/70',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
  },
  {
    id: 'personal',
    label: 'Personal',
    pillBg: 'bg-emerald-50',
    pillText: 'text-emerald-700',
    pillBorder: 'border-emerald-200/70',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
  },
];

export function getCategoryStyle(categoryLabel) {
  return (
    CATEGORY_PRESETS.find(
      (c) => c.label.toLowerCase() === String(categoryLabel || '').toLowerCase()
    ) || {
      id: 'default',
      label: categoryLabel || 'General',
      pillBg: 'bg-slate-100',
      pillText: 'text-slate-700',
      pillBorder: 'border-slate-200/80',
      dot: 'bg-slate-400',
      bar: 'bg-indigo-500',
    }
  );
}

/**
 * Generates 3 subtle sample starter tasks anchored to today's local date
 * so first-time users can immediately explore sub-tasks, time-blocks, and Focus Mode.
 */
export function createStarterTasks(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  const makeTodayIso = (hour, minute) =>
    new Date(year, month, day, hour, minute, 0, 0).toISOString();

  const currentTotalMins = now.getHours() * 60 + now.getMinutes();
  const roundedStartMins = Math.min(
    Math.max(currentTotalMins - (currentTotalMins % 15), 9 * 60),
    21 * 60 + 30
  );

  const block2StartHour = Math.floor(roundedStartMins / 60);
  const block2StartMin = roundedStartMins % 60;
  const block2EndTotal = roundedStartMins + 45;
  const block2EndHour = Math.floor(block2EndTotal / 60);
  const block2EndMin = block2EndTotal % 60;

  const block3StartTotal = Math.min(block2EndTotal + 15, 23 * 60);
  const block3StartHour = Math.floor(block3StartTotal / 60);
  const block3StartMin = block3StartTotal % 60;
  const block3EndTotal = Math.min(block3StartTotal + 30, 23 * 60 + 45);
  const block3EndHour = Math.floor(block3EndTotal / 60);
  const block3EndMin = block3EndTotal % 60;

  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(
    2,
    '0'
  )}`;

  return [
    {
      id: 'task_starter_1',
      userId: DEFAULT_USER_ID,
      title: 'Morning Sprint Planning',
      description: 'Review daily priorities and lock in deep-work blocks.',
      category: 'Planning',
      status: 'completed',
      scheduledStart: makeTodayIso(9, 0),
      scheduledEnd: makeTodayIso(9, 30),
      durationMinutes: 30,
      actualTimeSpentSeconds: 1680,
      isInbox: false,
      dateKey,
      recurrence: 'none',
      recurrenceSourceId: null,
      templateId: null,
      templateItemId: null,
      subtasks: [
        { id: 'sub_starter_1a', title: 'Clear inbox & triage urgent messages', isCompleted: true },
        { id: 'sub_starter_1b', title: 'Confirm top 3 deliverables for today', isCompleted: true },
      ],
    },
    {
      id: 'task_starter_2',
      userId: DEFAULT_USER_ID,
      title: 'Deep Work: Core Feature Build',
      description: 'Break complex implementation into testable milestones and execute distraction-free.',
      category: 'Deep Work',
      status: 'in_progress',
      scheduledStart: makeTodayIso(block2StartHour, block2StartMin),
      scheduledEnd: makeTodayIso(block2EndHour, block2EndMin),
      durationMinutes: 45,
      actualTimeSpentSeconds: 600,
      isInbox: false,
      dateKey,
      recurrence: 'none',
      recurrenceSourceId: null,
      templateId: null,
      templateItemId: null,
      subtasks: [
        { id: 'sub_starter_2a', title: 'Outline edge cases and state transitions', isCompleted: true },
        { id: 'sub_starter_2b', title: 'Implement core module & helpers', isCompleted: false },
        { id: 'sub_starter_2c', title: 'Verify UI interactions & persistence', isCompleted: false },
      ],
    },
    {
      id: 'task_starter_3',
      userId: DEFAULT_USER_ID,
      title: 'Evening Wrap-up & Notes',
      description: 'Document key takeaways and prepare tomorrow’s first time block.',
      category: 'Study',
      status: 'pending',
      scheduledStart: makeTodayIso(block3StartHour, block3StartMin),
      scheduledEnd: makeTodayIso(block3EndHour, block3EndMin),
      durationMinutes: Math.max(15, block3EndTotal - block3StartTotal),
      actualTimeSpentSeconds: 0,
      isInbox: false,
      dateKey,
      recurrence: 'none',
      recurrenceSourceId: null,
      templateId: null,
      templateItemId: null,
      subtasks: [
        { id: 'sub_starter_3a', title: 'Summarize completed milestones', isCompleted: false },
        { id: 'sub_starter_3b', title: 'Queue tomorrow’s top priority task', isCompleted: false },
      ],
    },
  ];
}

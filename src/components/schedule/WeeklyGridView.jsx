import { useEffect, useMemo } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Play,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { getPriorityMeta } from '../../utils/taskUtils';
import {
  formatDuration,
  formatTimeDisplay,
  getLocalDateKey,
  shiftDateKey,
} from '../../utils/timeUtils';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getMondayKey(anchorDateKey) {
  const [y, m, d] = anchorDateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  return shiftDateKey(anchorDateKey, diff);
}

function formatMonthDay(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function WeeklyGridView({ onEditTask, onScheduleAtSlot }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const setSelectedDate = useTaskStore((s) => s.setSelectedDate);
  const setTimelineMode = useTaskStore((s) => s.setTimelineMode);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const tasks = useTaskStore((s) => s.tasks);
  const weekTasks = useTaskStore((s) => s.weekTasks);
  const isLoadingWeek = useTaskStore((s) => s.isLoadingWeek);
  const loadWeekTasks = useTaskStore((s) => s.loadWeekTasks);
  const externalBusyEvents = useTaskStore((s) => s.externalBusyEvents);
  const startFocus = useTaskStore((s) => s.startFocus);

  const mondayKey = useMemo(() => getMondayKey(selectedDate), [selectedDate]);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDateKey(mondayKey, i)),
    [mondayKey]
  );

  // Sync week tasks whenever anchor date or active tasks change
  useEffect(() => {
    loadWeekTasks(selectedDate);
  }, [loadWeekTasks, selectedDate, isAuthenticated, tasks]);

  const todayKey = getLocalDateKey(new Date());

  const tasksByDate = useMemo(() => {
    const map = new Map();
    for (const key of weekDates) {
      map.set(key, []);
    }
    const source = weekTasks.length > 0 ? weekTasks : tasks;
    for (const task of source) {
      if (!task.dateKey || task.isInbox || !map.has(task.dateKey)) continue;
      map.get(task.dateKey).push(task);
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => {
        if (a.scheduledStart && b.scheduledStart) {
          return new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime();
        }
        if (a.scheduledStart) return -1;
        if (b.scheduledStart) return 1;
        return 0;
      });
      map.set(k, list);
    }
    return map;
  }, [weekDates, weekTasks, tasks]);

  const busyByDate = useMemo(() => {
    const map = new Map();
    for (const evt of externalBusyEvents || []) {
      const k = getLocalDateKey(evt.start);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(evt);
    }
    return map;
  }, [externalBusyEvents]);

  const totalWeekMinutes = useMemo(() => {
    let sum = 0;
    for (const list of tasksByDate.values()) {
      for (const t of list) {
        sum += Number(t.durationMinutes) || 0;
      }
    }
    return sum;
  }, [tasksByDate]);

  return (
    <div className="space-y-4">
      {/* Weekly Header Controls */}
      <div className="cadence-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-0.5 rounded-xl border border-slate-900/[0.06] bg-slate-100/80 p-0.5">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, -7))}
              aria-label="Previous week"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-2xs"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-white hover:shadow-2xs"
            >
              This Week
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, 7))}
              aria-label="Next week"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-2xs"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="font-[family-name:var(--font-display)] text-xs font-bold text-slate-800 sm:text-sm">
            {formatMonthDay(weekDates[0])} – {formatMonthDay(weekDates[6])}
          </div>

          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-indigo-700 tabular-nums">
            {formatDuration(totalWeekMinutes)} planned this week
          </span>
        </div>

        {isLoadingWeek && (
          <span className="inline-flex items-center gap-1.5 text-xs text-indigo-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading week...
          </span>
        )}
      </div>

      {/* 7-Day Mon–Sun Columns */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
        {weekDates.map((dateKey, idx) => {
          const dayTasks = tasksByDate.get(dateKey) || [];
          const dayBusy = busyByDate.get(dateKey) || [];
          const isToday = dateKey === todayKey;
          const isSelected = dateKey === selectedDate;
          const dayPlannedMins = dayTasks.reduce(
            (sum, t) => sum + (Number(t.durationMinutes) || 0),
            0
          );

          return (
            <div
              key={dateKey}
              className={`cadence-surface flex min-h-[320px] flex-col rounded-2xl p-3 transition ${
                isToday
                  ? 'border-indigo-300/80 bg-gradient-to-b from-indigo-50/35 to-white ring-2 ring-indigo-500/12'
                  : isSelected
                  ? 'border-slate-300'
                  : ''
              }`}
            >
              {/* Column Day Header */}
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(dateKey);
                    setTimelineMode('day');
                  }}
                  className="text-left group"
                  title={`Open ${dateKey} daily timeline`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-bold ${
                        isToday ? 'text-indigo-600' : 'text-slate-900 group-hover:text-indigo-600'
                      }`}
                    >
                      {DAY_NAMES[idx]}
                    </span>
                    {isToday && (
                      <span className="rounded-full bg-indigo-50 px-1.5 py-0.2 text-[9px] font-bold text-indigo-700">
                        Today
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">{formatMonthDay(dateKey)}</div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(dateKey);
                    onScheduleAtSlot?.({
                      startHHMM: '09:00',
                      endHHMM: '09:45',
                      durationMinutes: 45,
                      nonce: Date.now(),
                    });
                  }}
                  title={`Add block on ${formatMonthDay(dateKey)}`}
                  aria-label={`Add block on ${DAY_NAMES[idx]} ${formatMonthDay(dateKey)}`}
                  className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Quick Capacity Line */}
              <div className="mt-2 flex items-center justify-between text-[10.5px] font-medium text-slate-400 tabular-nums">
                <span>
                  {dayTasks.length} block{dayTasks.length === 1 ? '' : 's'}
                </span>
                <span>{dayPlannedMins > 0 ? formatDuration(dayPlannedMins) : 'Open'}</span>
              </div>

              {/* Tasks + Google Busy Stream */}
              <div className="mt-2.5 flex-1 space-y-2">
                {dayBusy.map((evt) => (
                  <div
                    key={evt.id}
                    aria-readonly="true"
                    className="cadence-busy-stripe rounded-xl border border-dashed border-slate-300/90 px-2.5 py-1.5 text-[11px] text-slate-600"
                  >
                    <div className="flex items-center gap-1 font-semibold truncate">
                      <Calendar className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{evt.summary}</span>
                    </div>
                    <div className="font-[family-name:var(--font-mono)] text-[10px] text-slate-400 tabular-nums">
                      {formatTimeDisplay(evt.start, use12Hour)}
                    </div>
                  </div>
                ))}

                {dayTasks.length === 0 && dayBusy.length === 0 ? (
                  <p className="py-8 text-center text-[11px] text-slate-300">No blocks</p>
                ) : (
                  dayTasks.map((task) => {
                    const catStyle = getCategoryStyle(task.category);
                    const priMeta = getPriorityMeta(task.priority);
                    const isDone = task.status === 'completed';

                    return (
                      <div
                        key={task.id}
                        className={`group relative overflow-hidden rounded-xl border px-2.5 py-2 shadow-2xs transition duration-150 ${
                          isDone
                            ? 'border-emerald-200/70 bg-emerald-50/55 opacity-80'
                            : 'border-slate-900/[0.07] bg-white hover:-translate-y-px hover:border-indigo-300/70 hover:shadow-xs'
                        }`}
                      >
                        <span
                          className={`absolute bottom-0 left-0 top-0 w-1 ${
                            isDone ? 'bg-emerald-500' : catStyle.bar
                          }`}
                        />

                        <div className="flex items-start justify-between gap-1.5 pl-1.5">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1">
                              {task.priority === 'p1' && (
                                <span
                                  className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-bold border ${priMeta.badgeClass}`}
                                >
                                  P1
                                </span>
                              )}
                              <p
                                className={`truncate text-xs font-semibold ${
                                  isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                                }`}
                              >
                                {task.title}
                              </p>
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500 tabular-nums">
                              <Clock className="h-2.5 w-2.5 shrink-0" />
                              <span>
                                {task.scheduledStart
                                  ? formatTimeDisplay(task.scheduledStart, use12Hour)
                                  : 'Flexible'}
                              </span>
                              <span>· {formatDuration(task.durationMinutes)}</span>
                            </div>
                          </button>

                          {isDone ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDate(dateKey);
                                startFocus(task.id);
                              }}
                              aria-label={`Start focus for ${task.title}`}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 shadow-2xs transition hover:bg-indigo-600 hover:text-white"
                            >
                              <Play className="h-3 w-3 fill-current" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { calculateTaskProgress } from '../../utils/taskUtils';
import {
  computeOverlapMap,
  formatDuration,
  formatTimeDisplay,
  formatTimeRange,
} from '../../utils/timeUtils';

export function DaySchedulePanel({ onEditTask }) {
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const activeSession = useTaskStore((s) => s.activeSession);
  const startFocus = useTaskStore((s) => s.startFocus);
  const setAutoPlanOpen = useTaskStore((s) => s.setAutoPlanOpen);

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const overlapMap = useMemo(() => computeOverlapMap(dateTasks), [dateTasks]);

  const scheduledBlocks = useMemo(() => {
    return dateTasks
      .filter((t) => t.scheduledStart && t.scheduledEnd)
      .sort(
        (a, b) =>
          new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime()
      );
  }, [dateTasks]);

  const flexibleBlocks = useMemo(
    () => dateTasks.filter((t) => !t.scheduledStart || !t.scheduledEnd),
    [dateTasks]
  );

  // Build chronological timeline items including free gaps >= 15 mins between scheduled blocks
  const scheduleStream = useMemo(() => {
    const items = [];
    for (let i = 0; i < scheduledBlocks.length; i += 1) {
      const current = scheduledBlocks[i];
      if (i > 0) {
        const prevEnd = new Date(scheduledBlocks[i - 1].scheduledEnd).getTime();
        const currStart = new Date(current.scheduledStart).getTime();
        const gapMins = Math.round((currStart - prevEnd) / 60000);
        if (gapMins >= 15) {
          items.push({
            type: 'gap',
            id: `gap_${scheduledBlocks[i - 1].id}_${current.id}`,
            startIso: scheduledBlocks[i - 1].scheduledEnd,
            endIso: current.scheduledStart,
            gapMinutes: gapMins,
          });
        }
      }
      items.push({ type: 'task', task: current });
    }
    return items;
  }, [scheduledBlocks]);

  const totalScheduledMins = scheduledBlocks.reduce(
    (sum, t) => sum + (Number(t.durationMinutes) || 0),
    0
  );

  return (
    <aside className="flex flex-col gap-5 lg:sticky lg:top-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4.5 w-4.5 text-[#E11D48]" />
          <h2 className="font-[family-name:var(--font-display)] text-sm font-bold tracking-tight text-[#2A1822]">
            Day Time-Blocks
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoPlanOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-[#FFF2F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#BE185D] transition hover:bg-rose-100"
          >
            <Wand2 className="h-3 w-3 text-[#E11D48]" />
            <span>Auto-Plan</span>
          </button>
          <span className="rounded-full bg-[#FFF2F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E5361] tabular-nums">
            {formatDuration(totalScheduledMins)} booked
          </span>
        </div>
      </div>

      {/* Scheduled Chronological Stream */}
      {scheduleStream.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-rose-200/80 bg-white/70 p-5 text-center">
          <Clock className="mx-auto h-5 w-5 text-rose-300" />
          <p className="mt-2 text-xs font-medium text-[#2A1822]">
            No clock-pinned blocks yet
          </p>
          <p className="mt-0.5 text-[11px] text-[#6E5361]">
            Assign Start & End times when creating a task to see booked slots and free gaps.
          </p>
        </div>
      ) : (
        <div className="relative space-y-2.5 pl-3 before:absolute before:bottom-3 before:left-[5px] before:top-3 before:w-px before:bg-rose-200/80">
          {scheduleStream.map((entry) => {
            if (entry.type === 'gap') {
              return (
                <div
                  key={entry.id}
                  className="relative flex items-center justify-between rounded-xl border border-dashed border-rose-200/80 bg-[#FFF2F6]/65 px-3 py-2 text-[11px] text-[#6E5361]"
                >
                  <span className="absolute -left-[13px] h-2 w-2 rounded-full border border-rose-300 bg-white" />
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-rose-400" />
                    <span>Open slot</span>
                  </span>
                  <span className="font-medium tabular-nums text-[#2A1822]">
                    {formatDuration(entry.gapMinutes)} free ({formatTimeDisplay(entry.startIso, use12Hour)})
                  </span>
                </div>
              );
            }

            const { task } = entry;
            const cat = getCategoryStyle(task.category);
            const progress = calculateTaskProgress(task);
            const overlaps = overlapMap[task.id] || [];
            const isActive = activeSession?.taskId === task.id;
            const isCompleted = task.status === 'completed';

            return (
              <motion.div
                key={task.id}
                layout="position"
                className={`group relative rounded-xl border p-3 transition ${
                  isActive
                    ? 'border-rose-300 bg-[#FFF2F6]/90 shadow-xs'
                    : overlaps.length > 0
                    ? 'border-amber-300/90 bg-amber-50/40'
                    : isCompleted
                    ? 'border-rose-900/[0.06] bg-white/75 opacity-75'
                    : 'cadence-surface hover:border-rose-300/70'
                }`}
              >
                {/* Timeline Dot */}
                <span
                  className={`absolute -left-[14px] top-4 h-2.5 w-2.5 rounded-full ring-2 ring-[#FFF9FB] ${
                    isActive
                      ? 'bg-[#E11D48]'
                      : isCompleted
                      ? 'bg-emerald-500'
                      : overlaps.length > 0
                      ? 'bg-amber-500'
                      : cat.dot
                  }`}
                />

                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6E5361] tabular-nums">
                      <span>{formatTimeRange(task.scheduledStart, task.scheduledEnd, use12Hour)}</span>
                      <span className="text-rose-300">·</span>
                      <span className="text-[#E11D48]">
                        {task.timerMode === 'stopwatch'
                          ? 'Flow'
                          : formatDuration(task.durationMinutes)}
                      </span>
                    </div>

                    <p
                      className={`mt-1 truncate text-xs font-semibold sm:text-[13px] ${
                        isCompleted ? 'text-[#9D7688] line-through' : 'text-[#2A1822]'
                      }`}
                    >
                      {task.title}
                    </p>
                  </button>

                  {isCompleted ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => startFocus(task.id)}
                      aria-label={`Start focus for ${task.title}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF2F6] text-[#2A1822] transition hover:bg-[#E11D48] hover:text-white"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>
                  )}
                </div>

                {overlaps.length > 0 && (
                  <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span className="truncate">Overlap with {overlaps[0].title}</span>
                  </div>
                )}

                {progress.hasSubtasks && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          progress.percent === 100 ? 'bg-emerald-500' : cat.bar
                        }`}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                      {progress.completed}/{progress.total}
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Unscheduled Flexible Duration Blocks */}
      {flexibleBlocks.length > 0 && (
        <div className="space-y-2 border-t border-rose-900/[0.07] pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9D7688]">
              Flexible Duration Queue
            </h3>
            <span className="text-[11px] font-medium text-[#9D7688] tabular-nums">
              {flexibleBlocks.length}
            </span>
          </div>
          <div className="space-y-1.5">
            {flexibleBlocks.map((task) => (
              <div
                key={task.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-rose-900/[0.07] bg-white/90 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-medium text-[#2A1822]">{task.title}</p>
                  <p className="text-[11px] text-[#6E5361] tabular-nums">
                    {task.timerMode === 'stopwatch'
                      ? 'Flow / Open · Ready anytime'
                      : `${formatDuration(task.durationMinutes)} · Click to assign clock slot`}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => startFocus(task.id)}
                  aria-label={`Start focus for ${task.title}`}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF2F6] text-[#2A1822] transition hover:bg-[#E11D48] hover:text-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}

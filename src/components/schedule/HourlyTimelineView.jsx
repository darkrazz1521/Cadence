import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  Play,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { downloadDailyIcs } from '../../utils/calendarExportUtils';
import { calculateTaskProgress } from '../../utils/taskUtils';
import { BrainDumpPanel } from '../inbox/BrainDumpPanel';
import {
  findTimelineFreeGaps,
  formatDuration,
  formatHourLabel,
  formatTimeDisplay,
  formatTimeRange,
  getLocalDateKey,
  hhmmToMinutes,
  isoToHHMM,
  layoutTimelineBlocks,
  minutesToHHMM,
} from '../../utils/timeUtils';

const HOUR_HEIGHT_PX = 68;

export function HourlyTimelineView({ onEditTask, onScheduleAtSlot }) {
  const tasks = useTaskStore((s) => s.tasks);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const activeSession = useTaskStore((s) => s.activeSession);
  const pendingInboxAssignId = useTaskStore((s) => s.pendingInboxAssignId);
  const setPendingInboxAssignId = useTaskStore((s) => s.setPendingInboxAssignId);
  const scheduleInboxItem = useTaskStore((s) => s.scheduleInboxItem);
  const startFocus = useTaskStore((s) => s.startFocus);

  const [now, setNow] = useState(() => new Date());
  const [dragOverHour, setDragOverHour] = useState(null);

  const pendingInboxTask = useMemo(
    () => inboxTasks.find((t) => t.id === pendingInboxAssignId) || null,
    [inboxTasks, pendingInboxAssignId]
  );

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const scheduledTasks = useMemo(
    () => dateTasks.filter((t) => t.scheduledStart && t.scheduledEnd),
    [dateTasks]
  );

  const flexibleTasks = useMemo(
    () => dateTasks.filter((t) => !t.scheduledStart || !t.scheduledEnd),
    [dateTasks]
  );

  // Default 6 AM – 11 PM (6..24); expand earlier if any task starts before 6 AM
  const gridStartHour = useMemo(() => {
    let minHour = 6;
    for (const t of scheduledTasks) {
      const mins = hhmmToMinutes(isoToHHMM(t.scheduledStart));
      if (mins !== null) {
        minHour = Math.min(minHour, Math.floor(mins / 60));
      }
    }
    return Math.max(0, minHour);
  }, [scheduledTasks]);

  const gridEndHour = 24;
  const totalHours = gridEndHour - gridStartHour;
  const totalHeightPx = totalHours * HOUR_HEIGHT_PX;
  const gridStartMins = gridStartHour * 60;

  const hoursList = useMemo(
    () => Array.from({ length: totalHours }, (_, i) => gridStartHour + i),
    [gridStartHour, totalHours]
  );

  const positionedBlocks = useMemo(
    () => layoutTimelineBlocks(scheduledTasks, gridStartHour, gridEndHour),
    [scheduledTasks, gridStartHour, gridEndHour]
  );

  const freeGaps = useMemo(
    () => findTimelineFreeGaps(scheduledTasks, gridStartHour, gridEndHour, 30),
    [scheduledTasks, gridStartHour, gridEndHour]
  );

  const isToday = selectedDate === getLocalDateKey(now);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const showNowLine =
    isToday && currentMins >= gridStartMins && currentMins <= gridEndHour * 60;
  const nowTopPx = ((currentMins - gridStartMins) / 60) * HOUR_HEIGHT_PX;

  const totalBookedMins = scheduledTasks.reduce(
    (sum, t) => sum + (Number(t.durationMinutes) || 0),
    0
  );
  const overlapCount = positionedBlocks.filter((b) => b.hasOverlap).length;

  const assignInboxAtHour = (inboxId, hour) => {
    const item = inboxTasks.find((t) => t.id === inboxId);
    if (!item) return;
    const duration = Math.max(15, Number(item.durationMinutes) || 30);
    const startMins = hour * 60;
    const endMins = Math.min(23 * 60 + 59, startMins + duration);
    scheduleInboxItem(inboxId, {
      dateKey: selectedDate,
      startHHMM: minutesToHHMM(startMins),
      endHHMM: minutesToHHMM(endMins),
      durationMinutes: Math.max(1, endMins - startMins),
    });
  };

  const handleEmptyHourClick = (hour) => {
    if (pendingInboxTask) {
      assignInboxAtHour(pendingInboxTask.id, hour);
      return;
    }

    const startMins = hour * 60;
    const endMins = Math.min(23 * 60 + 59, startMins + 45);
    onScheduleAtSlot({
      startHHMM: minutesToHHMM(startMins),
      endHHMM: minutesToHHMM(endMins),
      durationMinutes: endMins - startMins,
      nonce: Date.now(),
    });
  };

  const handleDropOnHour = (e, hour) => {
    e.preventDefault();
    setDragOverHour(null);
    const inboxId =
      e.dataTransfer.getData('application/x-cadence-inbox') ||
      e.dataTransfer.getData('text/plain');
    if (inboxId) {
      assignInboxAtHour(inboxId, hour);
    }
  };

  return (
    <div className="space-y-5">
      {/* Timeline Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4.5 w-4.5 text-indigo-600" />
            <h2 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900 sm:text-base">
              Hourly Daily Timeline
            </h2>
          </div>

          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 tabular-nums">
            {scheduledTasks.length} block{scheduledTasks.length === 1 ? '' : 's'} ·{' '}
            {formatDuration(totalBookedMins)} booked
          </span>

          {overlapCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              {overlapCount} overlapping block{overlapCount === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="hidden text-xs text-slate-500 lg:block">
            Click any open hour row to schedule, or drag an Inbox item onto the timeline.
          </p>

          <button
            type="button"
            disabled={scheduledTasks.length === 0}
            onClick={() => downloadDailyIcs(dateTasks, selectedDate)}
            title={
              scheduledTasks.length === 0
                ? 'Schedule at least one timed block on this date to export .ics'
                : `Export ${scheduledTasks.length} scheduled block${
                    scheduledTasks.length === 1 ? '' : 's'
                  } as .ics calendar file`
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-indigo-600" />
            <span>Export Day (.ics)</span>
          </button>
        </div>
      </div>

      {/* Active Pick-Slot Banner for Inbox Assignment */}
      {pendingInboxTask && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-2.5 text-xs text-indigo-900">
          <span>
            Select any hour row below to schedule{' '}
            <strong>&ldquo;{pendingInboxTask.title}&rdquo;</strong> (
            {formatDuration(pendingInboxTask.durationMinutes)}).
          </span>
          <button
            type="button"
            onClick={() => setPendingInboxAssignId(null)}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <X className="h-3 w-3" />
            Cancel
          </button>
        </div>
      )}

      {/* Main Proportional Hourly Grid + Flexible Queue */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="overflow-hidden rounded-2xl border border-slate-200/85 bg-white shadow-xs">
          <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
            {/* Left Hour Axis */}
            <div className="relative w-[70px] shrink-0 border-r border-slate-100 bg-slate-50/50 sm:w-20">
              {hoursList.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  className="relative pr-2.5 pt-1 text-right"
                >
                  <span className="font-[family-name:var(--font-mono)] text-[11px] font-medium text-slate-400 tabular-nums">
                    {formatHourLabel(hour, use12Hour)}
                  </span>
                </div>
              ))}

              {/* Current Time Badge pinned cleanly inside the Left Time Gutter */}
              {showNowLine && (
                <div
                  style={{ top: `${nowTopPx}px` }}
                  className="pointer-events-none absolute right-1.5 z-30 -translate-y-1/2"
                >
                  <span className="whitespace-nowrap rounded-full bg-rose-500 px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[9.5px] font-semibold text-white shadow-2xs tabular-nums sm:text-[10px]">
                    {formatTimeDisplay(now.toISOString(), use12Hour)}
                  </span>
                </div>
              )}
            </div>

            {/* Right Proportional Block Canvas */}
            <div className="relative flex-1 overflow-hidden">
              {/* Interactive Hour Slots & Half-hour Guides */}
              {hoursList.map((hour) => {
                const isDragHovered = dragOverHour === hour;
                return (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => handleEmptyHourClick(hour)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverHour !== hour) setDragOverHour(hour);
                    }}
                    onDragLeave={() => {
                      if (dragOverHour === hour) setDragOverHour(null);
                    }}
                    onDrop={(e) => handleDropOnHour(e, hour)}
                    title={
                      pendingInboxTask
                        ? `Place "${pendingInboxTask.title}" at ${formatHourLabel(hour, use12Hour)}`
                        : `Schedule block at ${formatHourLabel(hour, use12Hour)}`
                    }
                    style={{ height: `${HOUR_HEIGHT_PX}px` }}
                    className={`group relative block w-full border-b border-slate-100 text-left transition ${
                      isDragHovered
                        ? 'bg-indigo-100/70 ring-1 ring-inset ring-indigo-300'
                        : pendingInboxTask
                        ? 'hover:bg-indigo-100/50'
                        : 'hover:bg-indigo-50/35'
                    }`}
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-100" />
                    <span className="pointer-events-none absolute right-3 top-2 hidden items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-indigo-600 shadow-2xs group-hover:inline-flex">
                      <Plus className="h-3 w-3" />
                      {pendingInboxTask
                        ? `Place at ${formatHourLabel(hour, use12Hour)}`
                        : `Schedule ${formatHourLabel(hour, use12Hour)}`}
                    </span>
                  </button>
                );
              })}

              {/* Unallocated Open Gap Pills (when >= 45m free and space permits) */}
              {freeGaps
                .filter((g) => g.durationMinutes >= 45)
                .map((gap) => {
                  const topPx = ((gap.startMins - gridStartMins) / 60) * HOUR_HEIGHT_PX + 6;
                  const gapStartHHMM = minutesToHHMM(gap.startMins);
                  const gapEndHHMM = minutesToHHMM(Math.min(gap.endMins, gap.startMins + 45));
                  const previewIso = new Date(
                    2026,
                    0,
                    1,
                    Math.floor(gap.startMins / 60),
                    gap.startMins % 60
                  ).toISOString();

                  return (
                    <button
                      key={`gap_${gap.startMins}`}
                      type="button"
                      onClick={() =>
                        onScheduleAtSlot({
                          startHHMM: gapStartHHMM,
                          endHHMM: gapEndHHMM,
                          durationMinutes: Math.min(45, gap.durationMinutes),
                          nonce: Date.now(),
                        })
                      }
                      style={{ top: `${topPx}px` }}
                      className="absolute right-3 z-10 inline-flex items-center gap-1 rounded-full border border-dashed border-slate-200 bg-white/85 px-2.5 py-0.5 text-[10px] font-medium text-slate-500 backdrop-blur-xs transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-slate-400" />
                      <span>
                        {formatDuration(gap.durationMinutes)} open (
                        {formatTimeDisplay(previewIso, use12Hour)})
                      </span>
                    </button>
                  );
                })}

              {/* Proportional Scheduled Blocks */}
              {positionedBlocks.map((item) => {
                const { task, startMins, endMins, colIndex, totalCols, hasOverlap } = item;
                const topPx = ((startMins - gridStartMins) / 60) * HOUR_HEIGHT_PX + 2;
                const heightPx = Math.max(
                  34,
                  ((endMins - startMins) / 60) * HOUR_HEIGHT_PX - 4
                );
                const widthPct = 100 / totalCols;
                const leftPct = colIndex * widthPct;

                const catStyle = getCategoryStyle(task.category);
                const progress = calculateTaskProgress(task);
                const isCompleted = task.status === 'completed';
                const isFocused = activeSession?.taskId === task.id;
                const isCompact = heightPx < 54;

                return (
                  <motion.div
                    key={task.id}
                    layout="position"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 6px)`,
                      width: `calc(${widthPct}% - 12px)`,
                    }}
                    className={`group absolute z-20 flex flex-col justify-between overflow-hidden rounded-xl border px-3 py-1.5 shadow-2xs transition ${
                      isFocused
                        ? 'border-indigo-400 bg-indigo-50/95 ring-2 ring-indigo-500/15'
                        : hasOverlap
                        ? 'border-amber-300 bg-amber-50/90'
                        : isCompleted
                        ? 'border-emerald-200 bg-emerald-50/75 opacity-85'
                        : 'border-slate-200 bg-white/95 hover:border-indigo-300 hover:shadow-sm'
                    }`}
                  >
                    {/* Left Category Color Accent */}
                    <span
                      className={`absolute bottom-0 left-0 top-0 w-1 ${
                        isCompleted ? 'bg-emerald-500' : hasOverlap ? 'bg-amber-500' : catStyle.bar
                      }`}
                    />

                    <div className="flex items-start justify-between gap-2 pl-1.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`truncate text-xs font-semibold sm:text-[13px] ${
                              isCompleted ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                          {hasOverlap && (
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0 text-amber-600"
                              title="Overlapping time block"
                            />
                          )}
                        </div>

                        {!isCompact && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                            <span>
                              {formatTimeRange(task.scheduledStart, task.scheduledEnd, use12Hour)}
                            </span>
                            <span className="font-semibold text-indigo-600">
                              {formatDuration(task.durationMinutes)}
                            </span>
                            {progress.hasSubtasks && (
                              <span>
                                · {progress.completed}/{progress.total} steps
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {isCompleted ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startFocus(task.id);
                            }}
                            aria-label={`Start focus for ${task.title}`}
                            title="Start Focus"
                            className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-indigo-600"
                          >
                            <Play className="h-3 w-3 fill-current" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditTask(task);
                          }}
                          aria-label={`Edit ${task.title}`}
                          title="Edit or Reschedule"
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {heightPx >= 76 && progress.hasSubtasks && (
                      <div className="mt-1 pl-1.5">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              progress.percent === 100 ? 'bg-emerald-500' : catStyle.bar
                            }`}
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Current Time Indicator Line */}
              {showNowLine && (
                <div
                  style={{ top: `${nowTopPx}px` }}
                  className="pointer-events-none absolute inset-x-0 z-10 flex -translate-y-1/2 items-center"
                >
                  <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white" />
                  <div className="h-[1.5px] flex-1 bg-rose-500/75" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Side Brain Dump Inbox, Unscheduled Queue & Legend */}
        <div className="space-y-4">
          <BrainDumpPanel variant="inline" />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
              Timeline Legend
            </h3>
            <div className="mt-3 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                <span>Upcoming / Active Focus Block</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span>Completed Block</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                <span>Schedule Overlap Warning</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                <span>Current Time Line</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-slate-900">
                Unscheduled Queue
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                {flexibleTasks.length}
              </span>
            </div>

            {flexibleTasks.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400">
                All blocks for this day have explicit Start and End times.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {flexibleTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-slate-50/70 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-slate-800">
                        {task.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                        <Clock className="h-3 w-3" />
                        <span>{formatDuration(task.durationMinutes)} · Assign slot</span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => startFocus(task.id)}
                      aria-label={`Start focus for ${task.title}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-indigo-600"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

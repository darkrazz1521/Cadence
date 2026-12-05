import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Timer,
  Trash2,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { getRecurrenceLabel } from '../../utils/recurrenceUtils';
import {
  calculateTaskProgress,
  getEnergyMeta,
  getPriorityMeta,
  getStatusMeta,
} from '../../utils/taskUtils';
import {
  formatActualSeconds,
  formatDuration,
  formatTimeRange,
} from '../../utils/timeUtils';
import { LinkifiedText } from '../common/LinkifiedText';
import { SubtaskList } from './SubtaskList';

export function TaskRow({ task, overlaps = [], onEdit }) {
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const activeSession = useTaskStore((s) => s.activeSession);
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const startFocus = useTaskStore((s) => s.startFocus);
  const pauseFocus = useTaskStore((s) => s.pauseFocus);
  const resumeFocus = useTaskStore((s) => s.resumeFocus);
  const extendTaskTime = useTaskStore((s) => s.extendTaskTime);

  const [isExpanded, setIsExpanded] = useState(
    () => task.status === 'in_progress' || task.subtasks.some((s) => !s.isCompleted)
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  const progress = calculateTaskProgress(task);
  const categoryStyle = getCategoryStyle(task.category);
  const statusMeta = getStatusMeta(task.status);
  const isCompleted = task.status === 'completed';

  const isThisTaskFocused = activeSession?.taskId === task.id;
  const isRunningHere = isThisTaskFocused && activeSession?.status === 'running';
  const isPausedHere = isThisTaskFocused && activeSession?.status === 'paused';

  const hasTimeWindow = Boolean(task.scheduledStart && task.scheduledEnd);

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={`cadence-surface group relative overflow-hidden rounded-2xl px-4 py-3.5 transition-[transform,box-shadow,border-color,opacity,background-color] duration-150 sm:px-5 sm:py-4 ${
        isThisTaskFocused
          ? 'border-indigo-400/70 bg-indigo-50/35 ring-2 ring-indigo-500/12'
          : isCompleted
          ? 'bg-white/75 opacity-80 hover:opacity-100 hover:shadow-[var(--cadence-shadow-md)]'
          : 'hover:-translate-y-px hover:border-slate-900/[0.12] hover:shadow-[var(--cadence-shadow-md)]'
      }`}
    >
      {/* Subtle Category Accent Strip */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full transition-colors ${
          isCompleted ? 'bg-emerald-500' : categoryStyle.bar
        }`}
      />

      {/* Top Row: Completion Toggle, Title & Meta, Focus/Edit Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {/* Task Completion Toggle with Spring Feedback */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => toggleTaskComplete(task.id)}
            aria-label={isCompleted ? 'Mark task incomplete' : 'Mark task complete'}
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
              isCompleted
                ? 'border-emerald-500 bg-emerald-500 text-white shadow-[0_1px_4px_rgba(16,185,129,0.35)]'
                : 'border-slate-300 bg-white text-transparent hover:border-indigo-500 hover:bg-indigo-50/50'
            }`}
          >
            <AnimatePresence initial={false}>
              {isCompleted && (
                <motion.span
                  key="task-checked"
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  exit={{ scale: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>

          <div className="min-w-0 flex-1">
            {/* Title + Category + Status */}
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={`font-[family-name:var(--font-display)] text-[15px] font-semibold leading-snug transition ${
                  isCompleted ? 'text-slate-400 line-through' : 'text-slate-900'
                }`}
              >
                {task.title}
              </h3>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${categoryStyle.pillBg} ${categoryStyle.pillText} ${categoryStyle.pillBorder}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${categoryStyle.dot}`} />
                {task.category}
              </span>

              {(() => {
                const priMeta = getPriorityMeta(task.priority);
                const energyMeta = getEnergyMeta(task.energy);
                return (
                  <>
                    <span
                      className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${priMeta.badgeClass}`}
                      title={`Priority: ${priMeta.label}`}
                    >
                      {priMeta.shortLabel}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${energyMeta.badgeClass}`}
                      title={`Energy: ${energyMeta.label}`}
                    >
                      {energyMeta.shortLabel}
                    </span>
                  </>
                );
              })()}

              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass} ${
                    isRunningHere ? 'animate-pulse' : ''
                  }`}
                />
                {isRunningHere ? 'Focusing Now' : statusMeta.label}
              </span>

              {task.recurrence && task.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200/70 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  <Repeat className="h-3 w-3" />
                  {getRecurrenceLabel(task.recurrence)}
                </span>
              )}
            </div>

            {/* Optional Description */}
            {task.description && (
              <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                <LinkifiedText text={task.description} />
              </p>
            )}

            {/* Time-Block, Duration, Actual Time & Overlap Badges */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/80 px-2.5 py-1 font-medium text-slate-700">
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                {hasTimeWindow ? (
                  <>
                    <span className="tabular-nums">
                      {formatTimeRange(task.scheduledStart, task.scheduledEnd, use12Hour)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-indigo-700 tabular-nums">
                      {formatDuration(task.durationMinutes)}
                    </span>
                  </>
                ) : (
                  <span className="tabular-nums">
                    {formatDuration(task.durationMinutes)} flexible block
                  </span>
                )}
              </span>

              {task.actualTimeSpentSeconds > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50/80 px-2 py-1 text-xs font-medium text-indigo-700 tabular-nums">
                  <Timer className="h-3.5 w-3.5" />
                  <span>{formatActualSeconds(task.actualTimeSpentSeconds)} spent</span>
                </span>
              )}

              {overlaps.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800"
                  title={`Overlaps with ${overlaps.map((o) => o.title).join(', ')}`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>Overlaps {overlaps[0].title}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls: Start Focus, Quick Extend, Edit, Expand, Delete */}
        <div className="flex flex-wrap items-center gap-1.5 pl-8 sm:shrink-0 sm:pl-0">
          {isRunningHere ? (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={pauseFocus}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-2xs transition hover:bg-indigo-50"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => startFocus(task.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(79,70,229,0.28)] transition hover:bg-indigo-700"
              >
                <span>Open Focus</span>
              </motion.button>
            </>
          ) : isPausedHere ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={resumeFocus}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(79,70,229,0.28)] transition hover:bg-indigo-700"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Resume</span>
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => startFocus(task.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(15,23,42,0.18)] transition hover:bg-indigo-600"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Start</span>
            </motion.button>
          )}

          {/* Secondary Action Group (cleanly softened at rest on desktop) */}
          <div className="flex items-center gap-1 transition-opacity duration-150 sm:opacity-75 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            {/* Quick +15m extend (FR-09) */}
            <button
              type="button"
              onClick={() => extendTaskTime(task.id, 15)}
              title="Extend block by 15 minutes"
              className="rounded-xl border border-slate-900/[0.08] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-[11px] font-semibold text-slate-600 shadow-2xs transition hover:border-slate-900/[0.15] hover:bg-slate-50 hover:text-slate-900"
            >
              +15m
            </button>

            <button
              type="button"
              onClick={() => onEdit(task)}
              aria-label="Edit or reschedule task"
              title="Edit & Reschedule"
              className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <Pencil className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Collapse sub-tasks' : 'Expand sub-tasks'}
              aria-expanded={isExpanded}
              className="inline-flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <ListChecks className="h-3.5 w-3.5" />
              <span className="font-[family-name:var(--font-mono)] tabular-nums">
                {task.subtasks.length}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2 py-1">
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="text-[11px] font-semibold text-rose-700 hover:underline"
                >
                  Delete
                </button>
                <span className="text-rose-300">/</span>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete task"
                title="Delete task"
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Progress Bar (FR-04) */}
      <div className="mt-3 pl-8">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
          <span className="flex items-center gap-1.5">
            {progress.hasSubtasks ? (
              <span>
                <strong className="font-[family-name:var(--font-mono)] text-slate-700 tabular-nums">
                  {progress.completed}/{progress.total}
                </strong>{' '}
                sub-tasks completed
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="inline-flex items-center gap-1 text-slate-400 transition hover:text-indigo-600"
              >
                <Plus className="h-3 w-3" />
                Add sub-tasks to track breakdown
              </button>
            )}
          </span>
          <span
            className={`font-[family-name:var(--font-mono)] tabular-nums font-semibold transition-colors ${
              progress.percent === 100 ? 'text-emerald-600' : 'text-slate-600'
            }`}
          >
            {progress.percent}%
          </span>
        </div>

        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <motion.div
            className={`relative h-full overflow-hidden rounded-full ${
              progress.percent === 100
                ? 'cadence-progress-shimmer bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.35)]'
                : categoryStyle.bar
            }`}
            initial={false}
            animate={{ width: `${progress.percent}%` }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
          />
        </div>
      </div>

      {/* Expandable Nested Sub-tasks (FR-02, FR-03) */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <SubtaskList task={task} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

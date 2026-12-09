import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Layers,
  Moon,
  Play,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { computeDailyAnalytics } from '../../utils/analyticsUtils';
import { SpotlightCard } from '../common/MotionPrimitives';
import { WeeklyTrendsPanel } from './WeeklyTrendsPanel';
import { calculateTaskProgress, getStatusMeta } from '../../utils/taskUtils';
import {
  formatActualSeconds,
  formatDateHeading,
  formatDuration,
  formatTimeRange,
} from '../../utils/timeUtils';

export function DayEndSummary({ onEditTask }) {
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const startFocus = useTaskStore((s) => s.startFocus);
  const summaryTab = useTaskStore((s) => s.summaryTab);
  const setSummaryTab = useTaskStore((s) => s.setSummaryTab);
  const reflectionsByDate = useTaskStore((s) => s.reflectionsByDate);
  const loadReflection = useTaskStore((s) => s.loadReflection);
  const setShutdownOpen = useTaskStore((s) => s.setShutdownOpen);
  const exportAllBackup = useTaskStore((s) => s.exportAllBackup);

  useEffect(() => {
    loadReflection(selectedDate);
  }, [loadReflection, selectedDate]);

  const savedReflection = reflectionsByDate[selectedDate] || null;

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const analytics = useMemo(() => computeDailyAnalytics(dateTasks), [dateTasks]);
  const heading = formatDateHeading(selectedDate);

  const varianceAbs = Math.abs(analytics.varianceSeconds);
  const varianceText =
    analytics.plannedSeconds === 0
      ? 'No planned time'
      : analytics.varianceSeconds >= 0
      ? `+${formatActualSeconds(varianceAbs)} over plan`
      : `${formatActualSeconds(varianceAbs)} remaining`;

  const maxCategoryMins = Math.max(
    1,
    ...analytics.categoryBreakdown.map((c) =>
      Math.max(c.plannedMinutes, Math.round(c.actualSeconds / 60))
    )
  );

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822] sm:text-lg">
              {summaryTab === 'trends'
                ? 'Weekly Analytics & Focus Trends'
                : 'Day-End Summary & Analytics'}
            </h2>
            <p className="text-xs text-[#6E5361]">
              {summaryTab === 'trends'
                ? '90-day focus heatmap, 7-day execution comparison, estimation accuracy & category goals'
                : `Planned vs. actual execution report for ${heading.relative} (${heading.full})`}
            </p>
          </div>
        </div>

        {/* Actions: Shutdown Ritual, Data Backup & Summary/Trends Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShutdownOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-[#FFF2F6] px-3 py-1.5 text-xs font-semibold text-[#BE185D] transition hover:bg-rose-100"
          >
            <Moon className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>End-of-Day Shutdown</span>
          </button>

          <button
            type="button"
            onClick={() => exportAllBackup('json')}
            title="Download full JSON backup of all tasks, templates, goals & reflections"
            className="inline-flex items-center gap-1 rounded-xl border border-rose-900/[0.09] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48]"
          >
            <Download className="h-3.5 w-3.5 text-[#9D7688]" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => exportAllBackup('csv')}
            title="Export all tasks & focus totals as CSV spreadsheet"
            className="inline-flex items-center gap-1 rounded-xl border border-rose-900/[0.09] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48]"
          >
            <Download className="h-3.5 w-3.5 text-[#9D7688]" />
            <span>CSV</span>
          </button>

          {/* Today vs Weekly & Trends Toggle */}
          <div
            role="tablist"
            aria-label="Analytics view mode"
            className="inline-flex items-center gap-0.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1"
          >
            {[
              { id: 'today', label: "Today's Summary" },
              { id: 'trends', label: 'Weekly & Trends' },
            ].map((tab) => {
              const isActive = summaryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSummaryTab(tab.id)}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="summaryTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="cadence-surface absolute inset-0 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {summaryTab === 'trends' ? (
          <motion.div
            key="trends-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <WeeklyTrendsPanel />
          </motion.div>
        ) : (
          <motion.div
            key="today-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6"
          >

      {/* Saved Daily Reflection Banner (Phase 8) */}
      {savedReflection?.winOfDay && (
        <div className="cadence-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/80 bg-gradient-to-r from-[#FFF2F6] via-white to-white px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#E11D48] shadow-2xs ring-1 ring-rose-200/70">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48]">
                Win of the Day · Daily Reflection
              </div>
              <p className="mt-0.5 text-sm font-medium text-[#2A1822]">
                {savedReflection.winOfDay}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShutdownOpen(true)}
            className="shrink-0 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#BE185D] transition hover:bg-[#FFF2F6]"
          >
            Edit Reflection
          </button>
        </div>
      )}

      {/* Top KPI Grid (FR-17) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SpotlightCard
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          className="rounded-2xl p-4 transition-shadow duration-200 hover:shadow-md sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5361]">
            <span>Task Completion</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#2A1822] tabular-nums">
              {analytics.completionRate}%
            </span>
            <span className="text-xs text-[#6E5361] tabular-nums">
              {analytics.completedTasks} of {analytics.totalTasks} blocks
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-rose-100/75">
            <motion.div
              className="h-full rounded-full bg-emerald-500"
              initial={{ width: 0 }}
              animate={{ width: `${analytics.completionRate}%` }}
              transition={{ duration: 0.45 }}
            />
          </div>
        </SpotlightCard>

        <SpotlightCard
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28, delay: 0.04 }}
          className="rounded-2xl p-4 transition-shadow duration-200 hover:shadow-md sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5361]">
            <span>Planned Allocation</span>
            <Clock className="h-4 w-4 text-[#E11D48]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#2A1822] tabular-nums">
              {formatDuration(analytics.plannedMinutes)}
            </span>
            <span className="text-xs text-[#6E5361] tabular-nums">
              across {analytics.totalTasks} task{analytics.totalTasks === 1 ? '' : 's'}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#9D7688]">
            {analytics.inProgressTasks} in progress · {analytics.pendingTasks} upcoming
          </p>
        </SpotlightCard>

        <SpotlightCard
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28, delay: 0.08 }}
          className="rounded-2xl p-4 transition-shadow duration-200 hover:shadow-md sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5361]">
            <span>Actual Focused Time</span>
            <Timer className="h-4 w-4 text-[#E11D48]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#E11D48] tabular-nums">
              {formatActualSeconds(analytics.actualFocusedSeconds)}
            </span>
            <span className="text-xs text-[#6E5361] tabular-nums">
              ({analytics.executionRatioPercent}% of plan)
            </span>
          </div>
          <p className="mt-2 text-xs text-[#9D7688]">{varianceText}</p>
        </SpotlightCard>

        <SpotlightCard
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28, delay: 0.12 }}
          className="rounded-2xl p-4 transition-shadow duration-200 hover:shadow-md sm:p-5"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6E5361]">
            <span>Sub-Task Execution</span>
            <Target className="h-4 w-4 text-[#DB2777]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-[family-name:var(--font-display)] text-2xl font-bold text-[#2A1822] tabular-nums">
              {analytics.subtaskCompletionRate}%
            </span>
            <span className="text-xs text-[#6E5361] tabular-nums">
              {analytics.completedSubtasks}/{analytics.totalSubtasks} steps
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-rose-100/75">
            <motion.div
              className="h-full rounded-full bg-[#DB2777]"
              initial={{ width: 0 }}
              animate={{ width: `${analytics.subtaskCompletionRate}%` }}
              transition={{ duration: 0.45 }}
            />
          </div>
        </SpotlightCard>
      </div>

      {/* Planned vs Actual Category Breakdown & Visual Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Category Breakdown */}
        <section className="cadence-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
              Time by Category (Planned vs. Actual)
            </h3>
            <div className="flex items-center gap-3 text-[11px] text-[#6E5361]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-200" /> Planned
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E11D48]" /> Focused
              </span>
            </div>
          </div>

          {analytics.categoryBreakdown.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9D7688]">
              No blocks logged for this date yet.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {analytics.categoryBreakdown.map((item) => {
                const plannedPct = Math.round((item.plannedMinutes / maxCategoryMins) * 100);
                const actualMins = item.actualSeconds / 60;
                const actualPct = Math.min(
                  100,
                  Math.round((actualMins / maxCategoryMins) * 100)
                );

                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-semibold text-[#2A1822]">
                        <span className={`h-2 w-2 rounded-full ${item.style.dot}`} />
                        <span>{item.category}</span>
                        <span className="text-[11px] font-normal text-[#9D7688]">
                          ({item.completedCount}/{item.taskCount} done)
                        </span>
                      </span>
                      <span className="font-medium text-[#6E5361] tabular-nums">
                        <strong className="text-[#E11D48]">
                          {formatActualSeconds(item.actualSeconds)}
                        </strong>{' '}
                        / {formatDuration(item.plannedMinutes)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-rose-100/75">
                        <motion.div
                          className="h-full rounded-full bg-rose-200"
                          initial={{ width: 0 }}
                          animate={{ width: `${plannedPct}%` }}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-rose-100/75">
                        <motion.div
                          className={`h-full rounded-full ${item.style.bar}`}
                          initial={{ width: 0 }}
                          animate={{ width: `${actualPct}%` }}
                          transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Block-by-Block Execution Table */}
        <section className="cadence-surface rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
              Block Execution Log
            </h3>
            <span className="inline-flex items-center gap-1 text-xs text-[#9D7688]">
              <Layers className="h-3.5 w-3.5" />
              {dateTasks.length} total
            </span>
          </div>

          {dateTasks.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9D7688]">
              Add time blocks in Workspace or Timeline to review daily execution.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-rose-100/75">
              {dateTasks.map((task) => {
                const catStyle = getCategoryStyle(task.category);
                const statusMeta = getStatusMeta(task.status);
                const progress = calculateTaskProgress(task);

                return (
                  <div
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="truncate text-left text-xs font-semibold text-[#2A1822] hover:text-[#E11D48] sm:text-sm"
                        >
                          {task.title}
                        </button>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6E5361] tabular-nums">
                        <span className={catStyle.pillText}>{task.category}</span>
                        {task.scheduledStart && task.scheduledEnd && (
                          <span>
                            · {formatTimeRange(task.scheduledStart, task.scheduledEnd, use12Hour)}
                          </span>
                        )}
                        {progress.hasSubtasks && (
                          <span>
                            · {progress.completed}/{progress.total} steps ({progress.percent}%)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right text-xs tabular-nums">
                        <div className="font-semibold text-[#E11D48]">
                          {formatActualSeconds(task.actualTimeSpentSeconds)}
                        </div>
                        <div className="text-[11px] text-[#9D7688]">
                          {task.timerMode === 'stopwatch'
                            ? 'Flow · Open'
                            : `of ${formatDuration(task.durationMinutes)}`}
                        </div>
                      </div>

                      {task.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => startFocus(task.id)}
                          aria-label={`Resume or start focus for ${task.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF2F6] text-[#2A1822] transition hover:bg-[#E11D48] hover:text-white"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

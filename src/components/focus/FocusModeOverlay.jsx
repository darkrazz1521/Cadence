import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Minimize2,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useNotificationStatus } from '../../hooks/useNotificationStatus';
import { useTaskStore } from '../../store/useTaskStore';
import { calculateTaskProgress } from '../../utils/taskUtils';
import {
  formatActualSeconds,
  formatDuration,
  formatTimeRange,
} from '../../utils/timeUtils';

const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function FocusModeOverlay({ timerState }) {
  const { activeSession, activeTask, formatted, progressFraction } = timerState;

  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const soundEnabled = useTaskStore((s) => s.preferences.soundEnabled);
  const toggleSoundEnabled = useTaskStore((s) => s.toggleSoundEnabled);
  const pauseFocus = useTaskStore((s) => s.pauseFocus);
  const resumeFocus = useTaskStore((s) => s.resumeFocus);
  const extendActiveTimer = useTaskStore((s) => s.extendActiveTimer);
  const completeFocusTask = useTaskStore((s) => s.completeFocusTask);
  const stopFocusSession = useTaskStore((s) => s.stopFocusSession);
  const setFocusOverlayOpen = useTaskStore((s) => s.setFocusOverlayOpen);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const addSubtask = useTaskStore((s) => s.addSubtask);

  const { isGranted } = useNotificationStatus();
  const [quickSubtask, setQuickSubtask] = useState('');

  if (!activeSession || !activeTask || !activeSession.isOverlayOpen) {
    return null;
  }

  const isRunning = activeSession.status === 'running';
  const isPaused = activeSession.status === 'paused';
  const isTimeUp = activeSession.status === 'completed_alert';

  const progress = calculateTaskProgress(activeTask);
  const catStyle = getCategoryStyle(activeTask.category);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - (isTimeUp ? 1 : progressFraction));

  const handleQuickAddSubtask = (e) => {
    e.preventDefault();
    const trimmed = quickSubtask.trim();
    if (!trimmed) return;
    addSubtask(activeTask.id, trimmed);
    setQuickSubtask('');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24 }}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#F8FAFC]/98 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label={`Focus Mode for ${activeTask.title}`}
    >
      {/* Subtle Ambient Light-Mode Radial Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className={`absolute left-1/2 top-1/3 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-700 ${
            isTimeUp
              ? 'bg-emerald-200/35'
              : isPaused
              ? 'bg-amber-200/25'
              : 'bg-indigo-200/35'
          }`}
        />
      </div>

      {/* Top Focus Header Bar */}
      <div className="relative z-10 flex items-center justify-between border-b border-slate-200/70 bg-white/70 px-4 py-3.5 backdrop-blur-md sm:px-8">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              isTimeUp
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : isPaused
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-indigo-200 bg-indigo-50 text-indigo-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isTimeUp
                  ? 'bg-emerald-500'
                  : isPaused
                  ? 'bg-amber-500'
                  : 'animate-pulse bg-indigo-600'
              }`}
            />
            {isTimeUp ? 'Time Block Finished' : isPaused ? 'Session Paused' : 'Live Focus Mode'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${catStyle.pillBg} ${catStyle.pillText} ${catStyle.pillBorder}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
            {activeTask.category}
          </span>

          {activeTask.scheduledStart && activeTask.scheduledEnd && (
            <span className="hidden items-center gap-1 text-xs font-medium text-slate-500 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span className="tabular-nums">
                {formatTimeRange(activeTask.scheduledStart, activeTask.scheduledEnd, use12Hour)}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSoundEnabled}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFocusOverlayOpen(false)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            title="Minimize Focus Mode (timer keeps running)"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Minimize</span>
          </button>

          <button
            type="button"
            onClick={stopFocusSession}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            title="End timer session without marking task done"
          >
            <Square className="h-3 w-3" />
            <span>End Timer</span>
          </button>
        </div>
      </div>

      {/* Centered Distraction-Free Focus Canvas */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8 px-4 py-8 sm:px-8"
      >
        {/* Time-Up Completion Alert Banner (FR-15 + Sec. 2.5 Fallback) */}
        {isTimeUp && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
                <BellRing className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-sm font-bold text-emerald-950">
                  Time Block Complete!
                </p>
                <p className="text-xs text-emerald-700">
                  {isGranted
                    ? 'Desktop notification & chime triggered. Wrap up or extend your session.'
                    : 'Your scheduled block finished. Mark the task complete or add extra time.'}
                </p>
              </div>
            </div>
            <Sparkles className="h-5 w-5 shrink-0 text-emerald-500" />
          </motion.div>
        )}

        {/* Active Task Title & Context */}
        <div className="max-w-2xl text-center">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {activeTask.title}
          </h1>
          {activeTask.description && (
            <p className="mt-2 text-sm text-slate-500">{activeTask.description}</p>
          )}
        </div>

        {/* Countdown Ring & Digital Timer */}
        <div className="relative flex flex-col items-center">
          <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
            <svg
              className="h-full w-full -rotate-90"
              viewBox="0 0 240 240"
              aria-hidden="true"
            >
              {/* Track */}
              <circle
                cx="120"
                cy="120"
                r={RING_RADIUS}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="8"
              />
              {/* Progress Arc */}
              <circle
                cx="120"
                cy="120"
                r={RING_RADIUS}
                fill="none"
                stroke={isTimeUp ? '#10B981' : isPaused ? '#F59E0B' : '#4F46E5'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset,stroke] duration-300 ease-linear"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                data-testid="focus-countdown"
                className={`font-[family-name:var(--font-mono)] text-5xl font-bold tracking-tight tabular-nums sm:text-[54px] ${
                  isTimeUp
                    ? 'text-emerald-600'
                    : isPaused
                    ? 'text-amber-600'
                    : 'text-slate-900'
                }`}
              >
                {isTimeUp ? '00:00' : formatted}
              </span>
              <span className="mt-1.5 text-xs font-medium text-slate-500 tabular-nums">
                {formatDuration(activeTask.durationMinutes)} block ·{' '}
                {formatActualSeconds(activeTask.actualTimeSpentSeconds)} logged
              </span>
            </div>
          </div>

          {/* Primary Controls: Pause/Resume, Extend, Complete (FR-09, FR-11) */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {isRunning && (
              <button
                type="button"
                onClick={pauseFocus}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
              >
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </button>
            )}

            {isPaused && (
              <button
                type="button"
                onClick={resumeFocus}
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => extendActiveTimer(5)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
            >
              +5m
            </button>

            <button
              type="button"
              onClick={() => extendActiveTimer(15)}
              className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
            >
              +15m
            </button>

            <button
              type="button"
              onClick={completeFocusTask}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{isTimeUp ? 'Mark Task Done' : 'Complete Early'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Nested Sub-task Checklist Inside Focus Mode */}
        <div className="w-full max-w-xl rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xs sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Task Breakdown Checklist</span>
            <span className="tabular-nums text-indigo-600">
              {progress.hasSubtasks
                ? `${progress.completed}/${progress.total} (${progress.percent}%)`
                : 'No sub-tasks yet'}
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <motion.div
              className={`h-full rounded-full ${
                progress.percent === 100 ? 'bg-emerald-500' : 'bg-indigo-600'
              }`}
              initial={false}
              animate={{ width: `${progress.percent}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            />
          </div>

          {activeTask.subtasks.length > 0 && (
            <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {activeTask.subtasks.map((sub) => (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => toggleSubtask(activeTask.id, sub.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-50"
                  >
                    <span
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition ${
                        sub.isCompleted
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                    <span
                      className={`text-sm transition ${
                        sub.isCompleted
                          ? 'text-slate-400 line-through'
                          : 'font-medium text-slate-700'
                      }`}
                    >
                      {sub.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={handleQuickAddSubtask}
            className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="text"
              value={quickSubtask}
              onChange={(e) => setQuickSubtask(e.target.value)}
              placeholder="Add another step while focusing..."
              className="flex-1 bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none sm:text-sm"
            />
            {quickSubtask.trim() && (
              <button
                type="submit"
                className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-100"
              >
                Add
              </button>
            )}
          </form>
        </div>
      </motion.div>
    </motion.div>
  );
}

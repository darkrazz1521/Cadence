import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  FastForward,
  Headphones,
  Inbox,
  Minimize2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AMBIENT_SOUNDS,
  CYCLE_PRESETS,
  getCategoryStyle,
} from '../../constants/defaults';
import { useNotificationStatus } from '../../hooks/useNotificationStatus';
import {
  setAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
} from '../../services/audioService';
import { useTaskStore } from '../../store/useTaskStore';
import { LinkifiedText } from '../common/LinkifiedText';
import { calculateTaskProgress } from '../../utils/taskUtils';
import {
  formatActualSeconds,
  formatDuration,
  formatTimeDisplay,
  formatTimeRange,
} from '../../utils/timeUtils';

const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function FocusModeOverlay({ timerState }) {
  const { activeSession, activeTask, formatted, progressFraction } = timerState;

  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const soundEnabled = useTaskStore((s) => s.preferences.soundEnabled);
  const ambientSound = useTaskStore((s) => s.preferences.ambientSound || 'off');
  const ambientVolume = useTaskStore((s) =>
    s.preferences.ambientVolume !== undefined ? s.preferences.ambientVolume : 0.45
  );
  const scratchpadNotes = useTaskStore((s) => s.scratchpadNotes);

  const toggleSoundEnabled = useTaskStore((s) => s.toggleSoundEnabled);
  const setAmbientSound = useTaskStore((s) => s.setAmbientSound);
  const setAmbientVolumePref = useTaskStore((s) => s.setAmbientVolumePref);
  const setFocusCyclePreset = useTaskStore((s) => s.setFocusCyclePreset);
  const skipBreakPhase = useTaskStore((s) => s.skipBreakPhase);
  const pauseFocus = useTaskStore((s) => s.pauseFocus);
  const resumeFocus = useTaskStore((s) => s.resumeFocus);
  const extendActiveTimer = useTaskStore((s) => s.extendActiveTimer);
  const completeFocusTask = useTaskStore((s) => s.completeFocusTask);
  const stopFocusSession = useTaskStore((s) => s.stopFocusSession);
  const setFocusOverlayOpen = useTaskStore((s) => s.setFocusOverlayOpen);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const addSubtask = useTaskStore((s) => s.addSubtask);
  const addScratchpadNote = useTaskStore((s) => s.addScratchpadNote);
  const deleteScratchpadNote = useTaskStore((s) => s.deleteScratchpadNote);
  const sendScratchpadToInbox = useTaskStore((s) => s.sendScratchpadToInbox);

  const { isGranted } = useNotificationStatus();
  const [quickSubtask, setQuickSubtask] = useState('');
  const [isScratchpadOpen, setIsScratchpadOpen] = useState(false);
  const [scratchpadInput, setScratchpadInput] = useState('');
  const [sentNotice, setSentNotice] = useState('');
  const [logActualWindow, setLogActualWindow] = useState(true);

  const isOverlayOpen = Boolean(activeSession?.isOverlayOpen && activeTask);
  const isRunning = activeSession?.status === 'running';
  const isPaused = activeSession?.status === 'paused';
  const isTimeUp = activeSession?.status === 'completed_alert';
  const isBreak = activeSession?.phase === 'break';
  const isStopwatch = activeSession?.timerMode === 'stopwatch';

  useEffect(() => {
    setLogActualWindow(true);
  }, [activeTask?.id]);

  // Auto-play/pause ambient soundscapes cleanly with Focus Mode lifecycle
  useEffect(() => {
    if (!isOverlayOpen || !isRunning || isTimeUp || ambientSound === 'off') {
      stopAmbientSound();
      return undefined;
    }
    startAmbientSound(ambientSound, ambientVolume);
    return () => {
      stopAmbientSound();
    };
  }, [isOverlayOpen, isRunning, isTimeUp, ambientSound]);

  useEffect(() => {
    setAmbientVolume(ambientVolume);
  }, [ambientVolume]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
    };
  }, []);

  if (!isOverlayOpen) {
    return null;
  }

  const cyclePreset = activeSession.cyclePreset || 'off';
  const cycleNumber = activeSession.cycleNumber || 1;
  const remainingBudgetMins = Math.ceil((activeSession.remainingFocusBudgetMs || 0) / 60000);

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

  const handleAddScratchpad = (e) => {
    e.preventDefault();
    if (!scratchpadInput.trim()) return;
    addScratchpadNote(scratchpadInput);
    setScratchpadInput('');
  };

  const handleSendLineToInbox = (note) => {
    sendScratchpadToInbox(note.id, activeTask.category || 'Deep Work');
    setSentNotice(`Sent "${note.text}" to Brain Dump Inbox`);
    window.setTimeout(() => setSentNotice(''), 2500);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex w-full max-w-full flex-col overflow-x-hidden overflow-y-auto bg-[#FFF9FB]/96 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label={`Focus Mode for ${activeTask.title}`}
    >
      {/* Calm Breathing Blush-Rose Sanctuary Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`cadence-aurora-slow absolute left-[45%] top-[34%] h-[280px] w-[280px] rounded-full blur-3xl transition-colors duration-1000 sm:h-[540px] sm:w-[540px] ${
            isTimeUp || isBreak
              ? 'bg-emerald-200/45'
              : isPaused
              ? 'bg-amber-200/35'
              : 'bg-rose-200/50'
          }`}
        />
        <div
          className={`cadence-aurora-slow-alt absolute left-[58%] top-[56%] h-[240px] w-[240px] rounded-full blur-3xl transition-colors duration-1000 sm:h-[420px] sm:w-[420px] ${
            isTimeUp || isBreak
              ? 'bg-teal-200/40'
              : isPaused
              ? 'bg-orange-100/40'
              : 'bg-pink-200/45'
          }`}
        />
      </div>

      {/* Top Frosted Focus Header Bar */}
      <div className="relative z-10 flex w-full min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-b border-rose-900/[0.07] bg-white/80 px-4 py-3.5 shadow-[0_1px_2px_rgba(42,24,34,0.03)] backdrop-blur-xl sm:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-2xs ${
              isTimeUp
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-700'
                : isBreak
                ? 'border-teal-200 bg-teal-50/90 text-teal-700'
                : isPaused
                ? 'border-amber-200 bg-amber-50/90 text-amber-700'
                : 'border-rose-200 bg-[#FFF2F6] text-[#BE185D]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isTimeUp
                  ? 'bg-emerald-500'
                  : isBreak
                  ? 'animate-pulse bg-teal-500'
                  : isPaused
                  ? 'bg-amber-500'
                  : 'animate-pulse bg-[#E11D48]'
              }`}
            />
            {isTimeUp
              ? 'Time Block Finished'
              : isBreak
              ? 'Break Time · Recharge'
              : isStopwatch && isPaused
              ? 'Flow Paused'
              : isStopwatch
              ? 'Flow Mode · Open'
              : isPaused
              ? 'Session Paused'
              : cyclePreset !== 'off'
              ? `Focus Round ${cycleNumber}`
              : 'Live Focus Mode'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shadow-2xs ${catStyle.pillBg} ${catStyle.pillText} ${catStyle.pillBorder}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
            {activeTask.category}
          </span>

          {isStopwatch && activeSession.firstStartedAt ? (
            <span
              data-testid="flow-started-at"
              className="inline-flex items-center gap-1 rounded-full border border-rose-200/80 bg-white/90 px-2.5 py-1 font-[family-name:var(--font-mono)] text-[11.5px] font-medium text-[#6E5361] shadow-2xs"
            >
              <Clock className="h-3.5 w-3.5 text-[#E11D48]" />
              <span className="tabular-nums">
                Started at{' '}
                {formatTimeDisplay(
                  new Date(activeSession.firstStartedAt).toISOString(),
                  use12Hour
                )}
              </span>
            </span>
          ) : (
            activeTask.scheduledStart &&
            activeTask.scheduledEnd && (
              <span className="hidden items-center gap-1 font-[family-name:var(--font-mono)] text-[11.5px] font-medium text-[#6E5361] sm:inline-flex">
                <Clock className="h-3.5 w-3.5 text-[#9D7688]" />
                <span className="tabular-nums">
                  {formatTimeRange(activeTask.scheduledStart, activeTask.scheduledEnd, use12Hour)}
                </span>
              </span>
            )
          )}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Collapsible Scratchpad Toggle */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setIsScratchpadOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xs transition ${
              isScratchpadOpen
                ? 'border-rose-300 bg-[#FFF2F6] text-[#BE185D]'
                : 'border-rose-900/[0.08] bg-white text-[#2A1822] hover:bg-[#FFF2F6]'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Scratchpad</span>
            {scratchpadNotes.length > 0 && (
              <span className="rounded-full bg-rose-100 px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px] font-bold text-[#BE185D] tabular-nums">
                {scratchpadNotes.length}
              </span>
            )}
          </motion.button>

          <button
            type="button"
            onClick={toggleSoundEnabled}
            className="flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#2A1822] shadow-2xs transition hover:bg-[#FFF2F6]"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-[#E11D48]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#9D7688]" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFocusOverlayOpen(false)}
            className="flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#2A1822] shadow-2xs transition hover:bg-[#FFF2F6]"
            title="Minimize Focus Mode (timer keeps running)"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Minimize</span>
          </button>

          <button
            type="button"
            onClick={stopFocusSession}
            className="flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#6E5361] shadow-2xs transition hover:border-rose-300 hover:bg-rose-50 hover:text-[#E11D48]"
            title="End timer session without marking task done"
          >
            <Square className="h-3 w-3" />
            <span>End Timer</span>
          </button>
        </div>
      </div>

      {/* Centered Distraction-Free Focus Canvas */}
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex w-full min-w-0 max-w-4xl flex-1 flex-col items-center justify-center gap-6 px-4 py-6 sm:px-8 sm:py-7"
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
                <p className="text-sm font-bold text-emerald-950">Time Block Complete!</p>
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

        {/* Break Phase Guidance Banner */}
        {isBreak && !isTimeUp && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-teal-200/80 bg-white/85 px-4 py-3 shadow-[0_4px_16px_-4px_rgba(13,148,136,0.12)] backdrop-blur-md"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 ring-1 ring-teal-500/15">
                <Coffee className="h-4 w-4" />
              </div>
              <div className="text-xs">
                <p className="font-bold text-teal-950">Short Break in Progress</p>
                <p className="text-teal-700">
                  Step away and stretch. Next focus round starts automatically (
                  {remainingBudgetMins}m left in block).
                </p>
              </div>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={skipBreakPhase}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Skip Break</span>
            </motion.button>
          </motion.div>
        )}

        {/* Active Task Title & Context */}
        <div className="max-w-2xl text-center">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.025em] text-[#2A1822] sm:text-3xl">
            {activeTask.title}
          </h1>
          {activeTask.description && (
            <p className="mt-1.5 text-sm text-[#6E5361]">
              <LinkifiedText text={activeTask.description} />
            </p>
          )}
        </div>

        {/* Countdown Ring Pedestal & Digital Timer */}
        <div className="relative flex flex-col items-center">
          <div
            className={`relative flex h-60 w-60 items-center justify-center rounded-full bg-white/75 ring-1 ring-rose-900/[0.06] backdrop-blur-md transition-shadow duration-700 sm:h-68 sm:w-68 ${
              isTimeUp || isBreak
                ? 'shadow-[0_16px_44px_-10px_rgba(16,185,129,0.2)]'
                : isPaused
                ? 'shadow-[0_16px_44px_-10px_rgba(245,158,11,0.16)]'
                : 'shadow-[0_20px_50px_-10px_rgba(225,29,72,0.2)]'
            }`}
          >
            <svg className="h-[92%] w-[92%] -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
              <circle
                cx="120"
                cy="120"
                r={RING_RADIUS}
                fill="none"
                stroke="#F5E1E8"
                strokeWidth="7.5"
              />
              {isStopwatch ? (
                <>
                  <circle
                    cx="120"
                    cy="120"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={isPaused ? 'rgba(245, 158, 11, 0.22)' : 'rgba(225, 29, 72, 0.14)'}
                    strokeWidth="8.5"
                  />
                  <g className={isRunning ? 'cadence-flow-orbit' : ''}>
                    <circle
                      cx="120"
                      cy="120"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={isPaused ? '#F59E0B' : '#E11D48'}
                      strokeWidth="8.5"
                      strokeLinecap="round"
                      strokeDasharray={`${RING_CIRCUMFERENCE * 0.28} ${RING_CIRCUMFERENCE * 0.72}`}
                      style={{
                        filter: isPaused
                          ? 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.34))'
                          : 'drop-shadow(0 0 8px rgba(225, 29, 72, 0.42))',
                      }}
                    />
                  </g>
                </>
              ) : (
                <circle
                  cx="120"
                  cy="120"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={
                    isTimeUp
                      ? '#10B981'
                      : isBreak
                      ? '#0D9488'
                      : isPaused
                      ? '#F59E0B'
                      : '#E11D48'
                  }
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  style={{
                    filter: isTimeUp
                      ? 'drop-shadow(0 0 6px rgba(16, 185, 129, 0.36))'
                      : isBreak
                      ? 'drop-shadow(0 0 6px rgba(13, 148, 136, 0.34))'
                      : isPaused
                      ? 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.3))'
                      : 'drop-shadow(0 0 8px rgba(225, 29, 72, 0.36))',
                  }}
                  className="transition-[stroke-dashoffset,stroke] duration-300 ease-linear"
                />
              )}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                data-testid="focus-countdown"
                className={`font-[family-name:var(--font-mono)] text-5xl font-bold tracking-tight tabular-nums sm:text-[54px] ${
                  isTimeUp
                    ? 'text-emerald-600'
                    : isBreak
                    ? 'text-teal-700'
                    : isPaused
                    ? 'text-amber-600'
                    : 'text-[#2A1822]'
                }`}
              >
                {isTimeUp ? '00:00' : formatted}
              </span>
              <span className="mt-1.5 font-[family-name:var(--font-mono)] text-[11.5px] font-medium text-[#6E5361] tabular-nums">
                {isStopwatch
                  ? activeTask.actualTimeSpentSeconds > 0
                    ? `Open Flow · Prior ${formatActualSeconds(activeTask.actualTimeSpentSeconds)}`
                    : 'Open Flow · Counting up'
                  : isBreak
                  ? `Break · ${remainingBudgetMins}m focus left`
                  : `${formatDuration(activeTask.durationMinutes)} block · ${formatActualSeconds(
                      activeTask.actualTimeSpentSeconds
                    )}`}
              </span>
            </div>
          </div>

          {/* Primary Controls: Pause/Resume, Extend/Stop, Complete */}
          <div className="mt-6 flex w-full max-w-full flex-wrap items-center justify-center gap-2.5">
            {isRunning && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                whileHover={{ y: -1 }}
                onClick={pauseFocus}
                className="cadence-surface inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-semibold text-[#2A1822] transition hover:bg-white hover:shadow-[var(--cadence-shadow-md)] sm:px-5 sm:py-2.5 sm:text-sm"
              >
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </motion.button>
            )}

            {isPaused && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                whileHover={{ y: -1 }}
                onClick={resumeFocus}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#E11D48] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_18px_-2px_rgba(225,29,72,0.42),inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:bg-[#BE185D] sm:px-6 sm:py-2.5 sm:text-sm"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </motion.button>
            )}

            {!isStopwatch && (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ y: -1 }}
                  onClick={() => extendActiveTimer(5)}
                  className="cadence-surface rounded-2xl px-4 py-2.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48] sm:text-sm"
                >
                  +5m
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ y: -1 }}
                  onClick={() => extendActiveTimer(15)}
                  className="cadence-surface rounded-2xl px-4 py-2.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48] sm:text-sm"
                >
                  +15m
                </motion.button>
              </>
            )}

            {isStopwatch ? (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ y: -1 }}
                  onClick={stopFocusSession}
                  className="cadence-surface inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:bg-white sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  <Square className="h-3.5 w-3.5 fill-current text-[#E11D48]" />
                  <span>Stop & Save Progress</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  whileHover={{ y: -1 }}
                  onClick={() =>
                    completeFocusTask({
                      logActualWindow:
                        !activeTask.scheduledStart && !activeTask.scheduledEnd
                          ? logActualWindow
                          : false,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_14px_-2px_rgba(16,185,129,0.38),inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:bg-emerald-700 sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Finish & Log</span>
                </motion.button>
              </>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                whileHover={{ y: -1 }}
                onClick={completeFocusTask}
                className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-2px_rgba(16,185,129,0.38),inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isTimeUp ? 'Mark Task Done' : 'Complete Early'}</span>
              </motion.button>
            )}
          </div>

          {isStopwatch && !activeTask.scheduledStart && !activeTask.scheduledEnd && (
            <label className="mt-3 inline-flex max-w-full cursor-pointer items-center gap-2 rounded-2xl border border-rose-900/[0.08] bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[#6E5361] shadow-2xs backdrop-blur-md transition hover:border-rose-300 sm:rounded-full">
              <input
                type="checkbox"
                checked={logActualWindow}
                onChange={(e) => setLogActualWindow(e.target.checked)}
                className="h-3.5 w-3.5 shrink-0 rounded accent-[#E11D48]"
              />
              <span>Log actual clock window onto Hourly Timeline on Finish</span>
            </label>
          )}

          {/* Tactile Frosted Soundscape Dock & Spring Cycle Switcher */}
          <div className="mt-5 flex w-full max-w-full flex-wrap items-center justify-center gap-3">
            {/* Recessed Spring Cycle Switcher (Countdown mode only) */}
            {!isStopwatch && (
              <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-2xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1 shadow-[inset_0_1px_1px_rgba(42,24,34,0.03)] sm:rounded-full">
                <span className="flex items-center gap-1 pl-2.5 pr-1.5 text-[11px] font-medium text-[#6E5361]">
                  <Repeat className="h-3 w-3 text-[#E11D48]" />
                  Cycles:
                </span>
                {Object.values(CYCLE_PRESETS).map((preset) => {
                  const active = cyclePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setFocusCyclePreset(preset.id)}
                      title={preset.label}
                      className={`relative rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="focusCyclePill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="cadence-surface absolute inset-0 rounded-full"
                        />
                      )}
                      <span className="relative z-10">{preset.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Frosted Glass Soundscape Dock + Animated Equalizer */}
            <div className="cadence-surface inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl bg-white/85 p-1 backdrop-blur-xl sm:rounded-full">
              <span className="flex items-center gap-1 pl-2.5 pr-1 text-[11px] font-medium text-[#6E5361]">
                <Headphones className="h-3 w-3 text-[#E11D48]" />
                Audio:
              </span>
              {AMBIENT_SOUNDS.map((sound) => {
                const active = ambientSound === sound.id;
                const isSoundActivePlaying = active && sound.id !== 'off' && isRunning && !isTimeUp;

                return (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => setAmbientSound(sound.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#2A1822] text-white shadow-2xs'
                        : 'text-[#6E5361] hover:bg-[#FFF2F6] hover:text-[#2A1822]'
                    }`}
                  >
                    <span>{sound.label}</span>
                    {active && sound.id !== 'off' && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-2.5 items-end gap-[2px]"
                      >
                        <span
                          className={`w-[2px] rounded-full bg-rose-300 ${
                            isSoundActivePlaying ? 'cadence-eq-bar h-2.5' : 'h-1'
                          }`}
                          style={isSoundActivePlaying ? { animationDelay: '0ms' } : undefined}
                        />
                        <span
                          className={`w-[2px] rounded-full bg-pink-200 ${
                            isSoundActivePlaying ? 'cadence-eq-bar h-2.5' : 'h-1.5'
                          }`}
                          style={isSoundActivePlaying ? { animationDelay: '180ms' } : undefined}
                        />
                        <span
                          className={`w-[2px] rounded-full bg-rose-300 ${
                            isSoundActivePlaying ? 'cadence-eq-bar h-2.5' : 'h-1'
                          }`}
                          style={isSoundActivePlaying ? { animationDelay: '340ms' } : undefined}
                        />
                      </span>
                    )}
                  </button>
                );
              })}

              {ambientSound !== 'off' && (
                <label className="flex items-center gap-1.5 pl-1.5 pr-2.5">
                  <span className="sr-only">Ambient sound volume</span>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={ambientVolume}
                    onChange={(e) => setAmbientVolumePref(Number(e.target.value))}
                    className="h-1.5 w-16 cursor-pointer accent-[#E11D48]"
                    title={`Ambient volume: ${Math.round(ambientVolume * 100)}%`}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Frosted Collapsible Distraction Scratchpad Panel */}
        <AnimatePresence initial={false}>
          {isScratchpadOpen && (
            <motion.section
              initial={{ height: 0, opacity: 0, y: -4 }}
              animate={{ height: 'auto', opacity: 1, y: 0 }}
              exit={{ height: 0, opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="cadence-surface w-full max-w-xl overflow-hidden rounded-2xl bg-white/90 backdrop-blur-xl"
              aria-label="Distraction Scratchpad"
            >
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF2F6] text-[#E11D48] ring-1 ring-rose-500/15">
                      <NotebookPen className="h-3.5 w-3.5" />
                    </div>
                    <h2 className="font-[family-name:var(--font-display)] text-xs font-bold text-[#2A1822] sm:text-sm">
                      Distraction Scratchpad
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#9D7688]">
                    Park stray thoughts here, send to Inbox anytime
                  </span>
                </div>

                <AnimatePresence>
                  {sentNotice && (
                    <motion.p
                      initial={{ opacity: 0, y: -3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="mt-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-[11px] font-medium text-emerald-700"
                    >
                      {sentNotice}
                    </motion.p>
                  )}
                </AnimatePresence>

                <form onSubmit={handleAddScratchpad} className="mt-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={scratchpadInput}
                    onChange={(e) => setScratchpadInput(e.target.value)}
                    placeholder="Jot down a thought and press Enter..."
                    className="min-w-0 flex-1 rounded-xl border border-rose-900/[0.09] bg-[#FFF2F6]/60 px-3 py-1.5 text-xs text-[#2A1822] placeholder:text-[#9D7688] transition focus:border-rose-400 focus:bg-white focus:ring-2 focus:ring-rose-500/10 focus:outline-none sm:text-sm"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={!scratchpadInput.trim()}
                    className="rounded-xl bg-[#2A1822] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#E11D48] disabled:bg-rose-100 disabled:text-rose-300"
                  >
                    Jot
                  </motion.button>
                </form>

                {scratchpadNotes.length > 0 && (
                  <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                    <AnimatePresence initial={false}>
                      {scratchpadNotes.map((note) => (
                        <motion.li
                          key={note.id}
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: 12, transition: { duration: 0.14 } }}
                          className="flex items-center justify-between gap-2 rounded-xl border border-rose-900/[0.07] bg-[#FFF2F6]/60 px-3 py-1.5"
                        >
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#2A1822]">
                            {note.text}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleSendLineToInbox(note)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#BE185D] shadow-2xs transition hover:bg-[#FFF2F6]"
                              title="Send to Brain Dump Inbox"
                            >
                              <Inbox className="h-3 w-3" />
                              <span>Send to Inbox</span>
                            </motion.button>
                            <button
                              type="button"
                              onClick={() => deleteScratchpadNote(note.id)}
                              aria-label="Delete scratchpad note"
                              className="rounded-lg p-1 text-[#9D7688] transition hover:bg-rose-50 hover:text-[#E11D48]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Interactive Sub-Task Focus Checklist Card */}
        <div className="cadence-surface w-full max-w-xl rounded-2xl bg-white/90 p-4 backdrop-blur-xl sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6E5361]">
            <span>Task Breakdown Checklist</span>
            <span
              className={`font-[family-name:var(--font-mono)] tabular-nums ${
                progress.percent === 100 ? 'text-emerald-600' : 'text-[#E11D48]'
              }`}
            >
              {progress.hasSubtasks
                ? `${progress.completed}/${progress.total} (${progress.percent}%)`
                : 'No sub-tasks yet'}
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-100/75">
            <motion.div
              className={`relative h-full overflow-hidden rounded-full ${
                progress.percent === 100
                  ? 'cadence-progress-shimmer bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.35)]'
                  : 'bg-[#E11D48]'
              }`}
              initial={false}
              animate={{ width: `${progress.percent}%` }}
              transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            />
          </div>

          {activeTask.subtasks.length > 0 && (
            <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1">
              {activeTask.subtasks.map((sub) => (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => toggleSubtask(activeTask.id, sub.id)}
                    className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-[#FFF2F6]/80"
                  >
                    <motion.span
                      whileTap={{ scale: 0.85 }}
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        sub.isCompleted
                          ? 'border-[#E11D48] bg-[#E11D48] text-white shadow-[0_1px_4px_rgba(225,29,72,0.3)]'
                          : 'border-rose-300/80 bg-white text-transparent group-hover:border-[#E11D48]'
                      }`}
                    >
                      <AnimatePresence initial={false}>
                        {sub.isCompleted && (
                          <motion.span
                            key="focus-sub-check"
                            initial={{ scale: 0, rotate: -15 }}
                            animate={{ scale: 1, rotate: 0 }}
                            exit={{ scale: 0 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.span>
                    <span
                      className={`text-sm transition-colors ${
                        sub.isCompleted
                          ? 'text-[#9D7688] line-through'
                          : 'font-medium text-[#2A1822]'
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
            className="mt-3 flex items-center gap-2 border-t border-rose-100/80 pt-2.5"
          >
            <Plus className="h-3.5 w-3.5 shrink-0 text-[#9D7688]" />
            <input
              type="text"
              value={quickSubtask}
              onChange={(e) => setQuickSubtask(e.target.value)}
              placeholder="Add another step while focusing..."
              className="min-w-0 flex-1 bg-transparent text-xs text-[#2A1822] placeholder:text-[#9D7688] focus:outline-none sm:text-sm"
            />
            {quickSubtask.trim() && (
              <motion.button
                type="submit"
                whileTap={{ scale: 0.95 }}
                className="rounded-lg bg-[#2A1822] px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#E11D48]"
              >
                Add
              </motion.button>
            )}
          </form>
        </div>
      </motion.div>
    </motion.div>
  );
}

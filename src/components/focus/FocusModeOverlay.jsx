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

  const isOverlayOpen = Boolean(activeSession?.isOverlayOpen && activeTask);
  const isRunning = activeSession?.status === 'running';
  const isPaused = activeSession?.status === 'paused';
  const isTimeUp = activeSession?.status === 'completed_alert';
  const isBreak = activeSession?.phase === 'break';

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
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#FAFAFC]/96 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label={`Focus Mode for ${activeTask.title}`}
    >
      {/* Calm Breathing Light-Mode Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`cadence-aurora-slow absolute left-[45%] top-[34%] h-[540px] w-[540px] rounded-full blur-3xl transition-colors duration-1000 ${
            isTimeUp || isBreak
              ? 'bg-emerald-200/45'
              : isPaused
              ? 'bg-amber-200/35'
              : 'bg-indigo-200/40'
          }`}
        />
        <div
          className={`cadence-aurora-slow-alt absolute left-[58%] top-[56%] h-[420px] w-[420px] rounded-full blur-3xl transition-colors duration-1000 ${
            isTimeUp || isBreak
              ? 'bg-teal-200/40'
              : isPaused
              ? 'bg-orange-100/35'
              : 'bg-sky-200/35'
          }`}
        />
      </div>

      {/* Top Frosted Focus Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.07] bg-white/75 px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-xl sm:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-2xs ${
              isTimeUp
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-700'
                : isBreak
                ? 'border-teal-200 bg-teal-50/90 text-teal-700'
                : isPaused
                ? 'border-amber-200 bg-amber-50/90 text-amber-700'
                : 'border-indigo-200 bg-indigo-50/90 text-indigo-700'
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
                  : 'animate-pulse bg-indigo-600'
              }`}
            />
            {isTimeUp
              ? 'Time Block Finished'
              : isBreak
              ? 'Break Time · Recharge'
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

          {activeTask.scheduledStart && activeTask.scheduledEnd && (
            <span className="hidden items-center gap-1 font-[family-name:var(--font-mono)] text-[11.5px] font-medium text-slate-500 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <span className="tabular-nums">
                {formatTimeRange(activeTask.scheduledStart, activeTask.scheduledEnd, use12Hour)}
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Collapsible Scratchpad Toggle */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => setIsScratchpadOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xs transition ${
              isScratchpadOpen
                ? 'border-indigo-300 bg-indigo-50/90 text-indigo-700'
                : 'border-slate-900/[0.08] bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5 text-indigo-600" />
            <span>Scratchpad</span>
            {scratchpadNotes.length > 0 && (
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px] font-bold text-indigo-700 tabular-nums">
                {scratchpadNotes.length}
              </span>
            )}
          </motion.button>

          <button
            type="button"
            onClick={toggleSoundEnabled}
            className="flex items-center gap-1.5 rounded-xl border border-slate-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-2xs transition hover:bg-slate-50"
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
            className="flex items-center gap-1.5 rounded-xl border border-slate-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50"
            title="Minimize Focus Mode (timer keeps running)"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Minimize</span>
          </button>

          <button
            type="button"
            onClick={stopFocusSession}
            className="flex items-center gap-1.5 rounded-xl border border-slate-900/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-slate-500 shadow-2xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            title="End timer session without marking task done"
          >
            <Square className="h-3 w-3" />
            <span>End Timer</span>
          </button>
        </div>
      </div>

      {/* Centered Distraction-Free Focus Canvas */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-6 px-4 py-7 sm:px-8"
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
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.025em] text-slate-900 sm:text-3xl">
            {activeTask.title}
          </h1>
          {activeTask.description && (
            <p className="mt-1.5 text-sm text-slate-500">
              <LinkifiedText text={activeTask.description} />
            </p>
          )}
        </div>

        {/* Countdown Ring Pedestal & Digital Timer */}
        <div className="relative flex flex-col items-center">
          <div
            className={`relative flex h-60 w-60 items-center justify-center rounded-full bg-white/60 ring-1 ring-slate-900/[0.04] backdrop-blur-md transition-shadow duration-700 sm:h-68 sm:w-68 ${
              isTimeUp || isBreak
                ? 'shadow-[0_16px_44px_-10px_rgba(16,185,129,0.2)]'
                : isPaused
                ? 'shadow-[0_16px_44px_-10px_rgba(245,158,11,0.16)]'
                : 'shadow-[0_16px_44px_-10px_rgba(79,70,229,0.16)]'
            }`}
          >
            <svg className="h-[92%] w-[92%] -rotate-90" viewBox="0 0 240 240" aria-hidden="true">
              <circle
                cx="120"
                cy="120"
                r={RING_RADIUS}
                fill="none"
                stroke="#E8ECF4"
                strokeWidth="7.5"
              />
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
                    : '#4F46E5'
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
                    : 'drop-shadow(0 0 6px rgba(79, 70, 229, 0.34))',
                }}
                className="transition-[stroke-dashoffset,stroke] duration-300 ease-linear"
              />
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
                    : 'text-slate-900'
                }`}
              >
                {isTimeUp ? '00:00' : formatted}
              </span>
              <span className="mt-1.5 font-[family-name:var(--font-mono)] text-[11.5px] font-medium text-slate-500 tabular-nums">
                {isBreak
                  ? `Break · ${remainingBudgetMins}m focus left`
                  : `${formatDuration(activeTask.durationMinutes)} block · ${formatActualSeconds(
                      activeTask.actualTimeSpentSeconds
                    )}`}
              </span>
            </div>
          </div>

          {/* Primary Controls: Pause/Resume, Extend, Complete */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {isRunning && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                whileHover={{ y: -1 }}
                onClick={pauseFocus}
                className="cadence-surface inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-white hover:shadow-[var(--cadence-shadow-md)]"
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
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-2px_rgba(79,70,229,0.4),inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:bg-indigo-700"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              whileHover={{ y: -1 }}
              onClick={() => extendActiveTimer(5)}
              className="cadence-surface rounded-2xl px-4 py-2.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:text-indigo-700 sm:text-sm"
            >
              +5m
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              whileHover={{ y: -1 }}
              onClick={() => extendActiveTimer(15)}
              className="cadence-surface rounded-2xl px-4 py-2.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:text-indigo-700 sm:text-sm"
            >
              +15m
            </motion.button>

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
          </div>

          {/* Tactile Frosted Soundscape Dock & Spring Cycle Switcher */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {/* Recessed Spring Cycle Switcher */}
            <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-900/[0.06] bg-slate-100/80 p-1 shadow-[inset_0_1px_1px_rgba(15,23,42,0.03)]">
              <span className="flex items-center gap-1 pl-2.5 pr-1.5 text-[11px] font-medium text-slate-500">
                <Repeat className="h-3 w-3 text-slate-400" />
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
                      active ? 'text-indigo-700' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="focusCyclePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.04]"
                      />
                    )}
                    <span className="relative z-10">{preset.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* Frosted Glass Soundscape Dock + Animated Equalizer */}
            <div className="cadence-surface inline-flex flex-wrap items-center gap-1 rounded-full bg-white/80 p-1 backdrop-blur-xl">
              <span className="flex items-center gap-1 pl-2.5 pr-1 text-[11px] font-medium text-slate-500">
                <Headphones className="h-3 w-3 text-slate-400" />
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
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`}
                  >
                    <span>{sound.label}</span>
                    {active && sound.id !== 'off' && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-2.5 items-end gap-[2px]"
                      >
                        <span
                          className={`w-[2px] rounded-full bg-indigo-300 ${
                            isSoundActivePlaying ? 'cadence-eq-bar h-2.5' : 'h-1'
                          }`}
                          style={isSoundActivePlaying ? { animationDelay: '0ms' } : undefined}
                        />
                        <span
                          className={`w-[2px] rounded-full bg-indigo-200 ${
                            isSoundActivePlaying ? 'cadence-eq-bar h-2.5' : 'h-1.5'
                          }`}
                          style={isSoundActivePlaying ? { animationDelay: '180ms' } : undefined}
                        />
                        <span
                          className={`w-[2px] rounded-full bg-indigo-300 ${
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
                    className="h-1.5 w-16 cursor-pointer accent-indigo-600"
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
              className="cadence-surface w-full max-w-xl overflow-hidden rounded-2xl bg-white/88 backdrop-blur-xl"
              aria-label="Distraction Scratchpad"
            >
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/15">
                      <NotebookPen className="h-3.5 w-3.5" />
                    </div>
                    <h2 className="font-[family-name:var(--font-display)] text-xs font-bold text-slate-900 sm:text-sm">
                      Distraction Scratchpad
                    </h2>
                  </div>
                  <span className="text-[11px] text-slate-400">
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
                    className="min-w-0 flex-1 rounded-xl border border-slate-900/[0.08] bg-slate-50/80 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 focus:outline-none sm:text-sm"
                  />
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={!scratchpadInput.trim()}
                    className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500"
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
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-900/[0.06] bg-slate-50/75 px-3 py-1.5"
                        >
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">
                            {note.text}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => handleSendLineToInbox(note)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200/80 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 shadow-2xs transition hover:bg-indigo-50"
                              title="Send to Brain Dump Inbox"
                            >
                              <Inbox className="h-3 w-3" />
                              <span>Send to Inbox</span>
                            </motion.button>
                            <button
                              type="button"
                              onClick={() => deleteScratchpadNote(note.id)}
                              aria-label="Delete scratchpad note"
                              className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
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
        <div className="cadence-surface w-full max-w-xl rounded-2xl bg-white/88 p-4 backdrop-blur-xl sm:p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Task Breakdown Checklist</span>
            <span
              className={`font-[family-name:var(--font-mono)] tabular-nums ${
                progress.percent === 100 ? 'text-emerald-600' : 'text-indigo-600'
              }`}
            >
              {progress.hasSubtasks
                ? `${progress.completed}/${progress.total} (${progress.percent}%)`
                : 'No sub-tasks yet'}
            </span>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <motion.div
              className={`relative h-full overflow-hidden rounded-full ${
                progress.percent === 100
                  ? 'cadence-progress-shimmer bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.35)]'
                  : 'bg-indigo-600'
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
                    className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-slate-900/[0.03]"
                  >
                    <motion.span
                      whileTap={{ scale: 0.85 }}
                      className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        sub.isCompleted
                          ? 'border-emerald-500 bg-emerald-500 text-white shadow-[0_1px_3px_rgba(16,185,129,0.3)]'
                          : 'border-slate-300 bg-white text-transparent group-hover:border-indigo-400'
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
            className="mt-3 flex items-center gap-2 border-t border-slate-900/[0.06] pt-2.5"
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
              <motion.button
                type="submit"
                whileTap={{ scale: 0.95 }}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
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

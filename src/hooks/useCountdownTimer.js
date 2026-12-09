import { useEffect, useRef, useState } from 'react';
import {
  playCompletionChime,
  playPhaseTransitionChime,
} from '../services/audioService';
import { sendTimerCompleteNotification } from '../services/notificationService';
import { useTaskStore } from '../store/useTaskStore';
import { formatCountdown, formatElapsedTime } from '../utils/timeUtils';

const DEFAULT_TITLE = 'Cadence — Time-Blocking & Task Breakdown';

/**
 * Drift-free timer hook supporting both Countdown (`endTime - Date.now()`) and Open-Ended
 * Stopwatch ("Flow", `accumulatedMsWhenPaused + (Date.now() - startedAt)`) modes.
 */
export function useCountdownTimer() {
  const activeSession = useTaskStore((s) => s.activeSession);
  const tasks = useTaskStore((s) => s.tasks);
  const soundEnabled = useTaskStore((s) => s.preferences.soundEnabled);
  const finishFocusTimer = useTaskStore((s) => s.finishFocusTimer);
  const commitRunningElapsed = useTaskStore((s) => s.commitRunningElapsed);

  const activeTask = activeSession
    ? tasks.find((t) => t.id === activeSession.taskId) || null
    : null;

  const isStopwatch = activeSession?.timerMode === 'stopwatch';

  const computeValueMs = () => {
    if (!activeSession) return 0;
    if (isStopwatch) {
      const baseMs = Math.max(0, activeSession.accumulatedMsWhenPaused || 0);
      if (activeSession.status === 'running' && activeSession.startedAt) {
        return Math.max(0, baseMs + (Date.now() - activeSession.startedAt));
      }
      return baseMs;
    }
    if (activeSession.status === 'running' && activeSession.endTime) {
      return Math.max(0, activeSession.endTime - Date.now());
    }
    if (activeSession.status === 'paused') {
      return Math.max(0, activeSession.remainingMsWhenPaused || 0);
    }
    return 0;
  };

  const [timerMs, setTimerMs] = useState(computeValueMs);
  const transitionFiredKeyRef = useRef(null);

  // Sync timerMs immediately whenever session mode, phase, or timestamps change
  useEffect(() => {
    setTimerMs(computeValueMs());
    if (activeSession?.status === 'running') {
      transitionFiredKeyRef.current = null;
    }
  }, [
    activeSession?.taskId,
    activeSession?.timerMode,
    activeSession?.status,
    activeSession?.phase,
    activeSession?.endTime,
    activeSession?.startedAt,
    activeSession?.accumulatedMsWhenPaused,
    activeSession?.remainingMsWhenPaused,
  ]);

  // Trigger drift-free interval + tab visibility & focus synchronization
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') {
      return undefined;
    }
    if (isStopwatch && !activeSession.startedAt) {
      return undefined;
    }
    if (!isStopwatch && !activeSession.endTime) {
      return undefined;
    }

    const phaseEndKey = !isStopwatch
      ? `${activeSession.taskId}_${activeSession.phase || 'focus'}_${activeSession.endTime}`
      : null;

    const syncTick = () => {
      if (isStopwatch) {
        const baseMs = Math.max(0, activeSession.accumulatedMsWhenPaused || 0);
        const nextElapsed = Math.max(0, baseMs + (Date.now() - activeSession.startedAt));
        setTimerMs(nextElapsed);
        return;
      }

      const nextRemaining = Math.max(0, activeSession.endTime - Date.now());
      setTimerMs(nextRemaining);

      if (nextRemaining <= 0 && transitionFiredKeyRef.current !== phaseEndKey) {
        transitionFiredKeyRef.current = phaseEndKey;
        const result = finishFocusTimer();
        if (!result) return;

        const latestTask = useTaskStore
          .getState()
          .tasks.find((t) => t.id === activeSession.taskId);

        if (result.outcome === 'phase_break') {
          if (soundEnabled) playPhaseTransitionChime('break');
          sendTimerCompleteNotification(
            `Break Time (${result.breakMinutes}m) — ${latestTask?.title || 'Focus'}`,
            null
          );
        } else if (result.outcome === 'phase_focus') {
          if (soundEnabled) playPhaseTransitionChime('focus');
          sendTimerCompleteNotification(
            `Back to Focus (Round ${result.cycleNumber}) — ${latestTask?.title || 'Focus'}`,
            null
          );
        } else if (result.outcome === 'completed_alert') {
          if (soundEnabled) playCompletionChime();
          sendTimerCompleteNotification(
            latestTask?.title || 'Focus Block',
            latestTask?.durationMinutes
          );
        }
      }
    };

    // Immediate evaluation handles expired timers/phases or stopwatch sessions restored on reload
    syncTick();

    const tickInterval = window.setInterval(syncTick, 250);
    const persistInterval = window.setInterval(() => {
      commitRunningElapsed();
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncTick();
      }
    };

    const handleBeforeUnload = () => {
      commitRunningElapsed();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(tickInterval);
      window.clearInterval(persistInterval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [
    isStopwatch,
    activeSession?.taskId,
    activeSession?.timerMode,
    activeSession?.status,
    activeSession?.phase,
    activeSession?.endTime,
    activeSession?.startedAt,
    activeSession?.accumulatedMsWhenPaused,
    soundEnabled,
    finishFocusTimer,
    commitRunningElapsed,
  ]);

  const displayTime = isStopwatch ? formatElapsedTime(timerMs) : formatCountdown(timerMs);
  const totalDurationMs = Math.max(1, activeSession?.totalDurationMs || 1);
  const progressFraction = activeSession
    ? isStopwatch
      ? 1
      : Math.min(1, Math.max(0, 1 - timerMs / totalDurationMs))
    : 0;

  // Reflect live countdown or stopwatch flow time & phase in browser tab title
  useEffect(() => {
    if (!activeSession || !activeTask) {
      document.title = DEFAULT_TITLE;
      return;
    }
    const isBreak = activeSession.phase === 'break';
    if (activeSession.status === 'running') {
      document.title = isBreak
        ? `Break ${displayTime.formatted} · ${activeTask.title} — Cadence`
        : `${displayTime.formatted} · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'paused') {
      document.title = `Paused (${displayTime.formatted}) · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'completed_alert') {
      document.title = `Time's Up! · ${activeTask.title} — Cadence`;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [activeSession?.status, activeSession?.phase, activeTask?.title, displayTime.formatted]);

  return {
    activeSession,
    activeTask,
    timerMode: isStopwatch ? 'stopwatch' : 'countdown',
    remainingMs: isStopwatch ? 0 : timerMs,
    elapsedMs: isStopwatch ? timerMs : 0,
    formatted: displayTime.formatted,
    totalSecondsRemaining: isStopwatch ? 0 : displayTime.totalSeconds,
    elapsedSeconds: isStopwatch ? displayTime.totalSeconds : 0,
    progressFraction,
  };
}

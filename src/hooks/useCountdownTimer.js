import { useEffect, useRef, useState } from 'react';
import {
  playCompletionChime,
  playPhaseTransitionChime,
} from '../services/audioService';
import { sendTimerCompleteNotification } from '../services/notificationService';
import { useTaskStore } from '../store/useTaskStore';
import { formatCountdown } from '../utils/timeUtils';

const DEFAULT_TITLE = 'Cadence — Time-Blocking & Task Breakdown';

/**
 * Drift-free countdown hook backed by timestamp math: `endTime - Date.now()` (FR-12).
 * Supports continuous blocks and optional Auto Break Cycles (Phase 6) with zero drift across tabs.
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

  const computeRemaining = () => {
    if (!activeSession) return 0;
    if (activeSession.status === 'running' && activeSession.endTime) {
      return Math.max(0, activeSession.endTime - Date.now());
    }
    if (activeSession.status === 'paused') {
      return Math.max(0, activeSession.remainingMsWhenPaused || 0);
    }
    return 0;
  };

  const [remainingMs, setRemainingMs] = useState(computeRemaining);
  const transitionFiredKeyRef = useRef(null);

  // Sync remainingMs immediately whenever activeSession phase/endTime changes
  useEffect(() => {
    setRemainingMs(computeRemaining());
    if (activeSession?.status === 'running') {
      transitionFiredKeyRef.current = null;
    }
  }, [
    activeSession?.taskId,
    activeSession?.status,
    activeSession?.phase,
    activeSession?.endTime,
    activeSession?.remainingMsWhenPaused,
  ]);

  // Trigger drift-free interval + tab visibility & focus synchronization
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running' || !activeSession.endTime) {
      return undefined;
    }

    const phaseEndKey = `${activeSession.taskId}_${activeSession.phase || 'focus'}_${activeSession.endTime}`;

    const syncTick = () => {
      const nextRemaining = Math.max(0, activeSession.endTime - Date.now());
      setRemainingMs(nextRemaining);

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

    // Immediate evaluation handles expired timers/phases restored on reload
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
    activeSession?.taskId,
    activeSession?.status,
    activeSession?.phase,
    activeSession?.endTime,
    soundEnabled,
    finishFocusTimer,
    commitRunningElapsed,
  ]);

  const countdown = formatCountdown(remainingMs);
  const totalDurationMs = Math.max(1, activeSession?.totalDurationMs || 1);
  const progressFraction = activeSession
    ? Math.min(1, Math.max(0, 1 - remainingMs / totalDurationMs))
    : 0;

  // Reflect live countdown & phase in browser tab title
  useEffect(() => {
    if (!activeSession || !activeTask) {
      document.title = DEFAULT_TITLE;
      return;
    }
    const isBreak = activeSession.phase === 'break';
    if (activeSession.status === 'running') {
      document.title = isBreak
        ? `Break ${countdown.formatted} · ${activeTask.title} — Cadence`
        : `${countdown.formatted} · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'paused') {
      document.title = `Paused (${countdown.formatted}) · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'completed_alert') {
      document.title = `Time's Up! · ${activeTask.title} — Cadence`;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [activeSession?.status, activeSession?.phase, activeTask?.title, countdown.formatted]);

  return {
    activeSession,
    activeTask,
    remainingMs,
    formatted: countdown.formatted,
    totalSecondsRemaining: countdown.totalSeconds,
    progressFraction,
  };
}

import { useEffect, useRef, useState } from 'react';
import { playCompletionChime } from '../services/audioService';
import { sendTimerCompleteNotification } from '../services/notificationService';
import { useTaskStore } from '../store/useTaskStore';
import { formatCountdown } from '../utils/timeUtils';

const DEFAULT_TITLE = 'Cadence — Time-Blocking & Task Breakdown';

/**
 * Drift-free countdown hook backed by timestamp math: `endTime - Date.now()` (FR-12).
 * Handles background tab throttling via visibilitychange / window focus sync,
 * periodic elapsed persistence (FR-13), tab title countdown, and completion alerts (FR-15).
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
  const completedFiredRef = useRef(false);

  // Sync remainingMs immediately whenever activeSession changes
  useEffect(() => {
    setRemainingMs(computeRemaining());
    if (activeSession?.status === 'running') {
      completedFiredRef.current = false;
    }
  }, [
    activeSession?.taskId,
    activeSession?.status,
    activeSession?.endTime,
    activeSession?.remainingMsWhenPaused,
  ]);

  // Trigger drift-free interval + tab visibility & focus synchronization
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running' || !activeSession.endTime) {
      return undefined;
    }

    const syncTick = () => {
      const nextRemaining = Math.max(0, activeSession.endTime - Date.now());
      setRemainingMs(nextRemaining);

      if (nextRemaining <= 0 && !completedFiredRef.current) {
        completedFiredRef.current = true;
        const transitioned = finishFocusTimer();
        if (transitioned) {
          const latestTask = useTaskStore
            .getState()
            .tasks.find((t) => t.id === activeSession.taskId);
          if (soundEnabled) {
            playCompletionChime();
          }
          sendTimerCompleteNotification(
            latestTask?.title || 'Focus Block',
            latestTask?.durationMinutes
          );
        }
      }
    };

    // Immediate evaluation handles expired timers restored on reload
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

  // Reflect live countdown in browser tab title during running/paused sessions
  useEffect(() => {
    if (!activeSession || !activeTask) {
      document.title = DEFAULT_TITLE;
      return;
    }
    if (activeSession.status === 'running') {
      document.title = `${countdown.formatted} · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'paused') {
      document.title = `Paused (${countdown.formatted}) · ${activeTask.title} — Cadence`;
    } else if (activeSession.status === 'completed_alert') {
      document.title = `Time's Up! · ${activeTask.title} — Cadence`;
    }
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [activeSession?.status, activeTask?.title, countdown.formatted]);

  return {
    activeSession,
    activeTask,
    remainingMs,
    formatted: countdown.formatted,
    totalSecondsRemaining: countdown.totalSeconds,
    progressFraction,
  };
}

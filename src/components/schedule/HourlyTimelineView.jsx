import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { downloadDailyIcs } from '../../utils/calendarExportUtils';
import { calculateTaskProgress, getPriorityMeta } from '../../utils/taskUtils';
import { BrainDumpPanel } from '../inbox/BrainDumpPanel';
import { WeeklyGridView } from './WeeklyGridView';
import {
  combineDateAndTimeToIso,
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
const SNAP_MINUTES = 15;

function snapToIncrement(mins, increment = SNAP_MINUTES) {
  return Math.round(mins / increment) * increment;
}

export function HourlyTimelineView({ onEditTask, onScheduleAtSlot }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const tasks = useTaskStore((s) => s.tasks);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const timelineMode = useTaskStore((s) => s.timelineMode);
  const setTimelineMode = useTaskStore((s) => s.setTimelineMode);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const activeSession = useTaskStore((s) => s.activeSession);
  const pendingInboxAssignId = useTaskStore((s) => s.pendingInboxAssignId);
  const setPendingInboxAssignId = useTaskStore((s) => s.setPendingInboxAssignId);
  const scheduleInboxItem = useTaskStore((s) => s.scheduleInboxItem);
  const updateTask = useTaskStore((s) => s.updateTask);
  const startFocus = useTaskStore((s) => s.startFocus);
  const setAutoPlanOpen = useTaskStore((s) => s.setAutoPlanOpen);
  const googleCalendarStatus = useTaskStore((s) => s.googleCalendarStatus);
  const externalBusyEvents = useTaskStore((s) => s.externalBusyEvents);
  const connectGoogleCalendar = useTaskStore((s) => s.connectGoogleCalendar);
  const disconnectGoogleCalendar = useTaskStore((s) => s.disconnectGoogleCalendar);
  const loadExternalEvents = useTaskStore((s) => s.loadExternalEvents);

  const [now, setNow] = useState(() => new Date());
  const [dragOverHour, setDragOverHour] = useState(null);
  const [gcalNotice, setGcalNotice] = useState(null);
  const [activeInteraction, setActiveInteraction] = useState(null);
  const interactionRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated && googleCalendarStatus?.connected && timelineMode === 'day') {
      loadExternalEvents({ dateKey: selectedDate });
    }
  }, [isAuthenticated, googleCalendarStatus?.connected, selectedDate, timelineMode, loadExternalEvents]);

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
    (sum, t) => sum + (t.timerMode === 'stopwatch' ? 0 : Number(t.durationMinutes) || 0),
    0
  );
  const overlapCount = positionedBlocks.filter((b) => b.hasOverlap).length;

  // Google Calendar read-only busy intervals on selectedDate
  const dayBusyBlocks = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dayStartMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    const dayEndMs = dayStartMs + 24 * 60 * 60 * 1000;

    return (externalBusyEvents || [])
      .map((evt) => {
        const sMs = new Date(evt.start).getTime();
        const eMs = new Date(evt.end).getTime();
        if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= dayStartMs || sMs >= dayEndMs) {
          return null;
        }
        const sMins = Math.max(gridStartMins, Math.floor((Math.max(dayStartMs, sMs) - dayStartMs) / 60000));
        const eMins = Math.min(gridEndHour * 60, Math.ceil((Math.min(dayEndMs, eMs) - dayStartMs) / 60000));
        if (eMins <= sMins) return null;
        return {
          ...evt,
          startMins: sMins,
          endMins: eMins,
        };
      })
      .filter(Boolean);
  }, [externalBusyEvents, selectedDate, gridStartMins, gridEndHour]);

  // Direct Manipulation: 15-min drag-to-reschedule & bottom-edge resize
  const beginBlockInteraction = (e, mode, task, origStartMins, origEndMins) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();

    const maxGridMins = gridEndHour * 60 - 1;
    const initial = {
      mode,
      taskId: task.id,
      startClientY: e.clientY,
      origStartMins,
      origEndMins,
      currentStartMins: origStartMins,
      currentEndMins: origEndMins,
      hasMoved: false,
      maxGridMins,
    };

    interactionRef.current = initial;
    setActiveInteraction(initial);

    const handlePointerMove = (moveEvt) => {
      const cur = interactionRef.current;
      if (!cur) return;
      const deltaY = moveEvt.clientY - cur.startClientY;
      if (!cur.hasMoved && Math.abs(deltaY) < 4) return;

      const deltaMins = (deltaY / HOUR_HEIGHT_PX) * 60;
      let nextStart = cur.origStartMins;
      let nextEnd = cur.origEndMins;
      const origDuration = Math.max(SNAP_MINUTES, cur.origEndMins - cur.origStartMins);

      if (cur.mode === 'move') {
        const maxStart = Math.max(gridStartMins, cur.maxGridMins - origDuration);
        nextStart = Math.max(
          gridStartMins,
          Math.min(maxStart, snapToIncrement(cur.origStartMins + deltaMins))
        );
        nextEnd = Math.min(cur.maxGridMins, nextStart + origDuration);
      } else {
        nextEnd = Math.max(
          cur.origStartMins + SNAP_MINUTES,
          Math.min(cur.maxGridMins, snapToIncrement(cur.origEndMins + deltaMins))
        );
      }

      const nextState = {
        ...cur,
        hasMoved: true,
        currentStartMins: nextStart,
        currentEndMins: nextEnd,
      };
      interactionRef.current = nextState;
      setActiveInteraction(nextState);
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);

      const final = interactionRef.current;
      interactionRef.current = null;
      setActiveInteraction(null);

      if (
        final &&
        final.hasMoved &&
        (final.currentStartMins !== final.origStartMins ||
          final.currentEndMins !== final.origEndMins)
      ) {
        const startHHMM = minutesToHHMM(final.currentStartMins);
        const endHHMM = minutesToHHMM(final.currentEndMins);
        const durationMinutes = Math.max(15, final.currentEndMins - final.currentStartMins);
        updateTask(final.taskId, {
          dateKey: selectedDate,
          scheduledStart: combineDateAndTimeToIso(selectedDate, startHHMM),
          scheduledEnd: combineDateAndTimeToIso(selectedDate, endHHMM),
          durationMinutes,
        });
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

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
      <div className="cadence-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4.5 w-4.5 text-[#E11D48]" />
            <h2 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822] sm:text-base">
              Hourly Daily Timeline
            </h2>
          </div>

          <span className="rounded-full bg-[#FFF2F6] px-2.5 py-0.5 text-xs font-semibold text-[#E11D48] tabular-nums">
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Day | Week Toggle */}
          <div
            role="tablist"
            aria-label="Timeline granularity"
            className="inline-flex items-center gap-0.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1"
          >
            {[
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
            ].map((mode) => {
              const isActive = timelineMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTimelineMode(mode.id)}
                  className={`relative rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    isActive ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="timelineModePill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="cadence-surface absolute inset-0 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{mode.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoPlanOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-[#FFF2F6] px-3 py-1.5 text-xs font-semibold text-[#BE185D] transition hover:bg-rose-100"
          >
            <Wand2 className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Auto-Plan My Day</span>
          </button>

          {/* Google Calendar Integration Status Pill */}
          {isAuthenticated ? (
            googleCalendarStatus?.configured ? (
              googleCalendarStatus.connected ? (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                  <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="max-w-[140px] truncate">
                    GCal: {googleCalendarStatus.email || 'Connected'}
                  </span>
                  <button
                    type="button"
                    onClick={disconnectGoogleCalendar}
                    className="ml-1 rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#6E5361] hover:text-[#E11D48]"
                  >
                    Disconnect
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await connectGoogleCalendar();
                    if (!res?.ok && res?.error) setGcalNotice(res.error);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:border-rose-300 hover:text-[#E11D48]"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#E11D48]" />
                  <span>Connect Google Calendar</span>
                </button>
              )
            ) : (
              <span
                title="Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET & GOOGLE_REDIRECT_URI in server/.env to enable read-only Busy blocks"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 px-2.5 py-1 text-[11px] font-medium text-[#6E5361]"
              >
                <Calendar className="h-3 w-3 text-[#9D7688]" />
                <span>Configure Google Calendar in .env</span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 px-2.5 py-1 text-[11px] font-medium text-[#6E5361]"
            >
              <Calendar className="h-3 w-3 text-[#9D7688]" />
              <span>GCal: Sign in to connect</span>
            </span>
          )}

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
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.1] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] shadow-2xs transition hover:border-rose-300 hover:bg-[#FFF2F6] hover:text-[#E11D48] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Export Day (.ics)</span>
          </button>
        </div>
      </div>

      {gcalNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          <span>{gcalNotice}</span>
          <button type="button" onClick={() => setGcalNotice(null)} aria-label="Dismiss notice">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {timelineMode === 'week' ? (
          <motion.div
            key="week-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <WeeklyGridView onEditTask={onEditTask} onScheduleAtSlot={onScheduleAtSlot} />
          </motion.div>
        ) : (
          <motion.div
            key="day-view"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >

      {/* Active Pick-Slot Banner for Inbox Assignment */}
      {pendingInboxTask && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-[#FFF2F6] px-4 py-2.5 text-xs text-[#2A1822]">
          <span>
            Select any hour row below to schedule{' '}
            <strong>&ldquo;{pendingInboxTask.title}&rdquo;</strong> (
            {pendingInboxTask.timerMode === 'stopwatch'
              ? 'Flow'
              : formatDuration(pendingInboxTask.durationMinutes)}
            ).
          </span>
          <button
            type="button"
            onClick={() => setPendingInboxAssignId(null)}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#E11D48] hover:bg-rose-50"
          >
            <X className="h-3 w-3" />
            Cancel
          </button>
        </div>
      )}

      {/* Main Proportional Hourly Grid + Flexible Queue */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="cadence-surface overflow-hidden rounded-2xl">
          <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
            {/* Left Hour Axis */}
            <div className="relative w-[70px] shrink-0 border-r border-rose-100/80 bg-[#FFF2F6]/45 sm:w-20">
              {hoursList.map((hour) => (
                <div
                  key={hour}
                  style={{ height: `${HOUR_HEIGHT_PX}px` }}
                  className="relative pr-2.5 pt-1 text-right"
                >
                  <span className="font-[family-name:var(--font-mono)] text-[11px] font-medium text-[#9D7688] tabular-nums">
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
                  <span className="whitespace-nowrap rounded-full bg-[#E11D48] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[9.5px] font-semibold text-white shadow-2xs tabular-nums sm:text-[10px]">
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
                    className={`group relative block w-full border-b border-rose-100/75 text-left transition ${
                      isDragHovered
                        ? 'bg-rose-100/70 ring-1 ring-inset ring-rose-300'
                        : pendingInboxTask
                        ? 'hover:bg-rose-100/50'
                        : 'hover:bg-rose-50/40'
                    }`}
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-rose-100/60" />
                    <span className="pointer-events-none absolute right-3 top-2 hidden items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-[#E11D48] shadow-2xs group-hover:inline-flex">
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
                      className="absolute right-3 z-10 inline-flex items-center gap-1 rounded-full border border-dashed border-rose-200 bg-white/85 px-2.5 py-0.5 text-[10px] font-medium text-[#6E5361] backdrop-blur-xs transition hover:border-rose-300 hover:bg-[#FFF2F6] hover:text-[#E11D48]"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[#E11D48]" />
                      <span>
                        {formatDuration(gap.durationMinutes)} open (
                        {formatTimeDisplay(previewIso, use12Hour)})
                      </span>
                    </button>
                  );
                })}

              {/* Google Calendar Read-Only Busy Blocks */}
              {dayBusyBlocks.map((evt) => {
                const topPx = ((evt.startMins - gridStartMins) / 60) * HOUR_HEIGHT_PX + 2;
                const heightPx = Math.max(
                  26,
                  ((evt.endMins - evt.startMins) / 60) * HOUR_HEIGHT_PX - 4
                );
                return (
                  <div
                    key={evt.id}
                    aria-readonly="true"
                    style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                    className="cadence-busy-stripe pointer-events-none absolute left-1.5 right-1.5 z-10 flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-rose-300/60 px-3 py-1 text-xs text-[#6E5361] backdrop-blur-[1px]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5 font-semibold">
                      <Lock className="h-3 w-3 shrink-0 text-[#9D7688]" />
                      <span className="truncate">{evt.summary}</span>
                    </div>
                    <span className="shrink-0 text-[10px] text-[#6E5361] tabular-nums">
                      {formatTimeRange(evt.start, evt.end, use12Hour)}
                    </span>
                  </div>
                );
              })}

              {/* Proportional Scheduled Blocks (Drag-to-Reschedule + Bottom-Edge Resize) */}
              {positionedBlocks.map((item) => {
                const { task, colIndex, totalCols, hasOverlap } = item;
                const isDraggingThis = activeInteraction?.taskId === task.id;
                const startMins = isDraggingThis
                  ? activeInteraction.currentStartMins
                  : item.startMins;
                const endMins = isDraggingThis ? activeInteraction.currentEndMins : item.endMins;

                const topPx = ((startMins - gridStartMins) / 60) * HOUR_HEIGHT_PX + 2;
                const heightPx = Math.max(
                  26,
                  ((endMins - startMins) / 60) * HOUR_HEIGHT_PX - 4
                );
                const widthPct = 100 / totalCols;
                const leftPct = colIndex * widthPct;

                const catStyle = getCategoryStyle(task.category);
                const priMeta = getPriorityMeta(task.priority);
                const progress = calculateTaskProgress(task);
                const isCompleted = task.status === 'completed';
                const isFocused = activeSession?.taskId === task.id;
                const isCompact = heightPx < 54;

                const previewStartIso = isDraggingThis
                  ? combineDateAndTimeToIso(selectedDate, minutesToHHMM(startMins))
                  : task.scheduledStart;
                const previewEndIso = isDraggingThis
                  ? combineDateAndTimeToIso(selectedDate, minutesToHHMM(endMins))
                  : task.scheduledEnd;
                const previewDuration = isDraggingThis
                  ? Math.max(15, endMins - startMins)
                  : task.durationMinutes;

                return (
                  <motion.div
                    key={task.id}
                    data-timeline-block={task.id}
                    layout={!isDraggingThis ? 'position' : false}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    onPointerDown={(e) =>
                      beginBlockInteraction(e, 'move', task, item.startMins, item.endMins)
                    }
                    style={{
                      top: `${topPx}px`,
                      height: `${heightPx}px`,
                      left: `calc(${leftPct}% + 6px)`,
                      width: `calc(${widthPct}% - 12px)`,
                    }}
                    className={`group absolute flex select-none flex-col justify-between overflow-hidden rounded-xl px-3 py-1.5 touch-none ${
                      isDraggingThis
                        ? 'z-30 cursor-grabbing border border-[#E11D48] bg-white/95 shadow-xl ring-2 ring-rose-500/30'
                        : isFocused
                        ? 'z-20 cursor-grab border border-rose-400 bg-[#FFF2F6]/95 shadow-sm ring-2 ring-rose-500/15 transition-all duration-150 hover:-translate-y-px hover:shadow-md'
                        : hasOverlap
                        ? 'z-20 cursor-grab border border-amber-300 bg-amber-50/90 shadow-xs transition-all duration-150 hover:-translate-y-px hover:shadow-md'
                        : isCompleted
                        ? 'z-20 cursor-grab border border-emerald-200/80 bg-emerald-50/75 opacity-85 transition-all duration-150 hover:opacity-100'
                        : 'cadence-surface z-20 cursor-grab transition-all duration-150 hover:-translate-y-px hover:border-rose-300/80 hover:shadow-md'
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
                          {task.priority === 'p1' && (
                            <span
                              className={`shrink-0 rounded border px-1 py-0.2 text-[9px] font-bold ${priMeta.badgeClass}`}
                            >
                              P1
                            </span>
                          )}
                          <p
                            className={`truncate text-xs font-semibold sm:text-[13px] ${
                              isCompleted ? 'text-[#9D7688] line-through' : 'text-[#2A1822]'
                            }`}
                          >
                            {task.title}
                          </p>
                          {hasOverlap && !isDraggingThis && (
                            <AlertTriangle
                              className="h-3.5 w-3.5 shrink-0 text-amber-600"
                              title="Overlapping time block"
                            />
                          )}
                        </div>

                        {(!isCompact || isDraggingThis) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6E5361] tabular-nums">
                            <span className={isDraggingThis ? 'font-semibold text-[#BE185D]' : ''}>
                              {formatTimeRange(previewStartIso, previewEndIso, use12Hour)}
                            </span>
                            <span className="font-semibold text-[#E11D48]">
                              {task.timerMode === 'stopwatch' && !isDraggingThis
                                ? `Flow${
                                    task.actualTimeSpentSeconds > 0
                                      ? ` · ${Math.max(1, Math.round(task.actualTimeSpentSeconds / 60))}m`
                                      : ''
                                  }`
                                : formatDuration(previewDuration)}
                            </span>
                            {progress.hasSubtasks && !isDraggingThis && (
                              <span>
                                · {progress.completed}/{progress.total} steps
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div
                        className="flex shrink-0 items-center gap-1"
                        onPointerDown={(e) => e.stopPropagation()}
                      >
                        {isDraggingThis ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E11D48] px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs tabular-nums">
                            {formatTimeRange(previewStartIso, previewEndIso, use12Hour)} ·{' '}
                            {formatDuration(previewDuration)}
                          </span>
                        ) : isCompleted ? (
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
                            className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2A1822] text-white transition hover:bg-[#E11D48]"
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
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {heightPx >= 76 && progress.hasSubtasks && (
                      <div className="mt-1 pl-1.5">
                        <div className="h-1 w-full overflow-hidden rounded-full bg-rose-100/75">
                          <div
                            className={`h-full rounded-full ${
                              progress.percent === 100 ? 'bg-emerald-500' : catStyle.bar
                            }`}
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Bottom-Edge 15-Minute Resize Handle */}
                    <div
                      role="separator"
                      aria-label={`Resize duration of ${task.title}`}
                      data-resize-handle={task.id}
                      onPointerDown={(e) =>
                        beginBlockInteraction(e, 'resize', task, item.startMins, item.endMins)
                      }
                      title="Drag bottom edge to resize duration (15m steps)"
                      className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-center justify-center bg-transparent transition hover:bg-rose-50/70"
                    >
                      <span className="h-0.5 w-8 rounded-full bg-rose-200/80 transition group-hover:bg-[#E11D48]" />
                    </div>
                  </motion.div>
                );
              })}

              {/* Current Time Indicator Line */}
              {showNowLine && (
                <div
                  style={{ top: `${nowTopPx}px` }}
                  className="pointer-events-none absolute inset-x-0 z-10 flex -translate-y-1/2 items-center"
                >
                  <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-[#E11D48] ring-2 ring-white shadow-[0_0_8px_rgba(225,29,72,0.55)]" />
                  <div className="h-[1.5px] flex-1 bg-gradient-to-r from-[#E11D48] via-rose-500/75 to-rose-400/20" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Side Brain Dump Inbox, Unscheduled Queue & Legend */}
        <div className="space-y-4">
          <BrainDumpPanel variant="inline" />

          <div className="cadence-surface rounded-2xl p-4">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
              Timeline Legend
            </h3>
            <div className="mt-3 space-y-2 text-xs text-[#6E5361]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E11D48]" />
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
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span>Current Time Line</span>
              </div>
            </div>
          </div>

          <div className="cadence-surface rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
                Unscheduled Queue
              </h3>
              <span className="rounded-full bg-[#FFF2F6] px-2 py-0.5 text-[11px] font-semibold text-[#E11D48] tabular-nums">
                {flexibleTasks.length}
              </span>
            </div>

            {flexibleTasks.length === 0 ? (
              <p className="mt-3 text-xs text-[#9D7688]">
                All blocks for this day have explicit Start and End times.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {flexibleTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/55 p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-[#2A1822]">
                        {task.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6E5361] tabular-nums">
                        <Clock className="h-3 w-3" />
                        <span>
                          {task.timerMode === 'stopwatch'
                            ? 'Flow / Open · Assign slot'
                            : `${formatDuration(task.durationMinutes)} · Assign slot`}
                        </span>
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => startFocus(task.id)}
                      aria-label={`Start focus for ${task.title}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#2A1822] text-white transition hover:bg-[#E11D48]"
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

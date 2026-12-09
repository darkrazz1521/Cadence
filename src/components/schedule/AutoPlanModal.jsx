import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Inbox,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { planDayTasks } from '../../utils/autoPlannerUtils';
import { getEnergyMeta, getPriorityMeta } from '../../utils/taskUtils';
import { formatDateHeading, formatDuration, formatTimeRange } from '../../utils/timeUtils';

export function AutoPlanModal() {
  const tasks = useTaskStore((s) => s.tasks);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const externalBusyEvents = useTaskStore((s) => s.externalBusyEvents);
  const setAutoPlanOpen = useTaskStore((s) => s.setAutoPlanOpen);
  const commitAutoPlanProposals = useTaskStore((s) => s.commitAutoPlanProposals);

  const [startHour, setStartHour] = useState(8);
  const [endHour, setEndHour] = useState(22);
  const [respectCurrentTime, setRespectCurrentTime] = useState(true);
  const [selectedInboxIds, setSelectedInboxIds] = useState(() =>
    inboxTasks.slice(0, 3).map((t) => t.id)
  );

  const closeModal = () => setAutoPlanOpen(false);

  const dateTasks = useMemo(
    () => tasks.filter((t) => !t.isInbox && t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const scheduledTasks = useMemo(
    () => dateTasks.filter((t) => t.scheduledStart && t.scheduledEnd),
    [dateTasks]
  );

  const flexibleTasks = useMemo(
    () =>
      dateTasks.filter(
        (t) =>
          (!t.scheduledStart || !t.scheduledEnd) &&
          t.status !== 'completed' &&
          t.timerMode !== 'stopwatch'
      ),
    [dateTasks]
  );

  const chosenInboxTasks = useMemo(
    () => inboxTasks.filter((t) => selectedInboxIds.includes(t.id)),
    [inboxTasks, selectedInboxIds]
  );

  const plan = useMemo(
    () =>
      planDayTasks({
        selectedDate,
        flexibleTasks,
        selectedInboxTasks: chosenInboxTasks,
        scheduledTasks,
        busyEvents: externalBusyEvents,
        startHour,
        endHour,
        respectCurrentTime,
      }),
    [
      selectedDate,
      flexibleTasks,
      chosenInboxTasks,
      scheduledTasks,
      externalBusyEvents,
      startHour,
      endHour,
      respectCurrentTime,
    ]
  );

  const toggleInboxPick = (id) => {
    setSelectedInboxIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    if (plan.proposals.length === 0) return;
    commitAutoPlanProposals(plan.proposals);
    closeModal();
  };

  const heading = formatDateHeading(selectedDate);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1822]/20 p-4 backdrop-blur-sm"
      onClick={closeModal}
      role="dialog"
      aria-modal="true"
      aria-label="Auto-Plan My Day"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-rose-100/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48]">
              <Wand2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                Auto-Plan My Day
              </h2>
              <p className="text-xs text-[#6E5361]">
                Slots {heading.relative} ({heading.full}) tasks by Priority &amp; Energy around booked
                blocks
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeModal}
            aria-label="Close Auto-Plan modal"
            className="rounded-lg p-1.5 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Planning Horizon Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-medium text-[#6E5361]">
                <span>Window:</span>
                <select
                  value={startHour}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setStartHour(nextStart);
                    if (endHour <= nextStart) setEndHour(Math.min(23, nextStart + 2));
                  }}
                  className="rounded-lg border border-rose-900/[0.1] bg-white px-2 py-1 font-semibold text-[#2A1822] outline-none"
                >
                  {[6, 7, 8, 9, 10, 12, 14].map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
                <span>to</span>
                <select
                  value={endHour}
                  onChange={(e) => setEndHour(Number(e.target.value))}
                  className="rounded-lg border border-rose-900/[0.1] bg-white px-2 py-1 font-semibold text-[#2A1822] outline-none"
                >
                  {[17, 18, 19, 20, 21, 22, 23].filter((h) => h > startHour).map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#6E5361]">
                <input
                  type="checkbox"
                  checked={respectCurrentTime}
                  onChange={(e) => setRespectCurrentTime(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-rose-300 text-[#E11D48] focus:ring-rose-500"
                />
                <span>Start from now</span>
              </label>
            </div>

            {externalBusyEvents.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <Calendar className="h-3 w-3" />
                Respecting {externalBusyEvents.length} Google Busy block
                {externalBusyEvents.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {/* Optional Brain Dump Inbox Candidates */}
          {inboxTasks.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#2A1822]">
                  <Inbox className="h-3.5 w-3.5 text-[#E11D48]" />
                  Include from Brain Dump Inbox ({chosenInboxTasks.length}/{inboxTasks.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedInboxIds(
                      selectedInboxIds.length === inboxTasks.length
                        ? []
                        : inboxTasks.map((t) => t.id)
                    )
                  }
                  className="text-[11px] font-semibold text-[#E11D48] hover:underline"
                >
                  {selectedInboxIds.length === inboxTasks.length ? 'Clear all' : 'Select all'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {inboxTasks.map((item) => {
                  const checked = selectedInboxIds.includes(item.id);
                  const pri = getPriorityMeta(item.priority);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleInboxPick(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition ${
                        checked
                          ? 'border-rose-300 bg-[#FFF2F6] text-[#9D174D]'
                          : 'border-rose-900/[0.08] bg-white text-[#6E5361] hover:bg-[#FFF9FB]'
                      }`}
                    >
                      <span className="font-bold text-[10px]">{pri.shortLabel}</span>
                      <span className="max-w-[160px] truncate">{item.title}</span>
                      <span className="text-[10px] opacity-75">
                        ({formatDuration(item.durationMinutes)})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Proposed Time-Block Schedule Preview */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E5361]">
              Proposed Schedule ({plan.proposals.length} block
              {plan.proposals.length === 1 ? '' : 's'})
            </h3>

            {plan.proposals.length === 0 ? (
              <div className="mt-2.5 rounded-xl border border-dashed border-rose-200 bg-[#FFF2F6]/50 p-6 text-center text-xs text-[#6E5361]">
                No unscheduled tasks ready to place (or no open slots inside {startHour}:00–{endHour}
                :00). Add flexible tasks or pick Inbox items above.
              </div>
            ) : (
              <div className="mt-2.5 space-y-2">
                {plan.proposals.map((prop) => {
                  const cat = getCategoryStyle(prop.task.category);
                  const pri = getPriorityMeta(prop.task.priority);
                  const energy = getEnergyMeta(prop.task.energy);
                  return (
                    <div
                      key={prop.task.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-900/[0.08] bg-white px-3.5 py-2.5 shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`h-2 w-2 rounded-full ${cat.dot}`} />
                          <span className="truncate text-xs font-semibold text-[#2A1822] sm:text-sm">
                            {prop.task.title}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${pri.badgeClass}`}
                          >
                            {pri.shortLabel}
                          </span>
                          <span
                            className={`rounded-full border px-1.5 py-0.2 text-[10px] font-medium ${energy.badgeClass}`}
                          >
                            {energy.shortLabel}
                          </span>
                          {prop.source === 'inbox' && (
                            <span className="rounded-full bg-[#FFF2F6] px-1.5 py-0.2 text-[10px] font-semibold text-[#E11D48]">
                              From Inbox
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF2F6] px-2.5 py-1 font-semibold text-[#BE185D]">
                          <Clock className="h-3 w-3" />
                          {formatTimeRange(prop.scheduledStart, prop.scheduledEnd, use12Hour)}
                        </span>
                        <span className="text-[11px] font-medium text-[#6E5361]">
                          {formatDuration(prop.durationMinutes)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {plan.unplaced.length > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <span className="font-semibold">
                    {plan.unplaced.length} task{plan.unplaced.length === 1 ? '' : 's'} did not fit
                    before {endHour}:00:
                  </span>{' '}
                  {plan.unplaced.map((u) => u.task.title).join(', ')}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rose-100/80 bg-[#FFF2F6]/60 px-5 py-3.5 sm:px-6">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6E5361]">
            <Sparkles className="h-3.5 w-3.5 text-[#E11D48]" />
            Sorted P1→P3 &amp; Deep Focus first with zero overlaps
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-xl border border-rose-900/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#6E5361] hover:bg-rose-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={plan.proposals.length === 0}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#E11D48] disabled:cursor-not-allowed disabled:bg-rose-100 disabled:text-rose-300"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Confirm &amp; Schedule ({plan.proposals.length})</span>
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

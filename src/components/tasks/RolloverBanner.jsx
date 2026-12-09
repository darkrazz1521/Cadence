import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarArrowUp,
  ChevronDown,
  Clock,
  Inbox,
  Sparkles,
  X,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { formatDuration, getLocalDateKey } from '../../utils/timeUtils';

export function RolloverBanner() {
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const rolloverTasks = useTaskStore((s) => s.rolloverTasks);
  const rolloverDismissedDate = useTaskStore((s) => s.rolloverDismissedDate);
  const dismissRolloverToday = useTaskStore((s) => s.dismissRolloverToday);
  const rolloverMoveToToday = useTaskStore((s) => s.rolloverMoveToToday);
  const rolloverSendToInbox = useTaskStore((s) => s.rolloverSendToInbox);

  const [isExpanded, setIsExpanded] = useState(true);

  const todayKey = getLocalDateKey(new Date());
  if (
    selectedDate !== todayKey ||
    rolloverDismissedDate === todayKey ||
    rolloverTasks.length === 0
  ) {
    return null;
  }

  const allIds = rolloverTasks.map((t) => t.id);

  return (
    <motion.section
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      aria-label="Yesterday's unfinished tasks"
      className="rounded-2xl border border-rose-900/[0.09] bg-gradient-to-b from-[#FFF2F6] to-white/95 px-4 py-3.5 shadow-[var(--cadence-shadow-sm)] sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-100/90 text-[#E11D48] ring-1 ring-rose-900/[0.07]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xs font-bold text-[#2A1822] sm:text-sm">
              {rolloverTasks.length} unfinished block{rolloverTasks.length === 1 ? '' : 's'} from
              yesterday
            </h2>
            <p className="text-[11px] text-[#6E5361]">
              Carry them into Today or park them in your Brain Dump Inbox.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => rolloverMoveToToday(allIds)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#2A1822] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#E11D48]"
          >
            <CalendarArrowUp className="h-3.5 w-3.5" />
            <span>Move All to Today</span>
          </button>

          <button
            type="button"
            onClick={() => rolloverSendToInbox(allIds)}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-900/[0.1] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] shadow-2xs transition hover:border-rose-300 hover:text-[#E11D48]"
          >
            <Inbox className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Send All to Inbox</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Collapse rollover list' : 'Expand rollover list'}
            className="rounded-xl p-1.5 text-[#6E5361] transition hover:bg-rose-100/70 hover:text-[#2A1822]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={dismissRolloverToday}
            aria-label="Dismiss rollover banner for today"
            title="Dismiss for today"
            className="rounded-xl p-1.5 text-[#9D7688] transition hover:bg-rose-100/70 hover:text-[#2A1822]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-2 border-t border-rose-900/[0.08] pt-3">
              {rolloverTasks.map((task) => {
                const catStyle = getCategoryStyle(task.category);
                return (
                  <div
                    key={task.id}
                    className="flex flex-col gap-2 rounded-xl border border-rose-900/[0.07] bg-white px-3 py-2.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="flex w-full min-w-0 items-center justify-between gap-2 sm:w-auto sm:flex-1 sm:justify-start">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${catStyle.dot}`} />
                        <span className="truncate text-xs font-semibold text-[#2A1822]">
                          {task.title}
                        </span>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-[family-name:var(--font-mono)] text-[11px] font-medium text-[#6E5361] tabular-nums">
                        <Clock className="h-3 w-3 text-[#9D7688]" />
                        {task.timerMode === 'stopwatch'
                          ? 'Flow'
                          : formatDuration(task.durationMinutes)}
                      </span>
                    </div>

                    <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => rolloverMoveToToday(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-[#BE185D] transition hover:bg-rose-100"
                      >
                        <span>Move to Today</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => rolloverSendToInbox(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-900/[0.08] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6E5361] transition hover:border-rose-300 hover:text-[#2A1822]"
                      >
                        <Inbox className="h-3 w-3" />
                        <span>Send to Inbox</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

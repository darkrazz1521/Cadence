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
      className="rounded-2xl border border-amber-200/80 bg-amber-50/55 px-4 py-3.5 shadow-2xs sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xs font-bold text-slate-900 sm:text-sm">
              {rolloverTasks.length} unfinished block{rolloverTasks.length === 1 ? '' : 's'} from
              yesterday
            </h2>
            <p className="text-[11px] text-slate-600">
              Carry them into Today or park them in your Brain Dump Inbox.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => rolloverMoveToToday(allIds)}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
          >
            <CalendarArrowUp className="h-3.5 w-3.5" />
            <span>Move All to Today</span>
          </button>

          <button
            type="button"
            onClick={() => rolloverSendToInbox(allIds)}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
          >
            <Inbox className="h-3.5 w-3.5 text-indigo-500" />
            <span>Send All to Inbox</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Collapse rollover list' : 'Expand rollover list'}
            className="rounded-xl p-1.5 text-slate-500 transition hover:bg-amber-100/70 hover:text-slate-800"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={dismissRolloverToday}
            aria-label="Dismiss rollover banner for today"
            title="Dismiss for today"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-amber-100/70 hover:text-slate-700"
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
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-1.5 border-t border-amber-200/60 pt-2.5">
              {rolloverTasks.map((task) => {
                const catStyle = getCategoryStyle(task.category);
                return (
                  <div
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/60 bg-white/90 px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${catStyle.dot}`} />
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {task.title}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                        <Clock className="h-3 w-3 text-slate-400" />
                        {formatDuration(task.durationMinutes)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => rolloverMoveToToday(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        <span>Move to Today</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => rolloverSendToInbox(task.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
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

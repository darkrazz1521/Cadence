import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarCheck,
  CalendarClock,
  Clock,
  GripVertical,
  Inbox,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_PRESETS, DURATION_PRESETS, getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { formatDateHeading, formatDuration } from '../../utils/timeUtils';

function InboxCaptureAndList({ variant = 'drawer', onCloseDrawer }) {
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const pendingInboxAssignId = useTaskStore((s) => s.pendingInboxAssignId);
  const setPendingInboxAssignId = useTaskStore((s) => s.setPendingInboxAssignId);
  const setActiveView = useTaskStore((s) => s.setActiveView);
  const addInboxItem = useTaskStore((s) => s.addInboxItem);
  const deleteInboxItem = useTaskStore((s) => s.deleteInboxItem);
  const scheduleInboxItem = useTaskStore((s) => s.scheduleInboxItem);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Deep Work');
  const [durationMinutes, setDurationMinutes] = useState(30);

  const heading = formatDateHeading(selectedDate);

  const handleCapture = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    addInboxItem({ title, category, durationMinutes });
    setTitle('');
  };

  const handlePickSlotOnTimeline = (taskId) => {
    setPendingInboxAssignId(pendingInboxAssignId === taskId ? null : taskId);
    setActiveView('timeline');
    if (onCloseDrawer) onCloseDrawer();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Capture Form */}
      <form
        onSubmit={handleCapture}
        className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 p-2.5 space-y-2.5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Capture a thought or unscheduled task..."
            className="min-w-0 flex-1 rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 text-xs text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-400 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!title.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2A1822] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E11D48] disabled:bg-rose-100 disabled:text-rose-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Inbox task category"
            className="rounded-lg border border-rose-900/[0.1] bg-white px-2 py-1 text-[11px] font-medium text-[#2A1822] focus:border-rose-300 focus:outline-none"
          >
            {CATEGORY_PRESETS.map((c) => (
              <option key={c.id} value={c.label}>
                {c.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            {DURATION_PRESETS.slice(0, 4).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setDurationMinutes(mins)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  durationMinutes === mins
                    ? 'bg-[#E11D48] text-white'
                    : 'border border-rose-900/[0.08] bg-white text-[#6E5361] hover:bg-rose-50'
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Inbox Items List */}
      {inboxTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-rose-200 px-4 py-6 text-center">
          <Sparkles className="mx-auto h-5 w-5 text-rose-300" />
          <p className="mt-1.5 text-xs font-medium text-[#2A1822]">Inbox is clear</p>
          <p className="mt-0.5 text-[11px] text-[#6E5361]">
            Jot down tasks anytime without picking a time slot yet.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {inboxTasks.map((item) => {
              const catStyle = getCategoryStyle(item.category);
              const isPicking = pendingInboxAssignId === item.id;

              return (
                <motion.div
                  key={item.id}
                  layout="position"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  draggable={variant === 'inline'}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.setData('application/x-cadence-inbox', item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  className={`group rounded-xl border p-2.5 transition ${
                    isPicking
                      ? 'border-rose-400 bg-[#FFF2F6] ring-2 ring-rose-500/15'
                      : 'border-rose-900/[0.08] bg-white hover:border-rose-300/80'
                  } ${variant === 'inline' ? 'cursor-grab active:cursor-grabbing' : ''}`}
                >
                  <div className="flex items-start gap-2">
                    {variant === 'inline' && (
                      <GripVertical
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300 group-hover:text-[#6E5361]"
                        title="Drag onto an hour row"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#2A1822] sm:text-[13px]">
                        {item.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.2 font-medium ${catStyle.pillBg} ${catStyle.pillText} ${catStyle.pillBorder}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${catStyle.dot}`} />
                          {item.category}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#6E5361] tabular-nums">
                          <Clock className="h-3 w-3 text-[#9D7688]" />
                          {item.timerMode === 'stopwatch'
                            ? 'Flow / Open'
                            : formatDuration(item.durationMinutes)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteInboxItem(item.id)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg p-1 text-[#9D7688] transition hover:bg-rose-50 hover:text-[#E11D48]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        scheduleInboxItem(item.id, {
                          dateKey: selectedDate,
                          autoFit: true,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2A1822] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#E11D48]"
                    >
                      <CalendarCheck className="h-3 w-3" />
                      <span>Schedule {heading.relative}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePickSlotOnTimeline(item.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                        isPicking
                          ? 'border-[#E11D48] bg-[#E11D48] text-white'
                          : 'border-rose-900/[0.1] bg-white text-[#6E5361] hover:border-rose-300 hover:text-[#E11D48]'
                      }`}
                    >
                      <CalendarClock className="h-3 w-3" />
                      <span>{isPicking ? 'Tap Hour Row...' : 'Pick Slot'}</span>
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

export function BrainDumpPanel({ variant = 'drawer' }) {
  const isInboxOpen = useTaskStore((s) => s.isInboxOpen);
  const setInboxOpen = useTaskStore((s) => s.setInboxOpen);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);

  if (variant === 'inline') {
    return (
      <section className="cadence-surface rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 text-[#E11D48]" />
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
              Brain Dump Inbox
            </h3>
          </div>
          <span className="rounded-full bg-[#FFF2F6] px-2 py-0.5 text-[11px] font-semibold text-[#E11D48] tabular-nums">
            {inboxTasks.length}
          </span>
        </div>
        <p className="mb-3 text-[11px] text-[#6E5361]">
          Drag an item onto any hour row or click Pick Slot to place it.
        </p>
        <InboxCaptureAndList variant="inline" />
      </section>
    );
  }

  if (!isInboxOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex justify-end bg-[#2A1822]/20 backdrop-blur-sm"
      onClick={() => setInboxOpen(false)}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 360, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-rose-900/[0.08] bg-[#FFF9FB]/95 shadow-2xl backdrop-blur-xl"
        aria-label="Brain Dump Inbox Drawer"
      >
        <div className="flex items-center justify-between border-b border-rose-100/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48]">
              <Inbox className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                Brain Dump Inbox
              </h2>
              <p className="text-xs text-[#6E5361]">
                Capture unscheduled tasks first, schedule them later.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setInboxOpen(false)}
            aria-label="Close Inbox"
            className="rounded-lg p-1.5 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <InboxCaptureAndList
            variant="drawer"
            onCloseDrawer={() => setInboxOpen(false)}
          />
        </div>
      </motion.aside>
    </motion.div>
  );
}

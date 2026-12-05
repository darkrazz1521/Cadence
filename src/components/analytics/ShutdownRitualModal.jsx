import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarArrowUp,
  Check,
  CheckCircle2,
  Inbox,
  Moon,
  Sparkles,
  X,
} from 'lucide-react';
import { useTaskStore } from '../../store/useTaskStore';
import { computeDailyAnalytics } from '../../utils/analyticsUtils';
import {
  formatActualSeconds,
  formatDateHeading,
  shiftDateKey,
} from '../../utils/timeUtils';

export function ShutdownRitualModal() {
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const reflectionsByDate = useTaskStore((s) => s.reflectionsByDate);
  const setShutdownOpen = useTaskStore((s) => s.setShutdownOpen);
  const updateTask = useTaskStore((s) => s.updateTask);
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete);
  const sendTaskToInbox = useTaskStore((s) => s.sendTaskToInbox);
  const loadReflection = useTaskStore((s) => s.loadReflection);
  const saveReflection = useTaskStore((s) => s.saveReflection);
  const setActiveView = useTaskStore((s) => s.setActiveView);
  const setSummaryTab = useTaskStore((s) => s.setSummaryTab);

  const [step, setStep] = useState(1);
  const [winText, setWinText] = useState(
    () => reflectionsByDate[selectedDate]?.winOfDay || ''
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadReflection(selectedDate).then((loaded) => {
      if (loaded?.winOfDay) {
        setWinText((prev) => prev || loaded.winOfDay);
      }
    });
  }, [loadReflection, selectedDate]);

  const dateTasks = useMemo(
    () => tasks.filter((t) => !t.isInbox && t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const unfinishedTasks = useMemo(
    () => dateTasks.filter((t) => t.status !== 'completed'),
    [dateTasks]
  );

  const metrics = useMemo(() => computeDailyAnalytics(dateTasks), [dateTasks]);
  const tomorrowKey = useMemo(() => shiftDateKey(selectedDate, 1), [selectedDate]);
  const heading = formatDateHeading(selectedDate);

  const closeModal = () => setShutdownOpen(false);

  const handleMoveToTomorrow = (taskId) => {
    updateTask(taskId, {
      dateKey: tomorrowKey,
      scheduledStart: null,
      scheduledEnd: null,
    });
  };

  const handleMoveAllTomorrow = () => {
    for (const t of unfinishedTasks) {
      handleMoveToTomorrow(t.id);
    }
  };

  const handleSaveShutdown = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    await saveReflection(selectedDate, winText);
    setIsSaving(false);
    setSummaryTab('today');
    setActiveView('summary');
    closeModal();
  };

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
      aria-label="End-of-Day Shutdown Ritual"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated w-full max-w-xl overflow-hidden rounded-2xl"
      >
        {/* Header + Step Progress */}
        <div className="border-b border-rose-100/80 px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48]">
                <Moon className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                  End-of-Day Shutdown
                </h2>
                <p className="text-xs text-[#6E5361]">
                  Close out {heading.relative} ({heading.full}) cleanly in 3 quick steps
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeModal}
              aria-label="Close shutdown ritual"
              className="rounded-lg p-1.5 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { num: 1, label: '1. Recap' },
              { num: 2, label: `2. Triage (${unfinishedTasks.length})` },
              { num: 3, label: '3. Reflection' },
            ].map((item) => (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  step === item.num
                    ? 'bg-[#2A1822] text-white shadow-2xs'
                    : step > item.num
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'bg-[#FFF2F6] text-[#6E5361] hover:text-[#2A1822]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step Body */}
        <div className="px-5 py-5 sm:px-6">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-3.5 text-center">
                  <div className="text-[11px] font-medium text-[#6E5361]">Completed</div>
                  <div className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold text-emerald-600 tabular-nums">
                    {metrics.completedTasks}/{metrics.totalTasks}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-3.5 text-center">
                  <div className="text-[11px] font-medium text-[#6E5361]">Completion</div>
                  <div className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold text-[#2A1822] tabular-nums">
                    {metrics.completionRate}%
                  </div>
                </div>
                <div className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-3.5 text-center">
                  <div className="text-[11px] font-medium text-[#6E5361]">Focused</div>
                  <div className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold text-[#E11D48] tabular-nums">
                    {formatActualSeconds(metrics.actualFocusedSeconds)}
                  </div>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#6E5361]">
                {unfinishedTasks.length === 0
                  ? 'Every task scheduled for today is complete. Capture a quick win of the day next!'
                  : `You have ${unfinishedTasks.length} unfinished task${
                      unfinishedTasks.length === 1 ? '' : 's'
                    } left on ${heading.relative}. Decide what carries over so tomorrow starts clear.`}
              </p>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E11D48]"
                >
                  <span>Next: Triage Unfinished</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {unfinishedTasks.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500" />
                  <p className="mt-2 text-xs font-semibold text-emerald-900">
                    Inbox Zero for Today! No unfinished blocks left.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#2A1822]">
                      {unfinishedTasks.length} open item{unfinishedTasks.length === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={handleMoveAllTomorrow}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-[#FFF2F6] px-2.5 py-1 text-[11px] font-semibold text-[#BE185D] hover:bg-rose-100"
                    >
                      <CalendarArrowUp className="h-3 w-3" />
                      Move All to Tomorrow
                    </button>
                  </div>

                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {unfinishedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/50 px-3 py-2.5"
                      >
                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#2A1822]">
                          {task.title}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleTaskComplete(task.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            <Check className="h-3 w-3" />
                            Done
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveToTomorrow(task.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-[#BE185D] hover:bg-rose-50"
                          >
                            <CalendarArrowUp className="h-3 w-3" />
                            Tomorrow
                          </button>
                          <button
                            type="button"
                            onClick={() => sendTaskToInbox(task.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-900/[0.08] bg-white px-2 py-1 text-[11px] font-semibold text-[#6E5361] hover:bg-rose-50"
                          >
                            <Inbox className="h-3 w-3" />
                            Inbox
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-rose-900/[0.1] px-3.5 py-1.5 text-xs font-semibold text-[#6E5361] hover:bg-[#FFF2F6]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E11D48]"
                >
                  <span>Next: Daily Reflection</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <form onSubmit={handleSaveShutdown} className="space-y-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#2A1822]">
                  <Sparkles className="h-3.5 w-3.5 text-[#E11D48]" />
                  Win of the Day / Daily Reflection
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={winText}
                  onChange={(e) => setWinText(e.target.value)}
                  placeholder="What was your biggest win today, or one thing to remember for tomorrow?"
                  className="mt-2 w-full resize-none rounded-xl border border-rose-900/[0.11] px-3.5 py-2.5 text-sm text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl border border-rose-900/[0.1] px-3.5 py-1.5 text-xs font-semibold text-[#6E5361] hover:bg-[#FFF2F6]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{isSaving ? 'Saving...' : 'Complete Shutdown'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

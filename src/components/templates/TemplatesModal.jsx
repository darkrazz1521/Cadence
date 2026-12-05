import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookmarkPlus,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useTaskStore } from '../../store/useTaskStore';
import {
  formatDateHeading,
  formatDuration,
  isoToHHMM,
} from '../../utils/timeUtils';

export function TemplatesModal() {
  const isTemplatesOpen = useTaskStore((s) => s.isTemplatesOpen);
  const setTemplatesOpen = useTaskStore((s) => s.setTemplatesOpen);
  const templates = useTaskStore((s) => s.templates);
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const templateNotice = useTaskStore((s) => s.templateNotice);
  const createTemplate = useTaskStore((s) => s.createTemplate);
  const applyTemplate = useTaskStore((s) => s.applyTemplate);
  const deleteTemplate = useTaskStore((s) => s.deleteTemplate);

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTaskIds, setSelectedTaskIds] = useState(() =>
    dateTasks.map((t) => t.id)
  );
  const [formError, setFormError] = useState('');

  if (!isTemplatesOpen) return null;

  const heading = formatDateHeading(selectedDate);

  const toggleTaskSelection = (taskId) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const handleSaveRoutine = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) {
      setFormError('Please enter a routine name.');
      return;
    }

    const chosenTasks = dateTasks.filter((t) => selectedTaskIds.includes(t.id));
    if (chosenTasks.length === 0) {
      setFormError('Select at least one task from this day to save as a routine.');
      return;
    }

    const items = chosenTasks.map((t) => ({
      title: t.title,
      description: t.description || '',
      category: t.category || 'Deep Work',
      durationMinutes: t.durationMinutes || 30,
      startHHMM: t.scheduledStart ? isoToHHMM(t.scheduledStart) : null,
      endHHMM: t.scheduledEnd ? isoToHHMM(t.scheduledEnd) : null,
      subtasks: (t.subtasks || []).map((s) => ({ title: s.title })),
    }));

    const res = await createTemplate({ name, description, items });
    if (res?.ok) {
      setName('');
      setDescription('');
    } else if (res?.error) {
      setFormError(res.error);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1822]/20 p-4 backdrop-blur-sm"
      onClick={() => setTemplatesOpen(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-label="Daily Routine Templates"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-rose-100/80 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
                Daily Routine Templates
              </h2>
              <p className="text-xs text-[#6E5361]">
                Save reusable routines and apply them to any day without duplicates.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setTemplatesOpen(false)}
            aria-label="Close routines modal"
            className="rounded-lg p-1.5 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6">
          {templateNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{templateNotice}</span>
            </div>
          )}

          {/* Save Current Day as Routine */}
          <section className="rounded-2xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-4">
            <div className="flex items-center gap-2">
              <BookmarkPlus className="h-4 w-4 text-[#E11D48]" />
              <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
                Save {heading.relative} ({heading.full}) as Routine
              </h3>
            </div>

            {dateTasks.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#6E5361]">
                Add at least one task to {heading.relative} first, then save it as a reusable
                routine.
              </p>
            ) : (
              <form onSubmit={handleSaveRoutine} className="mt-3 space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Routine name (e.g., Weekday Study Routine)"
                    className="rounded-xl border border-rose-900/[0.1] bg-white px-3 py-2 text-xs text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-400 focus:outline-none sm:text-sm"
                  />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional short note..."
                    className="rounded-xl border border-rose-900/[0.1] bg-white px-3 py-2 text-xs text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-400 focus:outline-none sm:text-sm"
                  />
                </div>

                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-rose-900/[0.08] bg-white p-2.5">
                  {dateTasks.map((task) => {
                    const checked = selectedTaskIds.includes(task.id);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => toggleTaskSelection(task.id)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-[#FFF2F6]/70"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              checked
                                ? 'border-[#E11D48] bg-[#E11D48] text-white'
                                : 'border-rose-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                          <span className="truncate font-medium text-[#2A1822]">
                            {task.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#9D7688] tabular-nums">
                          {formatDuration(task.durationMinutes)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {formError && <p className="text-xs font-medium text-[#E11D48]">{formError}</p>}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#E11D48]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Save Routine ({selectedTaskIds.length})</span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Saved Routines List */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
                Saved Routines
              </h3>
              <span className="text-xs font-medium text-[#9D7688] tabular-nums">
                {templates.length} saved
              </span>
            </div>

            {templates.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-rose-200 px-4 py-8 text-center">
                <Sparkles className="mx-auto h-5 w-5 text-rose-300" />
                <p className="mt-2 text-xs font-medium text-[#2A1822]">
                  No routine templates saved yet
                </p>
                <p className="mt-0.5 text-[11px] text-[#6E5361]">
                  Save any day’s blocks above to reuse your schedule across days in one click.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {templates.map((tpl) => {
                  const totalMins = (tpl.tasks || []).reduce(
                    (sum, item) => sum + (Number(item.durationMinutes) || 0),
                    0
                  );

                  return (
                    <div
                      key={tpl.id}
                      className="rounded-2xl border border-rose-900/[0.08] bg-white p-4 transition hover:border-rose-300"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-[family-name:var(--font-display)] text-sm font-bold text-[#2A1822]">
                              {tpl.name}
                            </h4>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF2F6] px-2 py-0.5 text-[11px] font-medium text-[#6E5361] tabular-nums">
                              <Clock className="h-3 w-3 text-[#9D7688]" />
                              {tpl.tasks.length} block{tpl.tasks.length === 1 ? '' : 's'} ·{' '}
                              {formatDuration(totalMins)}
                            </span>
                          </div>
                          {tpl.description && (
                            <p className="mt-1 text-xs text-[#6E5361]">{tpl.description}</p>
                          )}

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {tpl.tasks.map((item) => (
                              <span
                                key={item.templateItemId}
                                className="rounded-lg border border-rose-900/[0.08] bg-[#FFF9FB] px-2 py-0.5 text-[11px] font-medium text-[#2A1822]"
                              >
                                {item.title} ({formatDuration(item.durationMinutes)})
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyTemplate(tpl.id, selectedDate)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#E11D48]"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>Apply to {heading.relative}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteTemplate(tpl.id)}
                            aria-label={`Delete routine ${tpl.name}`}
                            className="rounded-xl p-1.5 text-[#9D7688] transition hover:bg-rose-50 hover:text-[#E11D48]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </motion.div>
    </motion.div>
  );
}

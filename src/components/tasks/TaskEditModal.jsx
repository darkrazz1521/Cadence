import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Clock, Repeat, Sparkles, X } from 'lucide-react';
import {
  CATEGORY_PRESETS,
  DURATION_PRESETS,
  ENERGY_OPTIONS,
  PRIORITY_OPTIONS,
  RECURRENCE_OPTIONS,
} from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import {
  combineDateAndTimeToIso,
  findOverlappingTasks,
  formatDuration,
  formatTimeRange,
  hhmmToMinutes,
  isoToHHMM,
  minutesToHHMM,
  suggestNextTimeSlot,
  validateTimeWindow,
} from '../../utils/timeUtils';

export function TaskEditModal({ task, onClose }) {
  const tasks = useTaskStore((s) => s.tasks);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const updateTask = useTaskStore((s) => s.updateTask);

  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [category, setCategory] = useState(task.category || 'Deep Work');
  const [priority, setPriority] = useState(task.priority || 'p2');
  const [energy, setEnergy] = useState(task.energy || 'deep');
  const [dateKey, setDateKey] = useState(task.dateKey);
  const [recurrence, setRecurrence] = useState(task.recurrence || 'none');
  const [scheduleMode, setScheduleMode] = useState(() => {
    if (task.scheduledStart && task.scheduledEnd) return 'window';
    if (task.timerMode === 'stopwatch') return 'stopwatch';
    return 'duration';
  });
  const [durationMinutes, setDurationMinutes] = useState(task.durationMinutes || 30);
  const [startHHMM, setStartHHMM] = useState(
    task.scheduledStart ? isoToHHMM(task.scheduledStart) : '09:00'
  );
  const [endHHMM, setEndHHMM] = useState(
    task.scheduledEnd ? isoToHHMM(task.scheduledEnd) : '09:30'
  );

  const sameDayOtherTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === dateKey && t.id !== task.id),
    [tasks, dateKey, task.id]
  );

  const timeValidation = useMemo(() => {
    if (scheduleMode !== 'window') return { valid: true, error: null };
    return validateTimeWindow(startHHMM, endHHMM);
  }, [scheduleMode, startHHMM, endHHMM]);

  const candidateStartIso = useMemo(() => {
    if (scheduleMode !== 'window' || !timeValidation.valid) return null;
    return combineDateAndTimeToIso(dateKey, startHHMM);
  }, [scheduleMode, timeValidation.valid, dateKey, startHHMM]);

  const candidateEndIso = useMemo(() => {
    if (scheduleMode !== 'window' || !timeValidation.valid) return null;
    return combineDateAndTimeToIso(dateKey, endHHMM);
  }, [scheduleMode, timeValidation.valid, dateKey, endHHMM]);

  const overlappingTasks = useMemo(() => {
    if (!candidateStartIso || !candidateEndIso) return [];
    return findOverlappingTasks(candidateStartIso, candidateEndIso, sameDayOtherTasks, task.id);
  }, [candidateStartIso, candidateEndIso, sameDayOtherTasks, task.id]);

  const handleStartChange = (val) => {
    setStartHHMM(val);
    const startMins = hhmmToMinutes(val);
    if (startMins !== null) {
      setEndHHMM(minutesToHHMM(Math.min(1439, startMins + durationMinutes)));
    }
  };

  const handleEndChange = (val) => {
    setEndHHMM(val);
    const s = hhmmToMinutes(startHHMM);
    const e = hhmmToMinutes(val);
    if (s !== null && e !== null && e > s) {
      setDurationMinutes(e - s);
    }
  };

  const handleQuickExtend = (extraMins) => {
    const nextDuration = Math.min(480, durationMinutes + extraMins);
    setDurationMinutes(nextDuration);
    if (scheduleMode === 'window') {
      const endMins = hhmmToMinutes(endHHMM);
      if (endMins !== null) {
        setEndHHMM(minutesToHHMM(Math.min(1439, endMins + extraMins)));
      }
    }
  };

  const handleAutoFit = () => {
    const suggested = suggestNextTimeSlot(dateKey, durationMinutes, sameDayOtherTasks);
    setStartHHMM(suggested.startHHMM);
    setEndHHMM(suggested.endHHMM);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (scheduleMode === 'window' && !timeValidation.valid) return;

    updateTask(task.id, {
      title: title.trim(),
      description,
      category,
      priority,
      energy,
      dateKey,
      recurrence,
      timerMode: scheduleMode === 'stopwatch' ? 'stopwatch' : 'countdown',
      scheduledStart: scheduleMode === 'window' ? candidateStartIso : null,
      scheduledEnd: scheduleMode === 'window' ? candidateEndIso : null,
      durationMinutes:
        scheduleMode === 'stopwatch'
          ? 0
          : scheduleMode === 'window' && timeValidation.durationMinutes
          ? timeValidation.durationMinutes
          : durationMinutes,
    });
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A1822]/20 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Edit & Reschedule Block"
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated w-full max-w-lg rounded-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between border-b border-rose-100/80 pb-3.5">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-[#2A1822]">
              Edit & Reschedule Block
            </h2>
            <p className="text-xs text-[#6E5361]">
              Update details, reschedule times, or extend allocated duration.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="rounded-lg p-1.5 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#2A1822]">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-rose-900/[0.11] px-3 py-2 text-sm text-[#2A1822] focus:border-rose-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2A1822]">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full resize-none rounded-xl border border-rose-900/[0.11] px-3 py-2 text-sm text-[#2A1822] focus:border-rose-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#2A1822]">Date</label>
              <input
                type="date"
                value={dateKey || ''}
                onChange={(e) => setDateKey(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-rose-900/[0.11] px-3 py-2 text-sm text-[#2A1822] focus:border-rose-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2A1822]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-rose-900/[0.11] bg-white px-3 py-2 text-sm text-[#2A1822] focus:border-rose-400 focus:outline-none"
              >
                {CATEGORY_PRESETS.map((c) => (
                  <option key={c.id} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#2A1822]">
                <Repeat className="h-3 w-3 text-[#9D7688]" />
                Repeat
              </label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-rose-900/[0.11] bg-white px-3 py-2 text-sm text-[#2A1822] focus:border-rose-400 focus:outline-none"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-semibold text-[#2A1822]">Priority</span>
              <div className="mt-1.5 inline-flex w-full rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 p-0.5">
                {PRIORITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriority(opt.id)}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      priority === opt.id
                        ? 'bg-white text-[#E11D48] shadow-2xs'
                        : 'text-[#6E5361] hover:text-[#2A1822]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#2A1822]">Energy Level</span>
              <div className="mt-1.5 inline-flex w-full rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 p-0.5">
                {ENERGY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergy(opt.id)}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      energy === opt.id
                        ? 'bg-white text-[#E11D48] shadow-2xs'
                        : 'text-[#6E5361] hover:text-[#2A1822]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Schedule Mode & Time Controls */}
          <div className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap rounded-lg border border-rose-900/[0.08] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setScheduleMode('window')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    scheduleMode === 'window'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  Start – End
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('duration')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    scheduleMode === 'duration'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  Duration Only
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleMode('stopwatch')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    scheduleMode === 'stopwatch'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  Open (Stopwatch)
                </button>
              </div>

              {scheduleMode !== 'stopwatch' && (
                <div className="flex items-center gap-1">
                  {[5, 15, 30].map((ext) => (
                    <button
                      key={ext}
                      type="button"
                      onClick={() => handleQuickExtend(ext)}
                      className="rounded-lg border border-rose-900/[0.09] bg-white px-2 py-1 text-[11px] font-semibold text-[#E11D48] transition hover:bg-rose-50"
                    >
                      +{ext}m
                    </button>
                  ))}
                </div>
              )}
            </div>

            {scheduleMode === 'stopwatch' ? (
              <p className="text-xs text-[#6E5361]">
                Open-ended <strong className="font-semibold text-[#2A1822]">Flow Stopwatch</strong>{' '}
                counts up freely with no planned duration and stays excluded from estimation variance.
              </p>
            ) : scheduleMode === 'window' ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="time"
                  value={startHHMM}
                  onChange={(e) => handleStartChange(e.target.value)}
                  className="rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#2A1822] focus:border-rose-400 focus:outline-none"
                />
                <span className="text-rose-300">→</span>
                <input
                  type="time"
                  value={endHHMM}
                  onChange={(e) => handleEndChange(e.target.value)}
                  className="rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#2A1822] focus:border-rose-400 focus:outline-none"
                />
                {timeValidation.valid && candidateStartIso && candidateEndIso && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6E5361]">
                    <Clock className="h-3.5 w-3.5 text-[#E11D48]" />
                    {formatTimeRange(candidateStartIso, candidateEndIso, use12Hour)} (
                    {formatDuration(timeValidation.durationMinutes)})
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      durationMinutes === mins
                        ? 'border-rose-300 bg-rose-50 text-[#BE185D]'
                        : 'border-rose-900/[0.08] bg-white text-[#6E5361]'
                    }`}
                  >
                    {formatDuration(mins)}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) =>
                    setDurationMinutes(Math.max(1, Math.min(480, Number(e.target.value) || 1)))
                  }
                  className="w-18 rounded-lg border border-rose-900/[0.1] bg-white px-2 py-1 font-[family-name:var(--font-mono)] text-xs text-[#2A1822]"
                />
              </div>
            )}

            {!timeValidation.valid && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{timeValidation.error}</span>
              </div>
            )}

            {timeValidation.valid && overlappingTasks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    Overlaps with {overlappingTasks.map((t) => `"${t.title}"`).join(', ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAutoFit}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Sparkles className="h-3 w-3" />
                  Auto-fit
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-rose-900/[0.1] px-4 py-2 text-xs font-semibold text-[#6E5361] transition hover:bg-[#FFF2F6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || (scheduleMode === 'window' && !timeValidation.valid)}
              className="rounded-xl bg-[#2A1822] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#E11D48] disabled:bg-rose-100 disabled:text-rose-300"
            >
              Save Changes
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

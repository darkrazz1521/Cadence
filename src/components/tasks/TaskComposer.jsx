import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  Clock,
  Plus,
  Repeat,
  Sparkles,
  Tag,
  Timer,
  X,
} from 'lucide-react';
import {
  CATEGORY_PRESETS,
  DURATION_PRESETS,
  ENERGY_OPTIONS,
  PRIORITY_OPTIONS,
  RECURRENCE_OPTIONS,
} from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { parseQuickAddInput } from '../../utils/quickAddParser';
import {
  combineDateAndTimeToIso,
  findOverlappingTasks,
  formatDuration,
  formatTimeDisplay,
  formatTimeRange,
  hhmmToMinutes,
  minutesToHHMM,
  suggestNextTimeSlot,
  validateTimeWindow,
} from '../../utils/timeUtils';

export function TaskComposer({ inputRef }) {
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const tasks = useTaskStore((s) => s.tasks);
  const use12Hour = useTaskStore((s) => s.preferences.use12Hour);
  const addTask = useTaskStore((s) => s.addTask);
  const prefilledSlot = useTaskStore((s) => s.prefilledSlot);
  const clearPrefilledSlot = useTaskStore((s) => s.clearPrefilledSlot);

  const [isExpanded, setIsExpanded] = useState(() => Boolean(prefilledSlot));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Deep Work');
  const [priority, setPriority] = useState('p2');
  const [energy, setEnergy] = useState('deep');
  const [recurrence, setRecurrence] = useState('none');
  const [scheduleMode, setScheduleMode] = useState('window'); // 'window' | 'duration' | 'stopwatch'
  const [durationMinutes, setDurationMinutes] = useState(
    () => prefilledSlot?.durationMinutes || 45
  );
  const [startHHMM, setStartHHMM] = useState(() => prefilledSlot?.startHHMM || '09:00');
  const [endHHMM, setEndHHMM] = useState(() => prefilledSlot?.endHHMM || '09:45');
  const [timeEditedManually, setTimeEditedManually] = useState(() => Boolean(prefilledSlot));

  // Quick inline sub-task builder during task creation
  const [draftSubtasks, setDraftSubtasks] = useState([]);
  const [subtaskInput, setSubtaskInput] = useState('');

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  useEffect(() => {
    if (prefilledSlot) {
      setScheduleMode('window');
      setStartHHMM(prefilledSlot.startHHMM);
      setEndHHMM(prefilledSlot.endHHMM);
      setDurationMinutes(prefilledSlot.durationMinutes || 45);
      setTimeEditedManually(true);
      setIsExpanded(true);
      clearPrefilledSlot();
      window.setTimeout(() => {
        inputRef?.current?.focus();
      }, 60);
    }
  }, [prefilledSlot, clearPrefilledSlot, inputRef]);

  useEffect(() => {
    if (!timeEditedManually && !prefilledSlot) {
      const suggested = suggestNextTimeSlot(selectedDate, durationMinutes, dateTasks);
      setStartHHMM(suggested.startHHMM);
      setEndHHMM(suggested.endHHMM);
    }
  }, [selectedDate, dateTasks.length, timeEditedManually, durationMinutes, prefilledSlot]);

  const timeValidation = useMemo(() => {
    if (scheduleMode !== 'window') return { valid: true, error: null };
    return validateTimeWindow(startHHMM, endHHMM);
  }, [scheduleMode, startHHMM, endHHMM]);

  const candidateStartIso = useMemo(() => {
    if (scheduleMode !== 'window' || !timeValidation.valid) return null;
    return combineDateAndTimeToIso(selectedDate, startHHMM);
  }, [scheduleMode, timeValidation.valid, selectedDate, startHHMM]);

  const parsedQuickAdd = useMemo(() => parseQuickAddInput(title), [title]);

  const candidateEndIso = useMemo(() => {
    if (scheduleMode !== 'window' || !timeValidation.valid) return null;
    return combineDateAndTimeToIso(selectedDate, endHHMM);
  }, [scheduleMode, timeValidation.valid, selectedDate, endHHMM]);

  const overlappingTasks = useMemo(() => {
    if (!candidateStartIso || !candidateEndIso) return [];
    return findOverlappingTasks(candidateStartIso, candidateEndIso, dateTasks);
  }, [candidateStartIso, candidateEndIso, dateTasks]);

  const handleSelectDurationPreset = (mins) => {
    setDurationMinutes(mins);
    if (scheduleMode === 'window' || scheduleMode === 'stopwatch') {
      if (scheduleMode === 'stopwatch') {
        setScheduleMode('window');
      }
      const startMins = hhmmToMinutes(startHHMM);
      if (startMins !== null) {
        const nextEnd = Math.min(1439, startMins + mins);
        setEndHHMM(minutesToHHMM(nextEnd));
        setTimeEditedManually(true);
      }
    }
  };

  const handleStartChange = (val) => {
    setStartHHMM(val);
    setTimeEditedManually(true);
    const startMins = hhmmToMinutes(val);
    if (startMins !== null) {
      const nextEnd = Math.min(1439, startMins + durationMinutes);
      setEndHHMM(minutesToHHMM(nextEnd));
    }
  };

  const handleEndChange = (val) => {
    setEndHHMM(val);
    setTimeEditedManually(true);
    const s = hhmmToMinutes(startHHMM);
    const e = hhmmToMinutes(val);
    if (s !== null && e !== null && e > s) {
      setDurationMinutes(e - s);
    }
  };

  const handleAutoFitNextSlot = () => {
    const suggested = suggestNextTimeSlot(selectedDate, durationMinutes, dateTasks);
    setStartHHMM(suggested.startHHMM);
    setEndHHMM(suggested.endHHMM);
    setTimeEditedManually(true);
  };

  const handleAddDraftSubtask = () => {
    const trimmed = subtaskInput.trim();
    if (!trimmed) return;
    setDraftSubtasks((prev) => [...prev, trimmed]);
    setSubtaskInput('');
  };

  const handleSubmit = (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const cleanTitle = (parsedQuickAdd.hasTokens ? parsedQuickAdd.cleanTitle : title).trim();
    if (!cleanTitle) return;

    const resolvedTimerMode =
      parsedQuickAdd.timerMode === 'stopwatch' ||
      (scheduleMode === 'stopwatch' && !parsedQuickAdd.startHHMM && !parsedQuickAdd.durationMinutes)
        ? 'stopwatch'
        : 'countdown';

    if (
      resolvedTimerMode === 'countdown' &&
      scheduleMode === 'window' &&
      !parsedQuickAdd.startHHMM &&
      !timeValidation.valid
    ) {
      return;
    }

    const finalSubtasks = subtaskInput.trim()
      ? [...draftSubtasks, subtaskInput.trim()]
      : draftSubtasks;

    const resolvedCategory = parsedQuickAdd.category || category;
    const resolvedPriority = parsedQuickAdd.priority || priority;
    const resolvedEnergy = parsedQuickAdd.energy || energy;
    let resolvedDuration =
      resolvedTimerMode === 'stopwatch'
        ? 0
        : parsedQuickAdd.durationMinutes ||
          (scheduleMode === 'window' && timeValidation.durationMinutes
            ? timeValidation.durationMinutes
            : durationMinutes);

    let resolvedStartIso =
      resolvedTimerMode === 'stopwatch'
        ? null
        : scheduleMode === 'window'
        ? candidateStartIso
        : null;
    let resolvedEndIso =
      resolvedTimerMode === 'stopwatch'
        ? null
        : scheduleMode === 'window'
        ? candidateEndIso
        : null;

    if (resolvedTimerMode !== 'stopwatch') {
      if (parsedQuickAdd.startHHMM) {
        const startMins = hhmmToMinutes(parsedQuickAdd.startHHMM);
        const endMins = Math.min(23 * 60 + 59, startMins + resolvedDuration);
        resolvedDuration = Math.max(1, endMins - startMins);
        resolvedStartIso = combineDateAndTimeToIso(selectedDate, parsedQuickAdd.startHHMM);
        resolvedEndIso = combineDateAndTimeToIso(selectedDate, minutesToHHMM(endMins));
      } else if (parsedQuickAdd.durationMinutes && scheduleMode === 'window') {
        const startMins = hhmmToMinutes(startHHMM);
        if (startMins !== null) {
          const endMins = Math.min(23 * 60 + 59, startMins + resolvedDuration);
          resolvedDuration = Math.max(1, endMins - startMins);
          resolvedStartIso = combineDateAndTimeToIso(selectedDate, startHHMM);
          resolvedEndIso = combineDateAndTimeToIso(selectedDate, minutesToHHMM(endMins));
        }
      }
    }

    addTask({
      title: cleanTitle,
      description,
      category: resolvedCategory,
      priority: resolvedPriority,
      energy: resolvedEnergy,
      dateKey: selectedDate,
      scheduledStart: resolvedStartIso,
      scheduledEnd: resolvedEndIso,
      durationMinutes: resolvedDuration,
      timerMode: resolvedTimerMode,
      recurrence,
      subtasks: finalSubtasks,
    });

    // Reset form smoothly for quick sequential entry
    setTitle('');
    setDescription('');
    setPriority('p2');
    setEnergy('deep');
    setRecurrence('none');
    setScheduleMode('window');
    setDraftSubtasks([]);
    setSubtaskInput('');
    setTimeEditedManually(false);
    setIsExpanded(false);
  };

  return (
    <section
      aria-label="Create new time-blocked task"
      className="cadence-surface rounded-2xl transition-all duration-200 focus-within:border-rose-400/75 focus-within:ring-4 focus-within:ring-rose-500/10"
    >
      <div className="p-3.5 sm:p-4">
        {/* Primary Quick Input Row */}
        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF2F6] text-[#E11D48] ring-1 ring-rose-500/15 transition-colors">
              <Plus className="h-4.5 w-4.5" />
            </div>
            <input
              ref={inputRef}
              type="text"
              value={title}
              onFocus={() => setIsExpanded(true)}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Add a task or try shorthand (e.g. DSA Practice 5pm 60m #study)..."
              className="w-full min-w-0 bg-transparent text-sm font-medium text-[#2A1822] placeholder:font-normal placeholder:text-[#9D7688] focus:outline-none sm:text-[15px]"
            />
          </div>

          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            {/* Compact duration & Flow stopwatch pills when collapsed */}
            {!isExpanded && (
              <div className="hidden items-center gap-0.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-0.5 md:flex">
                {[30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleSelectDurationPreset(mins)}
                    className={`rounded-lg px-2 py-1 font-[family-name:var(--font-mono)] text-[11px] font-semibold transition ${
                      scheduleMode !== 'stopwatch' && durationMinutes === mins
                        ? 'bg-white text-[#E11D48] shadow-2xs ring-1 ring-rose-900/[0.06]'
                        : 'text-[#6E5361] hover:text-[#2A1822]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setScheduleMode('stopwatch')}
                  title="Open-ended Flow stopwatch (no fixed duration)"
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    scheduleMode === 'stopwatch'
                      ? 'bg-white text-[#E11D48] shadow-2xs ring-1 ring-rose-900/[0.06]'
                      : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  <Timer className="h-3 w-3" />
                  <span>Open</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="flex items-center gap-1 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/80 px-2.5 py-2 text-xs font-medium text-[#6E5361] transition hover:border-rose-300/80 hover:bg-white hover:text-[#2A1822]"
              aria-expanded={isExpanded}
            >
              <CalendarClock className="h-3.5 w-3.5 text-[#E11D48]" />
              <span>{isExpanded ? 'Less' : 'Schedule & Steps'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleSubmit}
              disabled={
                !title.trim() ||
                (scheduleMode === 'window' &&
                  parsedQuickAdd.timerMode !== 'stopwatch' &&
                  !parsedQuickAdd.startHHMM &&
                  !timeValidation.valid)
              }
              className="flex items-center gap-1.5 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(225,29,72,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] transition hover:bg-[#E11D48] disabled:cursor-not-allowed disabled:bg-rose-100 disabled:text-rose-300 disabled:shadow-none sm:text-sm"
            >
              <span>Add Block</span>
            </motion.button>
          </div>
        </div>

        {/* Live Smart Quick-Add Preview Badge */}
        <AnimatePresence initial={false}>
          {parsedQuickAdd.hasTokens && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-200/80 bg-[#FFF2F6] px-3 py-2 text-[11px] text-[#2A1822] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
            >
              <span className="inline-flex items-center gap-1 font-semibold text-[#E11D48]">
                <Sparkles className="h-3 w-3" />
                Smart Add:
              </span>
              <span className="font-semibold text-[#2A1822]">
                &ldquo;{parsedQuickAdd.cleanTitle}&rdquo;
              </span>
              {parsedQuickAdd.startHHMM && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-lg border border-rose-200/80 bg-white px-2 py-0.5 font-[family-name:var(--font-mono)] font-semibold text-[#E11D48] shadow-2xs"
                >
                  {formatTimeDisplay(
                    combineDateAndTimeToIso(selectedDate, parsedQuickAdd.startHHMM),
                    use12Hour
                  )}
                </motion.span>
              )}
              {parsedQuickAdd.timerMode === 'stopwatch' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-0.5 font-[family-name:var(--font-mono)] font-semibold text-[#E11D48] shadow-2xs"
                >
                  <Timer className="h-2.5 w-2.5" />
                  Flow · Open
                </motion.span>
              )}
              {parsedQuickAdd.durationMinutes && parsedQuickAdd.timerMode !== 'stopwatch' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-lg border border-rose-900/[0.08] bg-white px-2 py-0.5 font-[family-name:var(--font-mono)] font-semibold text-[#2A1822] shadow-2xs"
                >
                  {formatDuration(parsedQuickAdd.durationMinutes)}
                </motion.span>
              )}
              {parsedQuickAdd.category && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-900/[0.08] bg-white px-2 py-0.5 font-medium text-[#2A1822] shadow-2xs"
                >
                  <Tag className="h-2.5 w-2.5 text-[#E11D48]" />
                  {parsedQuickAdd.category}
                </motion.span>
              )}
              {parsedQuickAdd.priority && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-lg border border-rose-200/80 bg-white px-2 py-0.5 font-bold uppercase text-[#BE185D] shadow-2xs"
                >
                  {parsedQuickAdd.priority}
                </motion.span>
              )}
              {parsedQuickAdd.energy && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-lg border border-pink-200/80 bg-white px-2 py-0.5 font-medium capitalize text-[#9D174D] shadow-2xs"
                >
                  {parsedQuickAdd.energy}
                </motion.span>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expanded Options: Description, Category, Time-Block Picker, Inline Sub-tasks */}
        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 space-y-4 border-t border-rose-100/80 pt-3.5">
                {/* Description & Category Row */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional notes, goal, or deliverables..."
                    className="w-full rounded-xl border border-rose-900/[0.1] bg-[#FFF9FB] px-3 py-2 text-sm text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-300 focus:bg-white focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="mr-0.5 h-3.5 w-3.5 text-[#9D7688]" />
                    {CATEGORY_PRESETS.map((cat) => {
                      const active = category === cat.label;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.label)}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                            active
                              ? `${cat.pillBg} ${cat.pillText} ${cat.pillBorder} shadow-2xs`
                              : 'border-rose-900/[0.08] bg-white text-[#6E5361] hover:bg-[#FFF2F6]'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${cat.dot}`} />
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Time-Blocking Controls (FR-06, FR-07, FR-08) */}
                <div className="rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/65 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex flex-wrap rounded-lg border border-rose-900/[0.08] bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setScheduleMode('window')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          scheduleMode === 'window'
                            ? 'bg-[#E11D48] text-white shadow-2xs'
                            : 'text-[#6E5361] hover:text-[#2A1822]'
                        }`}
                      >
                        Start – End Time
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleMode('duration')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                          scheduleMode === 'duration'
                            ? 'bg-[#E11D48] text-white shadow-2xs'
                            : 'text-[#6E5361] hover:text-[#2A1822]'
                        }`}
                      >
                        Fixed Duration
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleMode('stopwatch')}
                        className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-semibold transition ${
                          scheduleMode === 'stopwatch'
                            ? 'bg-[#E11D48] text-white shadow-2xs'
                            : 'text-[#6E5361] hover:text-[#2A1822]'
                        }`}
                      >
                        <Timer className="h-3.5 w-3.5" />
                        <span>Open (Stopwatch)</span>
                      </button>
                    </div>

                    {/* Quick Duration Presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-[#6E5361]">Quick block:</span>
                      {DURATION_PRESETS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => handleSelectDurationPreset(mins)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            scheduleMode !== 'stopwatch' && durationMinutes === mins
                              ? 'border-rose-300 bg-rose-50 text-[#BE185D]'
                              : 'border-rose-900/[0.08] bg-white text-[#6E5361] hover:border-rose-300'
                          }`}
                        >
                          {formatDuration(mins)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {scheduleMode === 'stopwatch' ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2.5 rounded-lg border border-rose-200/75 bg-white/85 px-3 py-2 text-xs text-[#6E5361]">
                      <Timer className="h-4 w-4 shrink-0 text-[#E11D48]" />
                      <span>
                        <strong className="font-semibold text-[#2A1822]">Open-ended Flow mode:</strong>{' '}
                        count up freely without predicting end time. You can optionally log the actual clock window to your Hourly Timeline when finished.
                      </span>
                    </div>
                  ) : scheduleMode === 'window' ? (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[#6E5361]">
                        <span>Start</span>
                        <input
                          type="time"
                          value={startHHMM}
                          onChange={(e) => handleStartChange(e.target.value)}
                          className="rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#2A1822] focus:border-rose-400 focus:outline-none"
                        />
                      </label>

                      <span className="text-rose-300">→</span>

                      <label className="flex items-center gap-2 text-xs font-medium text-[#6E5361]">
                        <span>End</span>
                        <input
                          type="time"
                          value={endHHMM}
                          onChange={(e) => handleEndChange(e.target.value)}
                          className="rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#2A1822] focus:border-rose-400 focus:outline-none"
                        />
                      </label>

                      {timeValidation.valid && candidateStartIso && candidateEndIso && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-900/[0.08] bg-white px-2.5 py-1 text-xs font-medium text-[#6E5361]">
                          <Clock className="h-3.5 w-3.5 text-[#E11D48]" />
                          <span>{formatTimeRange(candidateStartIso, candidateEndIso, use12Hour)}</span>
                          <span className="text-rose-300">·</span>
                          <span className="font-semibold text-[#E11D48]">
                            {formatDuration(timeValidation.durationMinutes)}
                          </span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[#6E5361]">
                        <span>Custom minutes:</span>
                        <input
                          type="number"
                          min={1}
                          max={480}
                          value={durationMinutes}
                          onChange={(e) =>
                            setDurationMinutes(Math.max(1, Math.min(480, Number(e.target.value) || 1)))
                          }
                          className="w-20 rounded-lg border border-rose-900/[0.1] bg-white px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#2A1822] focus:border-rose-400 focus:outline-none"
                        />
                      </label>
                      <span className="text-xs text-[#6E5361]">
                        Unscheduled flexible block ({formatDuration(durationMinutes)})
                      </span>
                    </div>
                  )}

                  {/* End > Start Validation Error (FR-08) */}
                  {!timeValidation.valid && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{timeValidation.error}</span>
                    </div>
                  )}

                  {/* Schedule Overlap Warning (FR-08) */}
                  {timeValidation.valid && overlappingTasks.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-800">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          Overlaps with{' '}
                          <strong>
                            {overlappingTasks.map((t) => `"${t.title}"`).join(', ')}
                          </strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAutoFitNextSlot}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300/80 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                      >
                        <Sparkles className="h-3 w-3" />
                        Auto-fit next slot
                      </button>
                    </div>
                  )}

                  {/* Optional Priority, Energy & Recurrence Selectors */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-rose-900/[0.08] pt-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-[#6E5361]">
                        <Repeat className="h-3.5 w-3.5 text-[#9D7688]" />
                        Repeat:
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {RECURRENCE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setRecurrence(opt.value)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                              recurrence === opt.value
                                ? 'border-rose-300 bg-rose-50 text-[#BE185D]'
                                : 'border-rose-900/[0.08] bg-white text-[#6E5361] hover:border-rose-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-rose-900/[0.08] bg-white p-0.5">
                        {PRIORITY_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPriority(opt.id)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                              priority === opt.id
                                ? 'bg-[#E11D48] text-white'
                                : 'text-[#6E5361] hover:text-[#2A1822]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>

                      <div className="inline-flex rounded-lg border border-rose-900/[0.08] bg-white p-0.5">
                        {ENERGY_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setEnergy(opt.id)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                              energy === opt.id
                                ? 'bg-[#DB2777] text-white'
                                : 'text-[#6E5361] hover:text-[#2A1822]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline Sub-task Builder */}
                <div className="space-y-2">
                  {draftSubtasks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draftSubtasks.map((sub, idx) => (
                        <span
                          key={`${sub}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-900/[0.08] bg-[#FFF2F6] px-2.5 py-1 text-xs font-medium text-[#2A1822]"
                        >
                          <span className="text-[#9D7688]">{idx + 1}.</span>
                          <span>{sub}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove planned sub-task"
                            className="text-[#9D7688] hover:text-[#E11D48]"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={subtaskInput}
                      onChange={(e) => setSubtaskInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleAddDraftSubtask();
                        }
                      }}
                      placeholder="Optional: break into sub-tasks (type a step and press Enter)..."
                      className="flex-1 rounded-xl border border-dashed border-rose-200 bg-transparent px-3 py-1.5 text-xs text-[#2A1822] placeholder:text-[#9D7688] focus:border-rose-400 focus:outline-none sm:text-sm"
                    />
                    {subtaskInput.trim() && (
                      <button
                        type="button"
                        onClick={handleAddDraftSubtask}
                        className="rounded-lg bg-[#FFF2F6] px-3 py-1.5 text-xs font-semibold text-[#2A1822] transition hover:bg-rose-100"
                      >
                        + Step
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

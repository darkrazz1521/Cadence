import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarPlus, Search, X } from 'lucide-react';
import { CATEGORY_PRESETS } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { computeOverlapMap } from '../../utils/timeUtils';
import { TaskRow } from './TaskRow';

const STATUS_TABS = [
  { id: 'all', label: 'All Blocks' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
];

export function TaskList({ onEditTask, onFocusComposer }) {
  const tasks = useTaskStore((s) => s.tasks);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const statusFilter = useTaskStore((s) => s.statusFilter);
  const setStatusFilter = useTaskStore((s) => s.setStatusFilter);
  const categoryFilter = useTaskStore((s) => s.categoryFilter);
  const setCategoryFilter = useTaskStore((s) => s.setCategoryFilter);
  const searchQuery = useTaskStore((s) => s.searchQuery);
  const setSearchQuery = useTaskStore((s) => s.setSearchQuery);

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const overlapMap = useMemo(() => computeOverlapMap(dateTasks), [dateTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return dateTasks
      .filter((task) => {
        if (statusFilter === 'active' && task.status === 'completed') return false;
        if (statusFilter === 'completed' && task.status !== 'completed') return false;
        if (categoryFilter !== 'all' && task.category !== categoryFilter) return false;
        if (q) {
          const inTitle = task.title.toLowerCase().includes(q);
          const inDesc = (task.description || '').toLowerCase().includes(q);
          const inSubs = task.subtasks.some((s) => s.title.toLowerCase().includes(q));
          if (!inTitle && !inDesc && !inSubs) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Active/in-progress & pending appear before completed; scheduled sorted chronologically
        const aDone = a.status === 'completed' ? 1 : 0;
        const bDone = b.status === 'completed' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;

        if (a.scheduledStart && b.scheduledStart) {
          return new Date(a.scheduledStart).getTime() - new Date(b.scheduledStart).getTime();
        }
        if (a.scheduledStart) return -1;
        if (b.scheduledStart) return 1;
        return 0;
      });
  }, [dateTasks, statusFilter, categoryFilter, searchQuery]);

  const counts = useMemo(
    () => ({
      all: dateTasks.length,
      active: dateTasks.filter((t) => t.status !== 'completed').length,
      completed: dateTasks.filter((t) => t.status === 'completed').length,
    }),
    [dateTasks]
  );

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Status Tabs with Smooth Sliding Pill */}
        <div className="inline-flex items-center gap-0.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="taskStatusTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="cadence-surface absolute inset-0 rounded-lg"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px] tabular-nums ${
                      active ? 'bg-rose-50 text-[#E11D48]' : 'bg-rose-200/50 text-[#6E5361]'
                    }`}
                  >
                    {counts[tab.id]}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Category Pills + Search */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-1 sm:justify-end">
          <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5 sm:overflow-visible sm:pb-0">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                categoryFilter === 'all'
                  ? 'bg-[#2A1822] text-white shadow-2xs'
                  : 'text-[#6E5361] hover:bg-[#FFF2F6] hover:text-[#2A1822]'
              }`}
            >
              All tags
            </button>
            {CATEGORY_PRESETS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  setCategoryFilter(categoryFilter === cat.label ? 'all' : cat.label)
                }
                className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  categoryFilter === cat.label
                    ? `${cat.pillBg} ${cat.pillText} ${cat.pillBorder} shadow-2xs`
                    : 'border-transparent text-[#6E5361] hover:bg-[#FFF2F6] hover:text-[#2A1822]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[180px] max-w-xs flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9D7688]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="w-full rounded-xl border border-rose-900/[0.09] bg-white py-1.5 pl-8 pr-7 text-xs text-[#2A1822] shadow-[0_1px_2px_rgba(42,24,34,0.03)] placeholder:text-[#9D7688] transition focus:border-rose-400/75 focus:ring-2 focus:ring-rose-500/10 focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9D7688] hover:text-[#2A1822]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Task Stream */}
      {filteredTasks.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="cadence-surface flex flex-col items-center justify-center rounded-2xl border-dashed border-rose-900/[0.12] px-6 py-14 text-center"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF2F6] text-[#E11D48] ring-1 ring-rose-500/15">
            <CalendarPlus className="h-5 w-5" />
          </div>
          <h3 className="mt-3 font-[family-name:var(--font-display)] text-sm font-semibold text-[#2A1822]">
            {dateTasks.length === 0
              ? 'No time blocks planned for this day yet'
              : 'No tasks match your current filters'}
          </h3>
          <p className="mt-1 max-w-sm text-xs text-[#6E5361]">
            {dateTasks.length === 0
              ? 'Break your next goal into clear sub-tasks and lock in a focused time block above.'
              : 'Try clearing the search query or switching status and tag filters.'}
          </p>
          {dateTasks.length === 0 ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onFocusComposer}
              className="mt-4 rounded-xl bg-[#2A1822] px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_16px_-4px_rgba(225,29,72,0.28)] transition hover:bg-[#E11D48]"
            >
              Plan First Block
            </motion.button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setCategoryFilter('all');
                setSearchQuery('');
              }}
              className="mt-4 rounded-xl border border-rose-900/[0.1] bg-white px-4 py-2 text-xs font-semibold text-[#2A1822] shadow-2xs transition hover:bg-[#FFF2F6]"
            >
              Reset Filters
            </button>
          )}
        </motion.div>
      ) : (
        <div className="space-y-3">
          <AnimatePresence initial={false}>
            {filteredTasks.map((task, idx) => (
              <TaskRow
                key={task.id}
                index={idx}
                task={task}
                overlaps={overlapMap[task.id] || []}
                onEdit={onEditTask}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

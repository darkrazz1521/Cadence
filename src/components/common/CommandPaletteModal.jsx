import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Bookmark,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  CornerDownLeft,
  Download,
  Inbox,
  LayoutGrid,
  Moon,
  Play,
  Plus,
  Search,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react';
import { getCategoryStyle } from '../../constants/defaults';
import { useTaskStore } from '../../store/useTaskStore';
import { downloadDailyIcs } from '../../utils/calendarExportUtils';
import { formatDuration } from '../../utils/timeUtils';

export function CommandPaletteModal({ onFocusComposer, onEditTask }) {
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [notice, setNotice] = useState(null);

  const tasks = useTaskStore((s) => s.tasks);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const templates = useTaskStore((s) => s.templates);
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const setCommandPaletteOpen = useTaskStore((s) => s.setCommandPaletteOpen);
  const setActiveView = useTaskStore((s) => s.setActiveView);
  const setSummaryTab = useTaskStore((s) => s.setSummaryTab);
  const setInboxOpen = useTaskStore((s) => s.setInboxOpen);
  const setTemplatesOpen = useTaskStore((s) => s.setTemplatesOpen);
  const setAutoPlanOpen = useTaskStore((s) => s.setAutoPlanOpen);
  const setShutdownOpen = useTaskStore((s) => s.setShutdownOpen);
  const exportAllBackup = useTaskStore((s) => s.exportAllBackup);
  const startFocus = useTaskStore((s) => s.startFocus);
  const applyTemplate = useTaskStore((s) => s.applyTemplate);

  const closePalette = () => setCommandPaletteOpen(false);

  useEffect(() => {
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
  }, []);

  const dateTasks = useMemo(
    () => tasks.filter((t) => t.dateKey === selectedDate),
    [tasks, selectedDate]
  );

  const allItems = useMemo(() => {
    const quickActions = [
      {
        id: 'act_workspace',
        group: 'Navigation & Actions',
        title: 'Switch to Workspace View',
        subtitle: 'Tasks & Daily Schedule',
        shortcut: '1',
        icon: LayoutGrid,
        run: () => {
          setActiveView('workspace');
          closePalette();
        },
      },
      {
        id: 'act_timeline',
        group: 'Navigation & Actions',
        title: 'Switch to Hourly Timeline',
        subtitle: 'Hour-by-hour calendar blocks',
        shortcut: '2',
        icon: CalendarClock,
        run: () => {
          setActiveView('timeline');
          closePalette();
        },
      },
      {
        id: 'act_summary',
        group: 'Navigation & Actions',
        title: "Open Today's Summary",
        subtitle: 'Daily execution metrics & block log',
        shortcut: '3',
        icon: BarChart3,
        run: () => {
          setSummaryTab('today');
          setActiveView('summary');
          closePalette();
        },
      },
      {
        id: 'act_trends',
        group: 'Navigation & Actions',
        title: 'Open Weekly & Trends Analytics',
        subtitle: '90-day focus heatmap, 7-day chart & category goals',
        icon: TrendingUp,
        run: () => {
          setSummaryTab('trends');
          setActiveView('summary');
          closePalette();
        },
      },
      {
        id: 'act_new_task',
        group: 'Navigation & Actions',
        title: 'New Task in Composer',
        subtitle: 'Supports smart shorthand like "DSA 5pm 60m #study"',
        shortcut: 'N',
        icon: Plus,
        run: () => {
          closePalette();
          onFocusComposer?.();
        },
      },
      {
        id: 'act_inbox',
        group: 'Navigation & Actions',
        title: 'Open Brain Dump Inbox',
        subtitle: `${inboxTasks.length} unscheduled item${inboxTasks.length === 1 ? '' : 's'}`,
        shortcut: 'I',
        icon: Inbox,
        run: () => {
          closePalette();
          setInboxOpen(true);
        },
      },
      {
        id: 'act_templates',
        group: 'Navigation & Actions',
        title: 'Open Routine Templates',
        subtitle: `${templates.length} saved template${templates.length === 1 ? '' : 's'}`,
        icon: Bookmark,
        run: () => {
          closePalette();
          setTemplatesOpen(true);
        },
      },
      {
        id: 'act_export_ics',
        group: 'Navigation & Actions',
        title: `Export Day Calendar (.ics) for ${selectedDate}`,
        subtitle: 'Download scheduled time-blocks for Google / Apple Calendar',
        icon: CalendarPlus,
        run: () => {
          const result = downloadDailyIcs(dateTasks, selectedDate);
          if (result.downloaded) {
            closePalette();
          } else {
            setNotice('No timed clock blocks scheduled on this date to export.');
          }
        },
      },
      {
        id: 'act_autoplan',
        group: 'Navigation & Actions',
        title: 'Auto-Plan My Day',
        subtitle: 'Fit unscheduled tasks into open timeline gaps by Priority & Energy',
        icon: Wand2,
        run: () => {
          closePalette();
          setAutoPlanOpen(true);
        },
      },
      {
        id: 'act_shutdown',
        group: 'Navigation & Actions',
        title: 'Start End-of-Day Shutdown Ritual',
        subtitle: 'Review day summary, triage unfinished blocks & log reflection',
        icon: Moon,
        run: () => {
          closePalette();
          setShutdownOpen(true);
        },
      },
      {
        id: 'act_backup_json',
        group: 'Navigation & Actions',
        title: 'Export Full Backup (.json)',
        subtitle: 'Download all tasks, templates, goals & daily reflections',
        icon: Download,
        run: async () => {
          await exportAllBackup('json');
          closePalette();
        },
      },
      {
        id: 'act_backup_csv',
        group: 'Navigation & Actions',
        title: 'Export All Tasks (.csv)',
        subtitle: 'Download spreadsheet of tasks & logged focus seconds',
        icon: Download,
        run: async () => {
          await exportAllBackup('csv');
          closePalette();
        },
      },
    ];

    const taskItems = dateTasks.map((task) => {
      const catStyle = getCategoryStyle(task.category);
      const isDone = task.status === 'completed';
      return {
        id: `task_${task.id}`,
        group: 'Scheduled & Flexible Tasks',
        title: task.title,
        subtitle: `${task.category} · ${
          task.timerMode === 'stopwatch' ? 'Flow / Open' : formatDuration(task.durationMinutes)
        } · ${isDone ? 'Completed (Edit)' : 'Enter to start Focus'}`,
        dotClass: catStyle.dot,
        icon: isDone ? CheckCircle2 : Play,
        run: () => {
          closePalette();
          if (isDone) {
            onEditTask?.(task);
          } else {
            startFocus(task.id);
          }
        },
      };
    });

    const inboxItems = inboxTasks.map((task) => ({
      id: `inbox_${task.id}`,
      group: 'Brain Dump Inbox',
      title: task.title,
      subtitle: `${task.category} · ${
        task.timerMode === 'stopwatch' ? 'Flow / Open' : formatDuration(task.durationMinutes)
      } · Unscheduled`,
      icon: Inbox,
      run: () => {
        closePalette();
        setInboxOpen(true);
      },
    }));

    const templateItems = templates.map((tpl) => ({
      id: `tpl_${tpl.id}`,
      group: 'Apply Routine Template',
      title: `Apply "${tpl.name}"`,
      subtitle: `${tpl.items?.length || 0} tasks -> apply to ${selectedDate}`,
      icon: Bookmark,
      run: async () => {
        await applyTemplate(tpl.id, selectedDate);
        closePalette();
      },
    }));

    return [...quickActions, ...taskItems, ...inboxItems, ...templateItems];
  }, [
    dateTasks,
    inboxTasks,
    templates,
    selectedDate,
    setActiveView,
    setSummaryTab,
    setInboxOpen,
    setTemplatesOpen,
    setAutoPlanOpen,
    setShutdownOpen,
    exportAllBackup,
    startFocus,
    applyTemplate,
    onFocusComposer,
    onEditTask,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    return allItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length === 0 ? 0 : (prev + 1) % filteredItems.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filteredItems.length === 0
          ? 0
          : (prev - 1 + filteredItems.length) % filteredItems.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[selectedIndex];
      if (target) target.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePalette();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#2A1822]/20 px-4 pt-16 backdrop-blur-sm sm:pt-24"
      onClick={closePalette}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: -6 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="cadence-surface-elevated w-full max-w-xl overflow-hidden rounded-2xl bg-[#FFF9FB]/95 backdrop-blur-xl"
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 border-b border-rose-100/80 bg-white/75 px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#E11D48]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setNotice(null);
              setQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tasks, start focus, switch views, or apply a routine..."
            className="w-full bg-transparent text-sm text-[#2A1822] placeholder:text-[#9D7688] outline-none"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-[#9D7688] transition hover:bg-[#FFF2F6] hover:text-[#2A1822]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {notice && (
          <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800">
            {notice}
          </div>
        )}

        {/* Result List */}
        <div className="max-h-80 overflow-y-auto bg-white/60 p-2">
          {filteredItems.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#9D7688]">
              No matching tasks, templates, or commands.
            </p>
          ) : (
            <ul role="listbox" className="space-y-1">
              {filteredItems.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => item.run()}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-all duration-150 ${
                        active
                          ? 'bg-[#FFF2F6] text-[#2A1822] ring-1 ring-rose-400/35 shadow-2xs'
                          : 'text-[#6E5361] hover:bg-white/80 hover:text-[#2A1822]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                            active
                              ? 'bg-[#E11D48] text-white shadow-2xs'
                              : 'bg-[#FFF2F6] text-[#9D7688]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            {item.dotClass && (
                              <span className={`h-2 w-2 shrink-0 rounded-full ${item.dotClass}`} />
                            )}
                            <span className="truncate text-xs font-semibold text-[#2A1822] sm:text-[13px]">
                              {item.title}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-[#6E5361]">
                            {item.group} · {item.subtitle}
                          </p>
                        </div>
                      </div>

                      {item.shortcut ? (
                        <kbd className="cadence-keycap shrink-0 text-[10px] text-[#2A1822]">
                          {item.shortcut}
                        </kbd>
                      ) : active ? (
                        <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-100/80 bg-[#FFF2F6]/70 px-4 py-2 text-[11px] text-[#6E5361]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">↑</kbd>
              <kbd className="cadence-keycap text-[10px]">↓</kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">Enter</kbd>
              <span>Run</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">Esc</kbd>
              <span>Close</span>
            </span>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">N</kbd> New
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">I</kbd> Inbox
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="cadence-keycap text-[10px]">1-3</kbd> Views
            </span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

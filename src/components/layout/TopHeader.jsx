import {
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  Bookmark,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  HardDrive,
  Inbox,
  Layers,
  LayoutList,
  Loader2,
  LogIn,
  LogOut,
  Maximize2,
  Moon,
  Pause,
  Play,
  Search,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { useNotificationStatus } from '../../hooks/useNotificationStatus';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import {
  formatActualSeconds,
  formatCountdown,
  formatDateHeading,
  formatDuration,
  getLocalDateKey,
  shiftDateKey,
} from '../../utils/timeUtils';

const VIEW_TABS = [
  { id: 'workspace', label: 'Workspace', icon: LayoutList },
  { id: 'timeline', label: 'Hourly Timeline', icon: CalendarClock },
  { id: 'summary', label: 'Day Summary', icon: BarChart3 },
];

export function TopHeader({ timerState }) {
  const selectedDate = useTaskStore((s) => s.selectedDate);
  const setSelectedDate = useTaskStore((s) => s.setSelectedDate);
  const activeView = useTaskStore((s) => s.activeView);
  const setActiveView = useTaskStore((s) => s.setActiveView);
  const tasks = useTaskStore((s) => s.tasks);
  const inboxTasks = useTaskStore((s) => s.inboxTasks);
  const setInboxOpen = useTaskStore((s) => s.setInboxOpen);
  const setTemplatesOpen = useTaskStore((s) => s.setTemplatesOpen);
  const setCommandPaletteOpen = useTaskStore((s) => s.setCommandPaletteOpen);
  const setShutdownOpen = useTaskStore((s) => s.setShutdownOpen);
  const isOnline = useTaskStore((s) => s.isOnline);
  const offlineQueueCount = useTaskStore((s) => s.offlineQueueCount);
  const isFlushingOffline = useTaskStore((s) => s.isFlushingOffline);
  const flushOfflineQueue = useTaskStore((s) => s.flushOfflineQueue);
  const preferences = useTaskStore((s) => s.preferences);
  const isLoadingTasks = useTaskStore((s) => s.isLoadingTasks);
  const isSyncing = useTaskStore((s) => s.isSyncing);
  const resetToGuestTasks = useTaskStore((s) => s.resetToGuestTasks);
  const toggleSoundEnabled = useTaskStore((s) => s.toggleSoundEnabled);
  const toggleTimeFormat = useTaskStore((s) => s.toggleTimeFormat);
  const setFocusOverlayOpen = useTaskStore((s) => s.setFocusOverlayOpen);
  const pauseFocus = useTaskStore((s) => s.pauseFocus);
  const resumeFocus = useTaskStore((s) => s.resumeFocus);

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const logout = useAuthStore((s) => s.logout);

  const { permission, requestPermission, isGranted, isDenied, isUnsupported } =
    useNotificationStatus();
  const { canInstall, promptInstall } = useInstallPrompt();

  const dateTasks = tasks.filter((t) => t.dateKey === selectedDate);
  const completedCount = dateTasks.filter((t) => t.status === 'completed').length;
  const totalPlannedMins = dateTasks.reduce(
    (sum, t) => sum + (Number(t.durationMinutes) || 0),
    0
  );
  const totalActualSecs = dateTasks.reduce(
    (sum, t) => sum + (Number(t.actualTimeSpentSeconds) || 0),
    0
  );

  const heading = formatDateHeading(selectedDate);
  const todayKey = getLocalDateKey(new Date());
  const isToday = selectedDate === todayKey;

  const { activeSession, activeTask, remainingMs } = timerState;
  const showMinimizedFocusPill = activeSession && activeTask && !activeSession.isOverlayOpen;
  const miniCountdown = formatCountdown(remainingMs).formatted;

  const handleLogout = async () => {
    await logout();
    resetToGuestTasks();
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-900/[0.07] bg-white/80 backdrop-blur-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* Primary Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        {/* Left: Brand & Date Navigation */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-[0_2px_8px_-1px_rgba(79,70,229,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="font-[family-name:var(--font-display)] text-base font-bold tracking-[-0.02em] text-slate-900">
                Cadence
              </span>
              <span className="hidden text-[11px] font-medium text-slate-400 sm:block">
                Time-Blocking Workspace
              </span>
            </div>
          </div>

          <div className="hidden h-5 w-px bg-slate-900/[0.08] sm:block" />

          <div className="flex items-center gap-0.5 rounded-full border border-slate-900/[0.07] bg-slate-100/75 p-0.5 shadow-[inset_0_1px_1px_rgba(15,23,42,0.03)]">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, -1))}
              aria-label="Previous day"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-slate-900 hover:shadow-xs"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-white hover:text-indigo-600 hover:shadow-2xs"
              title="Jump to Today"
            >
              <Calendar className="h-3.5 w-3.5 text-indigo-500" />
              <span className="font-semibold tracking-tight text-slate-900">{heading.relative}</span>
              <span className="text-slate-400">·</span>
              <span className="font-[family-name:var(--font-mono)] text-[11.5px] text-slate-500 tabular-nums">
                {heading.full}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, 1))}
              aria-label="Next day"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-slate-900 hover:shadow-xs"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!isToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="ml-0.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 transition hover:bg-indigo-100"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Right: Minimized Focus Pill, Preferences, Alerts & Account */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {showMinimizedFocusPill && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/90 py-1 pl-3 pr-1.5 shadow-xs"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeSession.status === 'running'
                    ? activeSession.phase === 'break'
                      ? 'animate-pulse bg-teal-500'
                      : 'animate-pulse bg-indigo-600'
                    : activeSession.status === 'completed_alert'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <span className="max-w-[120px] truncate text-xs font-medium text-indigo-950">
                {activeSession.phase === 'break' ? `Break · ${activeTask.title}` : activeTask.title}
              </span>
              <span className="font-[family-name:var(--font-mono)] text-xs font-semibold tabular-nums text-indigo-700">
                {activeSession.status === 'completed_alert' ? '00:00' : miniCountdown}
              </span>
              {activeSession.status === 'running' && (
                <button
                  type="button"
                  onClick={pauseFocus}
                  aria-label="Pause focus timer"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-indigo-700 shadow-xs transition hover:bg-indigo-100"
                >
                  <Pause className="h-3 w-3" />
                </button>
              )}
              {activeSession.status === 'paused' && (
                <button
                  type="button"
                  onClick={resumeFocus}
                  aria-label="Resume focus timer"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs transition hover:bg-indigo-700"
                >
                  <Play className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFocusOverlayOpen(true)}
                className="flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Focus</span>
              </button>
            </motion.div>
          )}

          {/* Grouped Secondary Utility Capsule (12h/24h · Sound · Alerts) */}
          <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-900/[0.07] bg-slate-100/75 p-0.5 shadow-[inset_0_1px_1px_rgba(15,23,42,0.03)]">
            <button
              type="button"
              onClick={toggleTimeFormat}
              className="rounded-full px-2.5 py-1 font-[family-name:var(--font-mono)] text-[11px] font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-2xs"
              title="Switch between 12-hour and 24-hour clock display"
            >
              {preferences.use12Hour ? '12h' : '24h'}
            </button>

            <span className="h-3 w-px bg-slate-900/[0.08]" />

            <button
              type="button"
              onClick={toggleSoundEnabled}
              aria-label={preferences.soundEnabled ? 'Mute timer chime' : 'Enable timer chime'}
              title={preferences.soundEnabled ? 'Completion chime: On' : 'Completion chime: Muted'}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                preferences.soundEnabled
                  ? 'text-slate-700 hover:bg-white hover:text-slate-900 hover:shadow-2xs'
                  : 'text-slate-400 hover:bg-white/70 hover:text-slate-600'
              }`}
            >
              {preferences.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">
                {preferences.soundEnabled ? 'Sound' : 'Muted'}
              </span>
            </button>

            {!isUnsupported && (
              <>
                <span className="h-3 w-px bg-slate-900/[0.08]" />
                <button
                  type="button"
                  onClick={permission === 'default' ? requestPermission : undefined}
                  disabled={isGranted || isDenied}
                  title={
                    isGranted
                      ? 'Browser notifications enabled'
                      : isDenied
                      ? 'Notifications blocked in browser settings — using in-app visual & audio alerts'
                      : 'Enable desktop browser notifications when a timer finishes'
                  }
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    isGranted
                      ? 'cursor-default bg-emerald-500/10 text-emerald-700'
                      : isDenied
                      ? 'cursor-default bg-amber-500/10 text-amber-700'
                      : 'text-indigo-700 hover:bg-white hover:shadow-2xs'
                  }`}
                >
                  {isGranted ? (
                    <BellRing className="h-3.5 w-3.5" />
                  ) : isDenied ? (
                    <BellOff className="h-3.5 w-3.5" />
                  ) : (
                    <Bell className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden lg:inline">
                    {isGranted ? 'Alerts On' : isDenied ? 'In-App Alerts' : 'Enable Alerts'}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Auth / Cloud Sync Account Controls */}
          {isAuthenticated && user ? (
            <div className="flex items-center gap-1.5 rounded-full border border-indigo-200/70 bg-indigo-50/70 py-1 pl-2.5 pr-1 shadow-[0_1px_2px_rgba(79,70,229,0.06)]">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                {isLoadingTasks || isSyncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-indigo-600" />
                )}
                <span className="max-w-[100px] truncate">{user.name}</span>
              </span>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign Out"
                className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 shadow-2xs ring-1 ring-slate-900/[0.05] transition hover:bg-rose-50 hover:text-rose-700"
              >
                <LogOut className="h-3 w-3" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition hover:-translate-y-px hover:bg-indigo-600 active:translate-y-0"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation Bar: Sliding Spring View Tabs + Quick Actions + Daily Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.05] bg-[#FAFAFC]/75 px-4 py-2 sm:px-6 lg:px-10">
        {/* Workspace / Hourly Timeline / Day Summary Switcher + Inbox, Routines, Command, Shutdown */}
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Workspace views"
            className="inline-flex items-center gap-0.5 rounded-xl border border-slate-900/[0.06] bg-slate-100/80 p-1"
          >
            {VIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeViewPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08),0_1px_2px_rgba(79,70,229,0.05)] ring-1 ring-slate-900/[0.04]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 transition-colors ${
                      active ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setInboxOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/[0.07] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-indigo-300/70 hover:text-indigo-700 hover:shadow-xs"
          >
            <Inbox className="h-3.5 w-3.5 text-indigo-500" />
            <span>Inbox</span>
            {inboxTasks.length > 0 && (
              <span className="rounded-full bg-indigo-50 px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px] font-bold text-indigo-700 tabular-nums">
                {inboxTasks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/[0.07] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-indigo-300/70 hover:text-indigo-700 hover:shadow-xs"
          >
            <Bookmark className="h-3.5 w-3.5 text-indigo-500" />
            <span>Routines</span>
          </button>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Open Command Palette (Ctrl+K or Cmd+K)"
            className="group inline-flex items-center gap-2 rounded-xl border border-slate-900/[0.08] bg-slate-50/90 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition duration-150 hover:-translate-y-px hover:border-slate-900/[0.14] hover:bg-white hover:text-slate-900 hover:shadow-xs active:translate-y-0"
          >
            <Search className="h-3.5 w-3.5 text-indigo-500 transition-transform group-hover:scale-105" />
            <span className="hidden md:inline">Command</span>
            <span className="inline-flex items-center gap-0.5">
              <kbd className="cadence-keycap rounded-[5px] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-semibold text-slate-500">
                Ctrl
              </kbd>
              <kbd className="cadence-keycap rounded-[5px] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-semibold text-slate-700">
                K
              </kbd>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShutdownOpen(true)}
            title="Guided End-of-Day Shutdown & Reflection"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-900/[0.07] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-indigo-300/70 hover:text-indigo-700 hover:shadow-xs"
          >
            <Moon className="h-3.5 w-3.5 text-indigo-500" />
            <span className="hidden sm:inline">Shutdown</span>
          </button>

          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install App</span>
            </button>
          )}
        </div>

        {/* Daily Metrics & Persistence Mode Pill */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <div className="hidden items-center gap-3 sm:flex">
            <span>
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-slate-900 tabular-nums">
                {completedCount}/{dateTasks.length}
              </strong>{' '}
              done
            </span>
            <span className="h-3 w-px bg-slate-900/[0.08]" />
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-slate-900 tabular-nums">
                {formatDuration(totalPlannedMins)}
              </strong>{' '}
              planned
            </span>
            <span className="h-3 w-px bg-slate-900/[0.08]" />
            <span>
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-indigo-600 tabular-nums">
                {formatActualSeconds(totalActualSecs)}
              </strong>{' '}
              focused
            </span>
          </div>

          {isAuthenticated ? (
            !isOnline || offlineQueueCount > 0 || isFlushingOffline ? (
              <button
                type="button"
                onClick={() => isOnline && flushOfflineQueue()}
                title={
                  !isOnline
                    ? 'You are offline. Changes are saved locally and will sync automatically when reconnected.'
                    : 'Click to sync queued offline changes now'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  !isOnline
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-indigo-200 bg-indigo-50 text-indigo-700'
                }`}
              >
                {!isOnline ? (
                  <>
                    <WifiOff className="h-3 w-3" />
                    <span>
                      {offlineQueueCount > 0
                        ? `Offline — ${offlineQueueCount} queued`
                        : 'Offline'}
                    </span>
                  </>
                ) : (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Syncing {offlineQueueCount} queued...</span>
                  </>
                )}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                <Cloud className="h-3 w-3" />
                <span>{isSyncing ? 'Syncing...' : 'Cloud Synced'}</span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
              <HardDrive className="h-3 w-3" />
              <span>Guest (Local)</span>
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

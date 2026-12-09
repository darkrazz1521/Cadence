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
  Settings,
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
  const openAccountSettings = useAuthStore((s) => s.openAccountSettings);
  const setAppScreen = useAuthStore((s) => s.setAppScreen);
  const logout = useAuthStore((s) => s.logout);

  const { permission, requestPermission, isGranted, isDenied, isUnsupported } =
    useNotificationStatus();
  const { canInstall, promptInstall } = useInstallPrompt();

  const dateTasks = tasks.filter((t) => t.dateKey === selectedDate);
  const completedCount = dateTasks.filter((t) => t.status === 'completed').length;
  const totalPlannedMins = dateTasks.reduce(
    (sum, t) => sum + (t.timerMode === 'stopwatch' ? 0 : Number(t.durationMinutes) || 0),
    0
  );
  const totalActualSecs = dateTasks.reduce(
    (sum, t) => sum + (Number(t.actualTimeSpentSeconds) || 0),
    0
  );

  const heading = formatDateHeading(selectedDate);
  const todayKey = getLocalDateKey(new Date());
  const isToday = selectedDate === todayKey;

  const { activeSession, activeTask, remainingMs, formatted } = timerState;
  const showMinimizedFocusPill = activeSession && activeTask && !activeSession.isOverlayOpen;
  const isStopwatchSession = activeSession?.timerMode === 'stopwatch';
  const miniClockText = formatted || formatCountdown(remainingMs).formatted;

  const handleLogout = async () => {
    await logout();
    resetToGuestTasks();
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-rose-900/[0.08] bg-[#FFF9FB]/82 backdrop-blur-xl shadow-[0_1px_2px_rgba(42,24,34,0.03)]">
      {/* Primary Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        {/* Left: Brand (clickable -> Home) & Date Navigation */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={() => setAppScreen('home')}
            title="Return to Cadence Home"
            className="group flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#F43F5E] to-[#DB2777] text-white shadow-[0_3px_10px_-2px_rgba(225,29,72,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] transition-transform duration-150 group-hover:scale-[1.03]">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <span className="font-[family-name:var(--font-display)] text-base font-bold tracking-[-0.025em] text-[#2A1822]">
                Cadence
              </span>
              <span className="hidden text-[11px] font-medium text-[#6E5361] sm:block">
                Time-Blocking Workspace
              </span>
            </div>
          </button>

          <div className="hidden h-5 w-px bg-rose-900/[0.09] sm:block" />

          <div className="flex items-center gap-0.5 rounded-full border border-rose-900/[0.08] bg-[#FFF2F6]/85 p-0.5 shadow-[inset_0_1px_1px_rgba(42,24,34,0.025)]">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, -1))}
              aria-label="Previous day"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#6E5361] transition hover:bg-white hover:text-[#2A1822] hover:shadow-xs"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[#6E5361] transition hover:bg-white hover:text-[#E11D48] hover:shadow-2xs"
              title="Jump to Today"
            >
              <Calendar className="h-3.5 w-3.5 text-[#E11D48]" />
              <span className="font-semibold tracking-tight text-[#2A1822]">{heading.relative}</span>
              <span className="text-rose-300">·</span>
              <span className="font-[family-name:var(--font-mono)] text-[11.5px] text-[#6E5361] tabular-nums">
                {heading.full}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateKey(selectedDate, 1))}
              aria-label="Next day"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#6E5361] transition hover:bg-white hover:text-[#2A1822] hover:shadow-xs"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {!isToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayKey)}
                className="ml-0.5 rounded-full bg-rose-100/80 px-2.5 py-1 text-[11px] font-semibold text-[#BE185D] transition hover:bg-rose-200/70"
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
              className="flex items-center gap-2 rounded-full border border-rose-200 bg-[#FFF2F6] py-1 pl-3 pr-1.5 shadow-xs"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeSession.status === 'running'
                    ? activeSession.phase === 'break'
                      ? 'animate-pulse bg-teal-500'
                      : 'animate-pulse bg-[#E11D48]'
                    : activeSession.status === 'completed_alert'
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <span className="max-w-[120px] truncate text-xs font-medium text-[#2A1822]">
                {activeSession.phase === 'break'
                  ? `Break · ${activeTask.title}`
                  : isStopwatchSession
                  ? `Flow · ${activeTask.title}`
                  : activeTask.title}
              </span>
              <span
                data-testid="header-mini-timer"
                className="font-[family-name:var(--font-mono)] text-xs font-semibold tabular-nums text-[#E11D48]"
              >
                {activeSession.status === 'completed_alert' ? '00:00' : miniClockText}
              </span>
              {activeSession.status === 'running' && (
                <button
                  type="button"
                  onClick={pauseFocus}
                  aria-label="Pause focus timer"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#E11D48] shadow-xs transition hover:bg-rose-50"
                >
                  <Pause className="h-3 w-3" />
                </button>
              )}
              {activeSession.status === 'paused' && (
                <button
                  type="button"
                  onClick={resumeFocus}
                  aria-label="Resume focus timer"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E11D48] text-white shadow-xs transition hover:bg-[#BE185D]"
                >
                  <Play className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setFocusOverlayOpen(true)}
                className="flex items-center gap-1 rounded-full bg-[#E11D48] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#BE185D]"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Focus</span>
              </button>
            </motion.div>
          )}

          {/* Grouped Secondary Utility Capsule (12h/24h · Sound · Alerts) */}
          <div className="inline-flex items-center gap-0.5 rounded-full border border-rose-900/[0.08] bg-[#FFF2F6]/85 p-0.5 shadow-[inset_0_1px_1px_rgba(42,24,34,0.025)]">
            <button
              type="button"
              onClick={toggleTimeFormat}
              className="rounded-full px-2.5 py-1 font-[family-name:var(--font-mono)] text-[11px] font-semibold text-[#6E5361] transition hover:bg-white hover:text-[#2A1822] hover:shadow-2xs"
              title="Switch between 12-hour and 24-hour clock display"
            >
              {preferences.use12Hour ? '12h' : '24h'}
            </button>

            <span className="h-3 w-px bg-rose-900/[0.09]" />

            <button
              type="button"
              onClick={toggleSoundEnabled}
              aria-label={preferences.soundEnabled ? 'Mute timer chime' : 'Enable timer chime'}
              title={preferences.soundEnabled ? 'Completion chime: On' : 'Completion chime: Muted'}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                preferences.soundEnabled
                  ? 'text-[#2A1822] hover:bg-white hover:text-[#E11D48] hover:shadow-2xs'
                  : 'text-[#9D7688] hover:bg-white/70 hover:text-[#6E5361]'
              }`}
            >
              {preferences.soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[#E11D48]" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">
                {preferences.soundEnabled ? 'Sound' : 'Muted'}
              </span>
            </button>

            {!isUnsupported && (
              <>
                <span className="h-3 w-px bg-rose-900/[0.09]" />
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
                      : 'text-[#E11D48] hover:bg-white hover:shadow-2xs'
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
            <div className="flex items-center gap-1 rounded-full border border-rose-200/80 bg-[#FFF2F6] p-1 shadow-[0_1px_2px_rgba(225,29,72,0.06)]">
              <button
                type="button"
                onClick={() => openAccountSettings('profile')}
                aria-label="Open account settings"
                title="Account & Backup Settings"
                className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold text-[#2A1822] transition hover:bg-white hover:text-[#E11D48]"
              >
                {isLoadingTasks || isSyncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E11D48]" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-[#E11D48]" />
                )}
                <span className="max-w-[100px] truncate">{user.name}</span>
                <Settings className="h-3 w-3 text-[#9D7688]" />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign Out"
                className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6E5361] shadow-2xs ring-1 ring-rose-900/[0.06] transition hover:bg-rose-50 hover:text-[#E11D48]"
              >
                <LogOut className="h-3 w-3" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="flex items-center gap-1.5 rounded-full bg-[#2A1822] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(42,24,34,0.18)] transition hover:-translate-y-px hover:bg-[#E11D48] active:translate-y-0"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation Bar: Sliding Spring View Tabs + Quick Actions + Daily Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-900/[0.06] bg-[#FFF9FB]/75 px-4 py-2 sm:px-6 lg:px-10">
        {/* Workspace / Hourly Timeline / Day Summary Switcher + Inbox, Routines, Command, Shutdown */}
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Workspace views"
            className="inline-flex items-center gap-0.5 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6] p-1"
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
                    active ? 'text-[#2A1822]' : 'text-[#6E5361] hover:text-[#2A1822]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeViewPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="cadence-surface absolute inset-0 rounded-lg"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 transition-colors ${
                      active ? 'text-[#E11D48]' : 'text-[#9D7688]'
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] shadow-[0_1px_2px_rgba(42,24,34,0.03)] transition hover:border-rose-300/80 hover:text-[#E11D48] hover:shadow-xs"
          >
            <Inbox className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Inbox</span>
            {inboxTasks.length > 0 && (
              <span className="rounded-full bg-rose-50 px-1.5 py-0.2 font-[family-name:var(--font-mono)] text-[10px] font-bold text-[#BE185D] tabular-nums">
                {inboxTasks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] shadow-[0_1px_2px_rgba(42,24,34,0.03)] transition hover:border-rose-300/80 hover:text-[#E11D48] hover:shadow-xs"
          >
            <Bookmark className="h-3.5 w-3.5 text-[#E11D48]" />
            <span>Routines</span>
          </button>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            title="Open Command Palette (Ctrl+K or Cmd+K)"
            className="group inline-flex items-center gap-2 rounded-xl border border-rose-900/[0.08] bg-[#FFF2F6]/70 px-3 py-1.5 text-xs font-medium text-[#6E5361] shadow-[0_1px_2px_rgba(42,24,34,0.03)] transition duration-150 hover:-translate-y-px hover:border-rose-300/80 hover:bg-white hover:text-[#2A1822] hover:shadow-xs active:translate-y-0"
          >
            <Search className="h-3.5 w-3.5 text-[#E11D48] transition-transform group-hover:scale-105" />
            <span className="hidden md:inline">Command</span>
            <span className="inline-flex items-center gap-0.5">
              <kbd className="cadence-keycap rounded-[5px] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-semibold text-[#6E5361]">
                Ctrl
              </kbd>
              <kbd className="cadence-keycap rounded-[5px] px-1.5 py-0.5 font-[family-name:var(--font-mono)] text-[10px] font-semibold text-[#2A1822]">
                K
              </kbd>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShutdownOpen(true)}
            title="Guided End-of-Day Shutdown & Reflection"
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-900/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A1822] shadow-[0_1px_2px_rgba(42,24,34,0.03)] transition hover:border-rose-300/80 hover:text-[#E11D48] hover:shadow-xs"
          >
            <Moon className="h-3.5 w-3.5 text-[#E11D48]" />
            <span className="hidden sm:inline">Shutdown</span>
          </button>

          {canInstall && (
            <button
              type="button"
              onClick={promptInstall}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-[#BE185D] transition hover:bg-rose-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install App</span>
            </button>
          )}
        </div>

        {/* Daily Metrics & Persistence Mode Pill */}
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#6E5361]">
          <div className="hidden items-center gap-3 sm:flex">
            <span>
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-[#2A1822] tabular-nums">
                {completedCount}/{dateTasks.length}
              </strong>{' '}
              done
            </span>
            <span className="h-3 w-px bg-rose-900/[0.09]" />
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#9D7688]" />
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-[#2A1822] tabular-nums">
                {formatDuration(totalPlannedMins)}
              </strong>{' '}
              planned
            </span>
            <span className="h-3 w-px bg-rose-900/[0.09]" />
            <span>
              <strong className="font-[family-name:var(--font-mono)] font-semibold text-[#E11D48] tabular-nums">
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
                    : 'border-rose-200 bg-rose-50 text-[#BE185D]'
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
            <button
              type="button"
              onClick={() => openAccountSettings('data')}
              aria-label="Open local backup and restore settings"
              title="Guest Mode (Local Storage) — Click to Export or Restore JSON Backups"
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-900/[0.09] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#6E5361] transition hover:border-rose-300 hover:bg-[#FFF2F6] hover:text-[#2A1822]"
            >
              <HardDrive className="h-3 w-3 text-[#E11D48]" />
              <span>Guest (Local)</span>
              <Settings className="h-2.5 w-2.5 text-[#9D7688]" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Loader2, RefreshCw, X } from 'lucide-react';
import { DayEndSummary } from './components/analytics/DayEndSummary';
import { ShutdownRitualModal } from './components/analytics/ShutdownRitualModal';
import { AccountSettingsModal } from './components/auth/AccountSettingsModal';
import { AuthPage } from './components/auth/AuthPage';
import { CommandPaletteModal } from './components/common/CommandPaletteModal';
import { FocusModeOverlay } from './components/focus/FocusModeOverlay';
import { HomePage } from './components/home/HomePage';
import { BrainDumpPanel } from './components/inbox/BrainDumpPanel';
import { TopHeader } from './components/layout/TopHeader';
import { AutoPlanModal } from './components/schedule/AutoPlanModal';
import { DaySchedulePanel } from './components/schedule/DaySchedulePanel';
import { HourlyTimelineView } from './components/schedule/HourlyTimelineView';
import { RolloverBanner } from './components/tasks/RolloverBanner';
import { TaskComposer } from './components/tasks/TaskComposer';
import { TaskEditModal } from './components/tasks/TaskEditModal';
import { TaskList } from './components/tasks/TaskList';
import { TemplatesModal } from './components/templates/TemplatesModal';
import { useCountdownTimer } from './hooks/useCountdownTimer';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useAuthStore } from './store/useAuthStore';
import { useTaskStore } from './store/useTaskStore';

export function App() {
  const timerState = useCountdownTimer();
  const [editingTask, setEditingTask] = useState(null);
  const composerInputRef = useRef(null);

  const activeView = useTaskStore((s) => s.activeView);
  const setActiveView = useTaskStore((s) => s.setActiveView);
  const isLoadingTasks = useTaskStore((s) => s.isLoadingTasks);
  const syncError = useTaskStore((s) => s.syncError);
  const clearSyncError = useTaskStore((s) => s.clearSyncError);
  const loadTasksForDate = useTaskStore((s) => s.loadTasksForDate);
  const setPrefilledSlot = useTaskStore((s) => s.setPrefilledSlot);
  const isInboxOpen = useTaskStore((s) => s.isInboxOpen);
  const isTemplatesOpen = useTaskStore((s) => s.isTemplatesOpen);
  const isCommandPaletteOpen = useTaskStore((s) => s.isCommandPaletteOpen);
  const isAutoPlanOpen = useTaskStore((s) => s.isAutoPlanOpen);
  const isShutdownOpen = useTaskStore((s) => s.isShutdownOpen);
  const setOnlineStatus = useTaskStore((s) => s.setOnlineStatus);
  const flushOfflineQueue = useTaskStore((s) => s.flushOfflineQueue);

  const appScreen = useAuthStore((s) => s.appScreen);
  const accountSettingsOpen = useAuthStore((s) => s.accountSettingsOpen);
  const initSession = useAuthStore((s) => s.initSession);

  useEffect(() => {
    const handleOnline = () => setOnlineStatus(true);
    const handleOffline = () => setOnlineStatus(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setOnlineStatus(typeof navigator !== 'undefined' ? navigator.onLine !== false : true);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnlineStatus]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const authenticated = await initSession();
      if (mounted && authenticated) {
        if (typeof navigator === 'undefined' || navigator.onLine !== false) {
          await flushOfflineQueue();
        }
        await loadTasksForDate();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [initSession, loadTasksForDate, flushOfflineQueue]);

  const handleFocusComposer = () => {
    const delayMs = activeView === 'workspace' ? 60 : 220;
    setActiveView('workspace');
    window.setTimeout(() => {
      composerInputRef.current?.focus();
      composerInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, delayMs);
  };

  const handleScheduleAtSlot = (slot) => {
    setPrefilledSlot(slot);
    setActiveView('workspace');
  };

  useGlobalShortcuts({
    isAppActive: appScreen === 'app',
    editingTask,
    onCloseEditingTask: () => setEditingTask(null),
    onFocusComposer: handleFocusComposer,
    isFocusOverlayOpen: Boolean(timerState.activeSession?.isOverlayOpen && timerState.activeTask),
  });

  return (
    <AnimatePresence mode="wait" initial={false}>
      {appScreen === 'home' && (
        <motion.div
          key="screen-home"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <HomePage />
        </motion.div>
      )}

      {appScreen === 'auth' && (
        <motion.div
          key="screen-auth"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <AuthPage />
        </motion.div>
      )}

      {appScreen === 'app' && (
        <motion.div
          key="screen-app"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="min-h-dvh flex flex-col"
        >
          <TopHeader timerState={timerState} />

          {/* Full-Width Responsive Fluid Workspace */}
          <main className="flex-1 w-full px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            {/* Cloud Sync Error / Retry Banner */}
            {syncError && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#E11D48]" />
                  <span>{syncError}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadTasksForDate()}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={clearSyncError}
                    aria-label="Dismiss error"
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Loading State on Initial Cloud Fetch */}
            {isLoadingTasks && (
              <div className="mb-4 flex items-center gap-2 text-xs font-medium text-[#E11D48]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Syncing schedule with cloud...</span>
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {activeView === 'workspace' && (
                <motion.div
                  key="view-workspace"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_400px]"
                >
                  <div className="min-w-0 space-y-6">
                    <RolloverBanner />
                    <TaskComposer inputRef={composerInputRef} />
                    <TaskList
                      onEditTask={(task) => setEditingTask(task)}
                      onFocusComposer={handleFocusComposer}
                    />
                  </div>

                  <div className="min-w-0 border-t border-rose-900/[0.07] pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                    <DaySchedulePanel onEditTask={(task) => setEditingTask(task)} />
                  </div>
                </motion.div>
              )}

              {activeView === 'timeline' && (
                <motion.div
                  key="view-timeline"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <HourlyTimelineView
                    onEditTask={(task) => setEditingTask(task)}
                    onScheduleAtSlot={handleScheduleAtSlot}
                  />
                </motion.div>
              )}

              {activeView === 'summary' && (
                <motion.div
                  key="view-summary"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <DayEndSummary onEditTask={(task) => setEditingTask(task)} />
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Edit & Reschedule Modal */}
          <AnimatePresence>
            {editingTask && (
              <TaskEditModal
                key={editingTask.id}
                task={editingTask}
                onClose={() => setEditingTask(null)}
              />
            )}
          </AnimatePresence>

          {/* Brain Dump Inbox Slide-Over Drawer */}
          <AnimatePresence>
            {isInboxOpen && <BrainDumpPanel variant="drawer" />}
          </AnimatePresence>

          {/* Daily Routine Templates Modal */}
          <AnimatePresence>{isTemplatesOpen && <TemplatesModal />}</AnimatePresence>

          {/* Auto-Plan My Day Modal */}
          <AnimatePresence>{isAutoPlanOpen && <AutoPlanModal />}</AnimatePresence>

          {/* Guided End-of-Day Shutdown Ritual */}
          <AnimatePresence>{isShutdownOpen && <ShutdownRitualModal />}</AnimatePresence>

          {/* Ctrl+K / Cmd+K Command Palette */}
          <AnimatePresence>
            {isCommandPaletteOpen && (
              <CommandPaletteModal
                onFocusComposer={handleFocusComposer}
                onEditTask={(task) => setEditingTask(task)}
              />
            )}
          </AnimatePresence>

          {/* Distraction-Free Focus Mode Overlay */}
          <AnimatePresence>
            {timerState.activeSession?.isOverlayOpen && timerState.activeTask && (
              <FocusModeOverlay timerState={timerState} />
            )}
          </AnimatePresence>

          {/* Account Settings & Data Portability Modal */}
          <AnimatePresence>
            {accountSettingsOpen && <AccountSettingsModal />}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default App;

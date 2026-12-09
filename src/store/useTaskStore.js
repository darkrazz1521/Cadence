import { create } from 'zustand';
import { CYCLE_PRESETS, DEFAULT_USER_ID } from '../constants/defaults';
import { storageService } from '../services/storageService';
import { stopAmbientSound, unlockAudio } from '../services/audioService';
import { generateId, sanitizeText } from '../utils/taskUtils';
import {
  combineDateAndTimeToIso,
  getLocalDateKey,
  shiftDateKey,
  suggestNextTimeSlot,
} from '../utils/timeUtils';
import { materializeGuestRecurringTasks } from '../utils/recurrenceUtils';
import { computeMultiDayAnalytics } from '../utils/weeklyAnalyticsUtils';
import {
  buildTaskBackupSignature,
  downloadCsvBackup,
  downloadJsonBackup,
  parseAndValidateJsonBackup,
} from '../utils/backupExportUtils';
import { useAuthStore } from './useAuthStore';

function isOfflineNetworkFailure(err) {
  return (
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    err?.status === 0
  );
}

function isCloudMode() {
  return Boolean(useAuthStore.getState().isAuthenticated);
}

function isServerTaskId(id) {
  return typeof id === 'string' && !id.startsWith('temp_') && !id.startsWith('task_');
}

function saveLocalAllIfGuest(tasks, inboxTasks) {
  if (!isCloudMode()) {
    storageService.saveLocalTasks([...tasks, ...inboxTasks]);
  }
}

function persistSessionAndReturn(activeSession) {
  storageService.saveActiveSession(activeSession);
  return { activeSession };
}

function computeCycleSplit(totalFocusMs, cyclePreset) {
  const preset = CYCLE_PRESETS[cyclePreset] || CYCLE_PRESETS.off;
  if (!preset.focusMinutes || cyclePreset === 'off') {
    return {
      phaseDurationMs: Math.max(1000, totalFocusMs),
      remainingFocusBudgetMs: 0,
    };
  }
  const maxRoundMs = preset.focusMinutes * 60 * 1000;
  const phaseDurationMs = Math.min(maxRoundMs, Math.max(1000, totalFocusMs));
  const remainingFocusBudgetMs = Math.max(0, totalFocusMs - phaseDurationMs);
  return { phaseDurationMs, remainingFocusBudgetMs };
}

function commitElapsedOnTasks(tasks, session, now = Date.now()) {
  if (
    !session ||
    session.status !== 'running' ||
    session.phase === 'break' ||
    !session.lastCommittedAt ||
    (session.timerMode !== 'stopwatch' && !session.endTime)
  ) {
    return { tasks, session, changedTask: null };
  }

  const effectiveNow =
    session.timerMode === 'stopwatch' ? now : Math.min(now, session.endTime);
  const elapsedMs = Math.max(0, effectiveNow - session.lastCommittedAt);
  const wholeSeconds = Math.floor(elapsedMs / 1000);

  if (wholeSeconds <= 0) {
    return { tasks, session, changedTask: null };
  }

  let changedTask = null;
  const nextTasks = tasks.map((task) => {
    if (task.id !== session.taskId) return task;
    changedTask = {
      ...task,
      actualTimeSpentSeconds: (Number(task.actualTimeSpentSeconds) || 0) + wholeSeconds,
    };
    return changedTask;
  });

  const nextSession = {
    ...session,
    lastCommittedAt: session.lastCommittedAt + wholeSeconds * 1000,
  };

  return { tasks: nextTasks, session: nextSession, changedTask };
}

function filterOutRecurringDuplicatesOnToday(yesterdayIncomplete, todayTasks) {
  const todayRecurringKeys = new Set(
    todayTasks
      .filter((t) => !t.isInbox)
      .map((t) => t.recurrenceSourceId || t.id)
      .filter(Boolean)
  );

  return yesterdayIncomplete.filter((task) => {
    if (!task.recurrence || task.recurrence === 'none') return true;
    const key = task.recurrenceSourceId || task.id;
    return !todayRecurringKeys.has(key);
  });
}

const initialAuth = useAuthStore.getState().isAuthenticated;
const initialAllLocal = initialAuth ? [] : storageService.loadLocalTasks();
const initialTodayKey = getLocalDateKey(new Date());
const initialYesterdayKey = shiftDateKey(initialTodayKey, -1);
const initialMaterialized = initialAuth
  ? { nextTasks: [] }
  : materializeGuestRecurringTasks(initialAllLocal, initialTodayKey);

if (!initialAuth && initialMaterialized.nextTasks !== initialAllLocal) {
  storageService.saveLocalTasks(initialMaterialized.nextTasks);
}

const initialDailyTasks = initialMaterialized.nextTasks.filter((t) => !t.isInbox);
const initialInboxTasks = initialMaterialized.nextTasks.filter((t) => t.isInbox);
const initialTemplates = initialAuth ? [] : storageService.loadLocalTemplates();
const initialGoals = initialAuth ? {} : storageService.loadLocalGoals();
const initialReflections = initialAuth ? {} : storageService.loadLocalReflections();
const initialOfflineQueue = storageService.loadOfflineQueue();
const initialPrefs = storageService.loadPreferences();
const initialScratchpad = storageService.loadScratchpad();
const initialRolloverDismissed = storageService.getRolloverDismissedDate();
const initialRawSession = storageService.loadActiveSession();

const initialRolloverTasks =
  !initialAuth && initialRolloverDismissed !== initialTodayKey
    ? filterOutRecurringDuplicatesOnToday(
        initialDailyTasks.filter(
          (t) => t.dateKey === initialYesterdayKey && t.status !== 'completed'
        ),
        initialDailyTasks.filter((t) => t.dateKey === initialTodayKey)
      )
    : [];

// Reconcile any elapsed time that passed while the browser was closed/reloading (SRS Sec. 5.3)
const reconciled = commitElapsedOnTasks(initialDailyTasks, initialRawSession, Date.now());
if (!initialAuth && reconciled.tasks !== initialDailyTasks) {
  storageService.saveLocalTasks([...reconciled.tasks, ...initialInboxTasks]);
}
if (reconciled.session !== initialRawSession) {
  storageService.saveActiveSession(reconciled.session);
}

export const useTaskStore = create((set, get) => ({
  tasks: reconciled.tasks,
  inboxTasks: initialInboxTasks,
  templates: initialTemplates,
  scratchpadNotes: initialScratchpad,
  rolloverTasks: initialRolloverTasks,
  rolloverDismissedDate: initialRolloverDismissed,
  activeSession: reconciled.session,
  selectedDate: initialTodayKey,
  activeView: 'workspace', // 'workspace' | 'timeline' | 'summary'
  statusFilter: 'all', // 'all' | 'active' | 'completed'
  categoryFilter: 'all',
  searchQuery: '',
  preferences: initialPrefs,

  // Phase 5 Drawer / Modal / Assignment States
  isInboxOpen: false,
  isTemplatesOpen: false,
  pendingInboxAssignId: null,
  templateNotice: null,

  // Phase 7 Analytics, Goals & Command Palette States
  summaryTab: 'today', // 'today' | 'trends'
  isCommandPaletteOpen: false,
  categoryGoals: initialGoals,
  multiDayAnalytics: null,
  isLoadingAnalytics: false,

  // Phase 8 Pro Timeline, Auto-Plan, Shutdown Ritual, Offline Queue & Google Calendar
  timelineMode: 'day', // 'day' | 'week'
  weekTasks: [],
  isLoadingWeek: false,
  isAutoPlanOpen: false,
  isShutdownOpen: false,
  reflectionsByDate: initialReflections,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  offlineQueueCount: initialOfflineQueue.length,
  isFlushingOffline: false,
  googleCalendarStatus: {
    configured: false,
    connected: false,
    email: null,
    message: '',
  },
  externalBusyEvents: [],

  // Cloud Sync UI States
  isLoadingTasks: false,
  isSyncing: false,
  syncError: null,
  prefilledSlot: null,

  setActiveView: (activeView) => set({ activeView }),
  setSummaryTab: (summaryTab) => set({ summaryTab }),
  setTimelineMode: (timelineMode) => set({ timelineMode }),
  setCommandPaletteOpen: (isCommandPaletteOpen) => set({ isCommandPaletteOpen }),
  setAutoPlanOpen: (isAutoPlanOpen) => set({ isAutoPlanOpen }),
  setShutdownOpen: (isShutdownOpen) => set({ isShutdownOpen }),
  setInboxOpen: (isInboxOpen) => set({ isInboxOpen }),
  setTemplatesOpen: (isTemplatesOpen) => set({ isTemplatesOpen, templateNotice: null }),
  setPendingInboxAssignId: (pendingInboxAssignId) => set({ pendingInboxAssignId }),
  clearTemplateNotice: () => set({ templateNotice: null }),
  clearSyncError: () => set({ syncError: null }),
  setPrefilledSlot: (prefilledSlot) => set({ prefilledSlot }),
  clearPrefilledSlot: () => set({ prefilledSlot: null }),

  setOnlineStatus: (online) => {
    const isNowOnline = Boolean(online);
    set({ isOnline: isNowOnline });
    if (isNowOnline && isCloudMode() && storageService.loadOfflineQueue().length > 0) {
      get().flushOfflineQueue();
    }
  },

  flushOfflineQueue: async () => {
    if (!isCloudMode() || get().isFlushingOffline) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const initialQueue = storageService.loadOfflineQueue();
    if (initialQueue.length === 0) {
      set({ offlineQueueCount: 0 });
      return;
    }

    set({ isFlushingOffline: true, syncError: null });
    const remaining = [...initialQueue];
    const tempToServerId = new Map();

    try {
      while (remaining.length > 0) {
        const op = remaining[0];
        if (op.type === 'create') {
          const saved = await storageService.createCloudTask(op.payload);
          if (op.tempId) {
            tempToServerId.set(op.tempId, saved.id);
          }
          set((state) => ({
            tasks: state.tasks.map((t) => (t.id === op.tempId ? saved : t)),
            inboxTasks: state.inboxTasks.map((t) => (t.id === op.tempId ? saved : t)),
            activeSession:
              state.activeSession?.taskId === op.tempId
                ? { ...state.activeSession, taskId: saved.id }
                : state.activeSession,
          }));
        } else if (op.type === 'update') {
          const resolvedId = tempToServerId.get(op.taskId) || op.taskId;
          if (isServerTaskId(resolvedId)) {
            const updated = await storageService.updateCloudTask(resolvedId, op.payload);
            set((state) => ({
              tasks: state.tasks.map((t) => (t.id === resolvedId || t.id === op.taskId ? updated : t)),
              inboxTasks: state.inboxTasks.map((t) =>
                t.id === resolvedId || t.id === op.taskId ? updated : t
              ),
            }));
          }
        } else if (op.type === 'delete') {
          const resolvedId = tempToServerId.get(op.taskId) || op.taskId;
          if (isServerTaskId(resolvedId)) {
            await storageService.deleteCloudTask(resolvedId);
          }
        }

        remaining.shift();
        storageService.saveOfflineQueue(remaining);
        set({ offlineQueueCount: remaining.length });
      }

      set({ isFlushingOffline: false, offlineQueueCount: 0 });
      await get().loadTasksForDate(get().selectedDate);
    } catch (err) {
      storageService.saveOfflineQueue(remaining);
      set({
        isFlushingOffline: false,
        offlineQueueCount: remaining.length,
        syncError: isOfflineNetworkFailure(err)
          ? null
          : err.message || 'Some queued offline changes failed to sync.',
      });
    }
  },

  loadReflection: async (dateKeyParam) => {
    const dateKey = dateKeyParam || get().selectedDate;
    if (!isCloudMode()) {
      const all = storageService.loadLocalReflections();
      set({ reflectionsByDate: all });
      return all[dateKey] || null;
    }

    try {
      const reflection = await storageService.fetchCloudReflection(dateKey);
      if (reflection) {
        set((state) => ({
          reflectionsByDate: { ...state.reflectionsByDate, [dateKey]: reflection },
        }));
      }
      return reflection;
    } catch {
      return get().reflectionsByDate[dateKey] || null;
    }
  },

  saveReflection: async (dateKeyParam, winOfDay) => {
    const dateKey = dateKeyParam || get().selectedDate;
    const dateTasks = get().tasks.filter((t) => !t.isInbox && t.dateKey === dateKey);
    const payload = {
      winOfDay: sanitizeText(winOfDay, 500),
      completedCount: dateTasks.filter((t) => t.status === 'completed').length,
      plannedCount: dateTasks.length,
      focusedSeconds: dateTasks.reduce(
        (sum, t) => sum + (Number(t.actualTimeSpentSeconds) || 0),
        0
      ),
    };

    if (!isCloudMode()) {
      const saved = storageService.saveLocalReflection(dateKey, payload);
      set((state) => ({
        reflectionsByDate: { ...state.reflectionsByDate, [dateKey]: saved },
      }));
      return saved;
    }

    set({ isSyncing: true, syncError: null });
    try {
      const saved = await storageService.upsertCloudReflection(dateKey, payload);
      set((state) => ({
        reflectionsByDate: { ...state.reflectionsByDate, [dateKey]: saved },
        isSyncing: false,
      }));
      return saved;
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Could not save daily reflection.',
      });
      return null;
    }
  },

  loadWeekTasks: async (anchorDateKey) => {
    const anchor = anchorDateKey || get().selectedDate;
    const [y, m, d] = anchor.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.getUTCDay(); // 0 Sun .. 6 Sat
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const mondayKey = shiftDateKey(anchor, mondayOffset);
    const sundayKey = shiftDateKey(mondayKey, 6);

    if (!isCloudMode()) {
      let localAll = storageService.loadLocalTasks();
      for (let i = 0; i < 7; i += 1) {
        const k = shiftDateKey(mondayKey, i);
        const res = materializeGuestRecurringTasks(localAll, k);
        localAll = res.nextTasks;
      }
      storageService.saveLocalTasks(localAll);
      const ranged = localAll.filter(
        (t) => !t.isInbox && t.dateKey >= mondayKey && t.dateKey <= sundayKey
      );
      set({ weekTasks: ranged, isLoadingWeek: false });
      return { mondayKey, sundayKey, tasks: ranged };
    }

    set({ isLoadingWeek: true });
    try {
      const ranged = await storageService.fetchCloudTasksRange(mondayKey, sundayKey);
      set({ weekTasks: ranged, isLoadingWeek: false });
      if (get().googleCalendarStatus?.connected) {
        get().loadExternalEvents({ startDate: mondayKey, endDate: sundayKey });
      }
      return { mondayKey, sundayKey, tasks: ranged };
    } catch (err) {
      set({
        isLoadingWeek: false,
        syncError: isOfflineNetworkFailure(err) ? null : err.message || 'Failed to load weekly view.',
      });
      return { mondayKey, sundayKey, tasks: [] };
    }
  },

  loadGoogleCalendarStatus: async () => {
    if (!isCloudMode()) {
      set({
        googleCalendarStatus: {
          configured: false,
          connected: false,
          email: null,
          message: 'Sign in to use Google Calendar sync',
        },
        externalBusyEvents: [],
      });
      return null;
    }
    try {
      const status = await storageService.fetchGoogleStatus();
      set({ googleCalendarStatus: status });
      if (status.configured && status.connected) {
        get().loadExternalEvents({ dateKey: get().selectedDate });
      } else {
        set({ externalBusyEvents: [] });
      }
      return status;
    } catch {
      return get().googleCalendarStatus;
    }
  },

  loadExternalEvents: async ({ dateKey, startDate, endDate } = {}) => {
    if (!isCloudMode()) return [];
    const targetDate = dateKey || get().selectedDate;
    try {
      const data = await storageService.fetchGoogleEvents({
        dateKey: targetDate,
        startDate,
        endDate,
      });
      set({
        googleCalendarStatus: {
          configured: Boolean(data.configured),
          connected: Boolean(data.connected),
          email: data.email || get().googleCalendarStatus?.email || null,
          message: data.message || '',
        },
        externalBusyEvents: Array.isArray(data.events) ? data.events : [],
      });
      return data.events || [];
    } catch {
      return [];
    }
  },

  connectGoogleCalendar: async () => {
    if (!isCloudMode()) return { ok: false, error: 'Sign in first.' };
    try {
      const res = await storageService.fetchGoogleAuthUrl();
      if (res?.url) {
        window.location.href = res.url;
        return { ok: true };
      }
      return { ok: false, error: 'Could not start Google OAuth flow.' };
    } catch (err) {
      return {
        ok: false,
        error: err.message || 'Google Calendar OAuth is not configured in server/.env.',
      };
    }
  },

  disconnectGoogleCalendar: async () => {
    if (!isCloudMode()) return;
    try {
      const res = await storageService.disconnectGoogleCalendar();
      set({
        googleCalendarStatus: {
          configured: Boolean(res.configured),
          connected: false,
          email: null,
          message: 'Disconnected Google Calendar',
        },
        externalBusyEvents: [],
      });
    } catch (err) {
      set({ syncError: err.message || 'Could not disconnect Google Calendar.' });
    }
  },

  commitAutoPlanProposals: (proposals = []) => {
    if (!Array.isArray(proposals) || proposals.length === 0) return;
    const selectedDate = get().selectedDate;
    for (const item of proposals) {
      if (item.source === 'inbox') {
        get().scheduleInboxItem(item.task.id, {
          dateKey: selectedDate,
          startHHMM: item.startHHMM,
          endHHMM: item.endHHMM,
          durationMinutes: item.durationMinutes,
        });
      } else {
        get().updateTask(item.task.id, {
          dateKey: selectedDate,
          scheduledStart: item.scheduledStart,
          scheduledEnd: item.scheduledEnd,
          durationMinutes: item.durationMinutes,
        });
      }
    }
  },

  exportAllBackup: async (format = 'json') => {
    const cloud = isCloudMode();
    let allTasks = [];
    let reflections = get().reflectionsByDate || {};

    if (cloud && get().isOnline) {
      try {
        const [cloudTasks, cloudReflections] = await Promise.all([
          storageService.fetchAllCloudTasksForBackup(),
          storageService.fetchCloudReflections(100),
        ]);
        allTasks = cloudTasks;
        reflections = {};
        for (const r of cloudReflections) {
          reflections[r.dateKey] = r;
        }
      } catch {
        allTasks = [...get().tasks, ...get().inboxTasks];
      }
    } else if (!cloud) {
      allTasks = storageService.loadLocalTasks();
      reflections = storageService.loadLocalReflections();
    } else {
      allTasks = [...get().tasks, ...get().inboxTasks];
    }

    if (format === 'csv') {
      return downloadCsvBackup(allTasks);
    }

    return downloadJsonBackup({
      tasks: allTasks.filter((t) => !t.isInbox),
      inboxTasks: allTasks.filter((t) => t.isInbox),
      templates: get().templates,
      reflections,
      categoryGoals: get().categoryGoals,
    });
  },

  restoreJsonBackup: async (rawText) => {
    let parsed;
    try {
      parsed = parseAndValidateJsonBackup(rawText);
    } catch (err) {
      return { ok: false, error: err.message || 'Invalid backup JSON file.' };
    }

    const incomingAllTasks = [...parsed.tasks, ...parsed.inboxTasks];
    const incomingReflEntries = Object.entries(parsed.reflections || {});
    const incomingGoalEntries = Object.entries(parsed.categoryGoals || {});

    const cloud = isCloudMode();
    if (cloud && !get().isOnline) {
      return {
        ok: false,
        error: 'You are offline. Reconnect to restore backups into Cloud Sync.',
      };
    }

    let tasksImported = 0;
    let templatesImported = 0;
    let goalsImported = 0;
    let reflectionsImported = 0;
    let skippedDuplicates = 0;

    if (!cloud) {
      const existingAll = storageService.loadLocalTasks();
      const seenIds = new Set(existingAll.map((t) => t.id).filter(Boolean));
      const seenSigs = new Set(existingAll.map(buildTaskBackupSignature));

      const toAddTasks = [];
      for (const task of incomingAllTasks) {
        const sig = buildTaskBackupSignature(task);
        if ((task.id && seenIds.has(task.id)) || seenSigs.has(sig)) {
          skippedDuplicates += 1;
          continue;
        }
        const assignedId = task.id || generateId('task');
        seenIds.add(assignedId);
        seenSigs.add(sig);
        toAddTasks.push({
          ...task,
          id: assignedId,
          userId: DEFAULT_USER_ID,
          recurrenceSourceId: null,
          templateId: null,
          templateItemId: null,
        });
      }

      if (toAddTasks.length > 0) {
        storageService.saveLocalTasks([...toAddTasks, ...existingAll]);
        tasksImported = toAddTasks.length;
      }

      const existingTemplates = storageService.loadLocalTemplates();
      const seenTplNames = new Set(
        existingTemplates.map((t) => String(t.name || '').trim().toLowerCase())
      );
      const toAddTemplates = [];
      for (const tpl of parsed.templates) {
        const key = tpl.name.toLowerCase();
        if (seenTplNames.has(key)) {
          skippedDuplicates += 1;
          continue;
        }
        seenTplNames.add(key);
        toAddTemplates.push({
          id: generateId('tpl'),
          userId: DEFAULT_USER_ID,
          name: tpl.name,
          description: tpl.description,
          tasks: tpl.tasks.map((item) => ({
            templateItemId: generateId('tpl_item'),
            ...item,
          })),
        });
      }
      if (toAddTemplates.length > 0) {
        storageService.saveLocalTemplates([...toAddTemplates, ...existingTemplates]);
        templatesImported = toAddTemplates.length;
      }

      if (incomingGoalEntries.length > 0) {
        const mergedGoals = { ...storageService.loadLocalGoals(), ...parsed.categoryGoals };
        const boundedGoals = Object.fromEntries(Object.entries(mergedGoals).slice(0, 25));
        storageService.saveLocalGoals(boundedGoals);
        set({ categoryGoals: boundedGoals });
        goalsImported = incomingGoalEntries.length;
      }

      if (incomingReflEntries.length > 0) {
        for (const [dateKey, refl] of incomingReflEntries) {
          storageService.saveLocalReflection(dateKey, refl);
          reflectionsImported += 1;
        }
        set({ reflectionsByDate: storageService.loadLocalReflections() });
      }

      await get().loadTasksForDate();
      await get().loadWeeklyAnalytics();

      return {
        ok: true,
        summary: {
          tasksImported,
          templatesImported,
          goalsImported,
          reflectionsImported,
          skippedDuplicates,
          skippedInvalid: parsed.skippedInvalid,
        },
      };
    }

    set({ isSyncing: true, syncError: null });
    try {
      const [existingAll, existingTemplates, existingGoals] = await Promise.all([
        storageService.fetchAllCloudTasksForBackup(),
        storageService.fetchCloudTemplates(),
        storageService.fetchCloudGoals().catch(() => get().categoryGoals || {}),
      ]);

      const seenSigs = new Set(existingAll.map(buildTaskBackupSignature));
      const newCloudPayloads = [];
      for (const task of incomingAllTasks) {
        const sig = buildTaskBackupSignature(task);
        if (seenSigs.has(sig)) {
          skippedDuplicates += 1;
          continue;
        }
        seenSigs.add(sig);
        newCloudPayloads.push({
          title: task.title,
          description: task.description,
          category: task.category,
          priority: task.priority,
          energy: task.energy,
          timerMode: task.timerMode === 'stopwatch' ? 'stopwatch' : 'countdown',
          status: task.status,
          scheduledStart: task.scheduledStart,
          scheduledEnd: task.scheduledEnd,
          durationMinutes: task.durationMinutes,
          actualTimeSpentSeconds: task.actualTimeSpentSeconds,
          isInbox: task.isInbox,
          dateKey: task.dateKey,
          recurrence: task.recurrence,
          subtasks: task.subtasks,
        });
      }

      for (let i = 0; i < newCloudPayloads.length; i += 100) {
        const chunk = newCloudPayloads.slice(i, i + 100);
        const inserted = await storageService.bulkImportCloudTasks(chunk);
        tasksImported += inserted.length;
      }

      const seenTplNames = new Set(
        existingTemplates.map((t) => String(t.name || '').trim().toLowerCase())
      );
      for (const tpl of parsed.templates) {
        const key = tpl.name.toLowerCase();
        if (seenTplNames.has(key)) {
          skippedDuplicates += 1;
          continue;
        }
        seenTplNames.add(key);
        await storageService.createCloudTemplate({
          name: tpl.name,
          description: tpl.description,
          tasks: tpl.tasks,
        });
        templatesImported += 1;
      }

      if (incomingGoalEntries.length > 0) {
        const mergedGoals = { ...existingGoals, ...parsed.categoryGoals };
        const boundedGoals = Object.fromEntries(Object.entries(mergedGoals).slice(0, 25));
        const savedGoals = await storageService.updateCloudGoals(boundedGoals);
        set({ categoryGoals: savedGoals });
        goalsImported = incomingGoalEntries.length;
      }

      for (const [dateKey, refl] of incomingReflEntries.slice(0, 60)) {
        await storageService.upsertCloudReflection(dateKey, refl);
        reflectionsImported += 1;
      }

      set({ isSyncing: false });
      await get().loadTasksForDate();
      await get().loadWeeklyAnalytics();

      return {
        ok: true,
        summary: {
          tasksImported,
          templatesImported,
          goalsImported,
          reflectionsImported,
          skippedDuplicates,
          skippedInvalid: parsed.skippedInvalid,
        },
      };
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Failed to restore backup to Cloud Sync.',
      });
      return { ok: false, error: err.message || 'Failed to restore backup.' };
    }
  },

  loadWeeklyAnalytics: async (days = 90) => {
    const todayKey = getLocalDateKey(new Date());
    if (!isCloudMode()) {
      const localAll = storageService.loadLocalTasks();
      const analytics = computeMultiDayAnalytics(localAll, { days, todayKey });
      const localGoals = storageService.loadLocalGoals();
      set({
        multiDayAnalytics: analytics,
        categoryGoals: localGoals,
        isLoadingAnalytics: false,
      });
      return analytics;
    }

    set({ isLoadingAnalytics: true });
    try {
      const [analytics, goals] = await Promise.all([
        storageService.fetchCloudAnalytics(days, todayKey),
        storageService.fetchCloudGoals(),
      ]);
      set({
        multiDayAnalytics: analytics,
        categoryGoals: goals,
        isLoadingAnalytics: false,
      });
      return analytics;
    } catch (err) {
      set({
        isLoadingAnalytics: false,
        syncError: err.message || 'Failed to load weekly analytics.',
      });
      return null;
    }
  },

  saveCategoryGoals: async (rawGoals) => {
    const cleaned = {};
    for (const [cat, val] of Object.entries(rawGoals || {})) {
      const num = Number(val);
      if (cat && Number.isFinite(num) && num > 0 && num <= 168) {
        cleaned[cat] = Math.round(num * 10) / 10;
      }
    }

    if (!isCloudMode()) {
      storageService.saveLocalGoals(cleaned);
      set({ categoryGoals: cleaned });
      return cleaned;
    }

    const previousGoals = get().categoryGoals;
    set({ categoryGoals: cleaned, isSyncing: true, syncError: null });
    try {
      const saved = await storageService.updateCloudGoals(cleaned);
      set({ categoryGoals: saved, isSyncing: false });
      return saved;
    } catch (err) {
      set({
        categoryGoals: previousGoals,
        isSyncing: false,
        syncError: err.message || 'Failed to save weekly category goals.',
      });
      return previousGoals;
    }
  },

  loadRolloverCandidates: async (todayTasksOverride = null) => {
    const todayKey = get().selectedDate;
    const realTodayKey = getLocalDateKey(new Date());
    if (todayKey !== realTodayKey) return;

    if (get().rolloverDismissedDate === realTodayKey) {
      set({ rolloverTasks: [] });
      return;
    }

    const yesterdayKey = shiftDateKey(realTodayKey, -1);

    if (!isCloudMode()) {
      const localAll = storageService.loadLocalTasks();
      const yestIncomplete = localAll.filter(
        (t) => !t.isInbox && t.dateKey === yesterdayKey && t.status !== 'completed'
      );
      const todayTasks =
        todayTasksOverride ||
        localAll.filter((t) => !t.isInbox && t.dateKey === realTodayKey);
      set({
        rolloverTasks: filterOutRecurringDuplicatesOnToday(yestIncomplete, todayTasks),
      });
      return;
    }

    try {
      const yestIncomplete = await storageService.fetchIncompleteTasksForDate(yesterdayKey);
      const todayTasks =
        todayTasksOverride ||
        get().tasks.filter((t) => !t.isInbox && t.dateKey === realTodayKey);
      set({
        rolloverTasks: filterOutRecurringDuplicatesOnToday(yestIncomplete, todayTasks),
      });
    } catch {
      // Non-blocking rollover check
    }
  },

  loadTasksForDate: async (dateKeyParam) => {
    const targetDate = dateKeyParam || get().selectedDate;
    const realTodayKey = getLocalDateKey(new Date());

    if (!isCloudMode()) {
      const localAll = storageService.loadLocalTasks();
      const materialized = materializeGuestRecurringTasks(localAll, targetDate);
      if (materialized.nextTasks !== localAll) {
        storageService.saveLocalTasks(materialized.nextTasks);
      }
      const nextDaily = materialized.nextTasks.filter((t) => !t.isInbox);
      set({
        tasks: nextDaily,
        inboxTasks: materialized.nextTasks.filter((t) => t.isInbox),
        templates: storageService.loadLocalTemplates(),
        isLoadingTasks: false,
        syncError: null,
      });

      if (targetDate === realTodayKey) {
        get().loadRolloverCandidates(
          nextDaily.filter((t) => t.dateKey === realTodayKey)
        );
      }
      return;
    }

    set({ isLoadingTasks: true, syncError: null });
    try {
      const [cloudTasks, cloudInbox, cloudTemplates] = await Promise.all([
        storageService.fetchCloudTasks(targetDate),
        storageService.fetchCloudInbox(),
        storageService.fetchCloudTemplates(),
      ]);

      const { activeSession, tasks: prevTasks } = get();
      const activeFromOtherDay =
        activeSession && !cloudTasks.some((t) => t.id === activeSession.taskId)
          ? prevTasks.find((t) => t.id === activeSession.taskId)
          : null;

      let merged = activeFromOtherDay ? [...cloudTasks, activeFromOtherDay] : cloudTasks;
      const postLoadReconciled = commitElapsedOnTasks(merged, get().activeSession, Date.now());
      merged = postLoadReconciled.tasks;
      if (postLoadReconciled.session !== get().activeSession) {
        storageService.saveActiveSession(postLoadReconciled.session);
      }

      set({
        tasks: merged,
        inboxTasks: cloudInbox,
        templates: cloudTemplates,
        activeSession: postLoadReconciled.session,
        isLoadingTasks: false,
      });

      if (postLoadReconciled.changedTask && isServerTaskId(postLoadReconciled.changedTask.id)) {
        storageService
          .updateCloudTask(postLoadReconciled.changedTask.id, {
            actualTimeSpentSeconds: postLoadReconciled.changedTask.actualTimeSpentSeconds,
          })
          .catch(() => {});
      }

      if (targetDate === realTodayKey) {
        get().loadRolloverCandidates(cloudTasks);
      }
      get().loadReflection(targetDate);
      get().loadGoogleCalendarStatus();
    } catch (err) {
      set({
        isLoadingTasks: false,
        syncError: isOfflineNetworkFailure(err)
          ? null
          : err.message || 'Failed to sync tasks from server.',
      });
    }
  },

  resetToGuestTasks: () => {
    storageService.saveOfflineQueue([]);
    const localAll = storageService.loadLocalTasks();
    const materialized = materializeGuestRecurringTasks(localAll, get().selectedDate);
    if (materialized.nextTasks !== localAll) {
      storageService.saveLocalTasks(materialized.nextTasks);
    }
    const nextDaily = materialized.nextTasks.filter((t) => !t.isInbox);
    set({
      tasks: nextDaily,
      inboxTasks: materialized.nextTasks.filter((t) => t.isInbox),
      templates: storageService.loadLocalTemplates(),
      categoryGoals: storageService.loadLocalGoals(),
      reflectionsByDate: storageService.loadLocalReflections(),
      offlineQueueCount: 0,
      isFlushingOffline: false,
      googleCalendarStatus: {
        configured: false,
        connected: false,
        email: null,
        message: '',
      },
      externalBusyEvents: [],
      weekTasks: [],
      multiDayAnalytics: null,
      isCommandPaletteOpen: false,
      isAutoPlanOpen: false,
      isShutdownOpen: false,
      isLoadingTasks: false,
      isSyncing: false,
      syncError: null,
      pendingInboxAssignId: null,
    });
    get().loadRolloverCandidates();
  },

  // --- Smart Rollover Actions (Phase 6) ---
  dismissRolloverToday: () => {
    const todayKey = getLocalDateKey(new Date());
    storageService.setRolloverDismissedDate(todayKey);
    set({ rolloverDismissedDate: todayKey, rolloverTasks: [] });
  },

  rolloverMoveToToday: async (taskIdsInput) => {
    const ids = Array.isArray(taskIdsInput) ? taskIdsInput : [taskIdsInput];
    if (ids.length === 0) return;

    const todayKey = getLocalDateKey(new Date());
    const idSet = new Set(ids);
    const { rolloverTasks, tasks, inboxTasks, selectedDate } = get();

    if (!isCloudMode()) {
      const movedTasks = [];
      const nextTasks = tasks.map((t) => {
        if (!idSet.has(t.id)) return t;
        const updated = {
          ...t,
          isInbox: false,
          dateKey: todayKey,
          scheduledStart: null,
          scheduledEnd: null,
        };
        movedTasks.push(updated);
        return updated;
      });

      saveLocalAllIfGuest(nextTasks, inboxTasks);
      set({
        tasks: nextTasks,
        rolloverTasks: rolloverTasks.filter((t) => !idSet.has(t.id)),
      });
      return;
    }

    set({ isSyncing: true, syncError: null });
    try {
      const updatedTasks = await storageService.rolloverCloudTasks(
        ids,
        'move_to_date',
        todayKey
      );
      set((state) => ({
        rolloverTasks: state.rolloverTasks.filter((t) => !idSet.has(t.id)),
        tasks:
          selectedDate === todayKey
            ? [...updatedTasks, ...state.tasks.filter((t) => !idSet.has(t.id))]
            : state.tasks,
        isSyncing: false,
      }));
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Could not move tasks to Today.',
      });
    }
  },

  rolloverSendToInbox: async (taskIdsInput) => {
    const ids = Array.isArray(taskIdsInput) ? taskIdsInput : [taskIdsInput];
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    const { rolloverTasks, tasks, inboxTasks } = get();

    if (!isCloudMode()) {
      const movedToInbox = [];
      const remainingDaily = tasks.filter((t) => {
        if (!idSet.has(t.id)) return true;
        movedToInbox.push({
          ...t,
          isInbox: true,
          dateKey: null,
          scheduledStart: null,
          scheduledEnd: null,
          recurrence: 'none',
          recurrenceSourceId: null,
        });
        return false;
      });

      const nextInbox = [...movedToInbox, ...inboxTasks];
      saveLocalAllIfGuest(remainingDaily, nextInbox);
      set({
        tasks: remainingDaily,
        inboxTasks: nextInbox,
        rolloverTasks: rolloverTasks.filter((t) => !idSet.has(t.id)),
      });
      return;
    }

    set({ isSyncing: true, syncError: null });
    try {
      const updatedTasks = await storageService.rolloverCloudTasks(ids, 'send_to_inbox');
      set((state) => ({
        rolloverTasks: state.rolloverTasks.filter((t) => !idSet.has(t.id)),
        tasks: state.tasks.filter((t) => !idSet.has(t.id)),
        inboxTasks: [...updatedTasks, ...state.inboxTasks],
        isSyncing: false,
      }));
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Could not send tasks to Inbox.',
      });
    }
  },

  // --- Distraction Scratchpad Actions (Phase 6) ---
  addScratchpadNote: (rawText) => {
    const cleanText = sanitizeText(rawText, 180);
    if (!cleanText) return null;

    const note = {
      id: generateId('note'),
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
    const nextNotes = [note, ...get().scratchpadNotes];
    storageService.saveScratchpad(nextNotes);
    set({ scratchpadNotes: nextNotes });
    return note;
  },

  deleteScratchpadNote: (noteId) => {
    const nextNotes = get().scratchpadNotes.filter((n) => n.id !== noteId);
    storageService.saveScratchpad(nextNotes);
    set({ scratchpadNotes: nextNotes });
  },

  sendScratchpadToInbox: (noteId, fallbackCategory = 'Deep Work') => {
    const note = get().scratchpadNotes.find((n) => n.id === noteId);
    if (!note) return;

    get().addInboxItem({
      title: note.text,
      category: fallbackCategory,
      durationMinutes: 30,
    });

    const nextNotes = get().scratchpadNotes.filter((n) => n.id !== noteId);
    storageService.saveScratchpad(nextNotes);
    set({ scratchpadNotes: nextNotes });
  },

  // Filters & Navigation
  setSelectedDate: (dateKey) => {
    set({ selectedDate: dateKey });
    get().loadTasksForDate(dateKey);
  },
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  toggleSoundEnabled: () => {
    unlockAudio();
    const nextPrefs = {
      ...get().preferences,
      soundEnabled: !get().preferences.soundEnabled,
    };
    storageService.savePreferences(nextPrefs);
    set({ preferences: nextPrefs });
  },

  toggleTimeFormat: () => {
    const nextPrefs = {
      ...get().preferences,
      use12Hour: !get().preferences.use12Hour,
    };
    storageService.savePreferences(nextPrefs);
    set({ preferences: nextPrefs });
  },

  setAmbientSound: (ambientSound) => {
    unlockAudio();
    const nextPrefs = {
      ...get().preferences,
      ambientSound,
    };
    storageService.savePreferences(nextPrefs);
    set({ preferences: nextPrefs });
  },

  setAmbientVolumePref: (ambientVolume) => {
    const clamped = Math.max(0, Math.min(1, Number(ambientVolume) || 0));
    const nextPrefs = {
      ...get().preferences,
      ambientVolume: clamped,
    };
    storageService.savePreferences(nextPrefs);
    set({ preferences: nextPrefs });
  },

  // Internal helper for Cloud PATCH sync (with Offline Queue support)
  _syncPatch: async (taskId, patchPayload, previousTasks, { silent = false } = {}) => {
    if (!isCloudMode()) return;

    const queueOfflinePatch = () => {
      const queue = storageService.enqueueOfflineMutation({
        type: 'update',
        taskId,
        payload: patchPayload,
      });
      set({
        isSyncing: false,
        isOnline: false,
        offlineQueueCount: queue.length,
        syncError: null,
      });
    };

    if (!get().isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      queueOfflinePatch();
      return;
    }

    if (!isServerTaskId(taskId)) {
      // Wait for queued/in-flight temp creation or update queued create payload
      const queue = storageService.loadOfflineQueue();
      if (queue.some((q) => q.type === 'create' && q.tempId === taskId)) {
        const nextQueue = storageService.enqueueOfflineMutation({
          type: 'update',
          taskId,
          payload: patchPayload,
        });
        set({ offlineQueueCount: nextQueue.length });
      }
      return;
    }

    if (!silent) set({ isSyncing: true, syncError: null });
    try {
      const updated = await storageService.updateCloudTask(taskId, patchPayload);
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
        inboxTasks: updated.isInbox
          ? state.inboxTasks.map((t) => (t.id === taskId ? updated : t))
          : state.inboxTasks,
        isSyncing: false,
      }));
    } catch (err) {
      if (isOfflineNetworkFailure(err)) {
        queueOfflinePatch();
        return;
      }
      if (!silent) {
        set({
          tasks: previousTasks,
          isSyncing: false,
          syncError: err.message || 'Failed to save changes to cloud.',
        });
      }
    }
  },

  sendTaskToInbox: (taskId) => {
    const previousTasks = get().tasks;
    const prevInbox = get().inboxTasks;
    const target = previousTasks.find((t) => t.id === taskId);
    if (!target) return;

    const inboxVersion = {
      ...target,
      isInbox: true,
      dateKey: null,
      scheduledStart: null,
      scheduledEnd: null,
      recurrence: 'none',
      recurrenceSourceId: null,
    };

    const nextTasks = previousTasks.filter((t) => t.id !== taskId);
    const nextInbox = [inboxVersion, ...prevInbox];
    saveLocalAllIfGuest(nextTasks, nextInbox);
    set({ tasks: nextTasks, inboxTasks: nextInbox });

    get()._syncPatch(
      taskId,
      {
        isInbox: true,
        dateKey: null,
        scheduledStart: null,
        scheduledEnd: null,
        recurrence: 'none',
      },
      previousTasks
    );
  },

  // --- Brain Dump Inbox Actions (Phase 5 + Phase 8 Priority/Energy) ---
  addInboxItem: ({
    title,
    category = 'Deep Work',
    priority = 'p2',
    energy = 'deep',
    durationMinutes = 30,
    description = '',
  }) => {
    const cleanTitle = sanitizeText(title, 140);
    if (!cleanTitle) return null;

    const cloud = isCloudMode();
    const tempId = cloud ? generateId('temp') : generateId('task');
    const authUser = useAuthStore.getState().user;

    const newItem = {
      id: tempId,
      userId: cloud ? authUser?.id || 'cloud_user' : DEFAULT_USER_ID,
      title: cleanTitle,
      description: sanitizeText(description, 400),
      category: sanitizeText(category, 40) || 'Deep Work',
      priority: ['p1', 'p2', 'p3'].includes(priority) ? priority : 'p2',
      energy: ['deep', 'light'].includes(energy) ? energy : 'deep',
      status: 'pending',
      scheduledStart: null,
      scheduledEnd: null,
      durationMinutes: Math.max(1, Math.round(Number(durationMinutes) || 30)),
      actualTimeSpentSeconds: 0,
      isInbox: true,
      dateKey: null,
      recurrence: 'none',
      recurrenceSourceId: null,
      templateId: null,
      templateItemId: null,
      subtasks: [],
    };

    const prevInbox = get().inboxTasks;
    const nextInbox = [newItem, ...prevInbox];
    saveLocalAllIfGuest(get().tasks, nextInbox);
    set({ inboxTasks: nextInbox, syncError: null });

    if (cloud) {
      set({ isSyncing: true });
      storageService
        .createCloudTask({
          title: newItem.title,
          description: newItem.description,
          category: newItem.category,
          priority: newItem.priority,
          energy: newItem.energy,
          durationMinutes: newItem.durationMinutes,
          isInbox: true,
        })
        .then((savedItem) => {
          set((state) => ({
            inboxTasks: state.inboxTasks.map((t) => (t.id === tempId ? savedItem : t)),
            isSyncing: false,
          }));
        })
        .catch((err) => {
          set({
            inboxTasks: prevInbox,
            isSyncing: false,
            syncError: err.message || 'Failed to save inbox item to cloud.',
          });
        });
    }

    return newItem;
  },

  deleteInboxItem: (taskId) => {
    const prevInbox = get().inboxTasks;
    const nextInbox = prevInbox.filter((t) => t.id !== taskId);
    saveLocalAllIfGuest(get().tasks, nextInbox);
    set((state) => ({
      inboxTasks: nextInbox,
      pendingInboxAssignId:
        state.pendingInboxAssignId === taskId ? null : state.pendingInboxAssignId,
    }));

    if (isCloudMode() && isServerTaskId(taskId)) {
      set({ isSyncing: true, syncError: null });
      storageService
        .deleteCloudTask(taskId)
        .then(() => set({ isSyncing: false }))
        .catch((err) => {
          set({
            inboxTasks: prevInbox,
            isSyncing: false,
            syncError: err.message || 'Failed to delete inbox item.',
          });
        });
    }
  },

  scheduleInboxItem: (
    taskId,
    { dateKey, startHHMM = null, endHHMM = null, durationMinutes, autoFit = false } = {}
  ) => {
    const { inboxTasks: prevInbox, tasks: prevTasks, selectedDate } = get();
    const targetItem = prevInbox.find((t) => t.id === taskId);
    if (!targetItem) return;

    const targetDate = dateKey || selectedDate;
    const resolvedDuration = Math.max(
      1,
      Math.round(Number(durationMinutes || targetItem.durationMinutes) || 30)
    );

    let scheduledStart = null;
    let scheduledEnd = null;

    if (startHHMM && endHHMM) {
      scheduledStart = combineDateAndTimeToIso(targetDate, startHHMM);
      scheduledEnd = combineDateAndTimeToIso(targetDate, endHHMM);
    } else if (autoFit) {
      const slot = suggestNextTimeSlot(targetDate, resolvedDuration, prevTasks);
      scheduledStart = combineDateAndTimeToIso(targetDate, slot.startHHMM);
      scheduledEnd = combineDateAndTimeToIso(targetDate, slot.endHHMM);
    }

    const scheduledTask = {
      ...targetItem,
      isInbox: false,
      dateKey: targetDate,
      durationMinutes: resolvedDuration,
      scheduledStart,
      scheduledEnd,
    };

    const nextInbox = prevInbox.filter((t) => t.id !== taskId);
    const nextTasks = [scheduledTask, ...prevTasks];
    saveLocalAllIfGuest(nextTasks, nextInbox);

    set({
      inboxTasks: nextInbox,
      tasks: nextTasks,
      pendingInboxAssignId: null,
      syncError: null,
    });

    if (isCloudMode() && isServerTaskId(taskId)) {
      set({ isSyncing: true });
      storageService
        .updateCloudTask(taskId, {
          isInbox: false,
          dateKey: targetDate,
          durationMinutes: resolvedDuration,
          scheduledStart,
          scheduledEnd,
        })
        .then((savedTask) => {
          set((state) => ({
            tasks: state.tasks.map((t) => (t.id === taskId ? savedTask : t)),
            isSyncing: false,
          }));
        })
        .catch((err) => {
          set({
            inboxTasks: prevInbox,
            tasks: prevTasks,
            isSyncing: false,
            syncError: err.message || 'Could not schedule inbox item.',
          });
        });
    }
  },

  // --- Routine Templates Actions (Phase 5) ---
  createTemplate: async ({ name, description = '', items }) => {
    const cleanName = sanitizeText(name, 80);
    if (!cleanName || !Array.isArray(items) || items.length === 0) {
      return { ok: false, error: 'Routine name and at least one task are required.' };
    }

    const preparedItems = items.map((item) => ({
      templateItemId: item.templateItemId || generateId('tpl_item'),
      title: sanitizeText(item.title, 140),
      description: sanitizeText(item.description || '', 400),
      category: sanitizeText(item.category || 'Deep Work', 40) || 'Deep Work',
      durationMinutes: Math.max(1, Math.round(Number(item.durationMinutes) || 30)),
      startHHMM: item.startHHMM || null,
      endHHMM: item.endHHMM || null,
      subtasks: (item.subtasks || [])
        .map((s) => ({ title: sanitizeText(typeof s === 'string' ? s : s.title, 160) }))
        .filter((s) => Boolean(s.title)),
    }));

    if (!isCloudMode()) {
      const newTemplate = {
        id: generateId('tpl'),
        userId: DEFAULT_USER_ID,
        name: cleanName,
        description: sanitizeText(description, 240),
        tasks: preparedItems,
      };
      const nextTemplates = [newTemplate, ...get().templates];
      storageService.saveLocalTemplates(nextTemplates);
      set({
        templates: nextTemplates,
        templateNotice: `Saved routine "${cleanName}" (${preparedItems.length} task${
          preparedItems.length === 1 ? '' : 's'
        }).`,
      });
      return { ok: true, template: newTemplate };
    }

    set({ isSyncing: true, syncError: null });
    try {
      const saved = await storageService.createCloudTemplate({
        name: cleanName,
        description: sanitizeText(description, 240),
        tasks: preparedItems,
      });
      set((state) => ({
        templates: [saved, ...state.templates],
        isSyncing: false,
        templateNotice: `Saved routine "${saved.name}".`,
      }));
      return { ok: true, template: saved };
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Could not save routine template.',
      });
      return { ok: false, error: err.message };
    }
  },

  deleteTemplate: async (templateId) => {
    const prevTemplates = get().templates;
    const nextTemplates = prevTemplates.filter((t) => t.id !== templateId);
    set({ templates: nextTemplates });

    if (!isCloudMode()) {
      storageService.saveLocalTemplates(nextTemplates);
      return;
    }

    set({ isSyncing: true, syncError: null });
    try {
      await storageService.deleteCloudTemplate(templateId);
      set({ isSyncing: false });
    } catch (err) {
      set({
        templates: prevTemplates,
        isSyncing: false,
        syncError: err.message || 'Could not delete routine template.',
      });
    }
  },

  applyTemplate: async (templateId, targetDateKey) => {
    const targetDate = targetDateKey || get().selectedDate;
    const template = get().templates.find((t) => t.id === templateId);
    if (!template) return;

    if (!isCloudMode()) {
      const { tasks, inboxTasks } = get();
      const existingItemIds = new Set(
        tasks
          .filter((t) => t.dateKey === targetDate && t.templateId === templateId)
          .map((t) => t.templateItemId)
          .filter(Boolean)
      );

      const newTasks = [];
      let skippedCount = 0;

      for (const item of template.tasks) {
        if (existingItemIds.has(item.templateItemId)) {
          skippedCount += 1;
          continue;
        }

        const scheduledStart =
          item.startHHMM && item.endHHMM
            ? combineDateAndTimeToIso(targetDate, item.startHHMM)
            : null;
        const scheduledEnd =
          item.startHHMM && item.endHHMM
            ? combineDateAndTimeToIso(targetDate, item.endHHMM)
            : null;

        newTasks.push({
          id: generateId('task'),
          userId: DEFAULT_USER_ID,
          title: item.title,
          description: item.description || '',
          category: item.category || 'Deep Work',
          status: 'pending',
          scheduledStart,
          scheduledEnd,
          durationMinutes: item.durationMinutes || 30,
          actualTimeSpentSeconds: 0,
          isInbox: false,
          dateKey: targetDate,
          recurrence: 'none',
          recurrenceSourceId: null,
          templateId,
          templateItemId: item.templateItemId,
          subtasks: (item.subtasks || []).map((s) => ({
            id: generateId('sub'),
            title: s.title,
            isCompleted: false,
          })),
        });
        existingItemIds.add(item.templateItemId);
      }

      const nextTasks = [...newTasks, ...tasks];
      saveLocalAllIfGuest(nextTasks, inboxTasks);

      const notice =
        newTasks.length > 0
          ? `Applied "${template.name}": added ${newTasks.length} block${
              newTasks.length === 1 ? '' : 's'
            }${skippedCount > 0 ? ` (${skippedCount} already present skipped)` : ''}.`
          : `All ${skippedCount} block${
              skippedCount === 1 ? '' : 's'
            } from "${template.name}" are already on ${targetDate}.`;

      set({ tasks: nextTasks, templateNotice: notice });
      return;
    }

    set({ isSyncing: true, syncError: null });
    try {
      const res = await storageService.applyCloudTemplate(
        templateId,
        targetDate,
        new Date().getTimezoneOffset()
      );
      set((state) => ({
        tasks:
          targetDate === state.selectedDate
            ? [...res.appliedTasks, ...state.tasks]
            : state.tasks,
        isSyncing: false,
        templateNotice:
          res.appliedTasks.length > 0
            ? `Applied "${template.name}": added ${res.appliedTasks.length} block${
                res.appliedTasks.length === 1 ? '' : 's'
              }${res.skippedCount > 0 ? ` (${res.skippedCount} already present skipped)` : ''}.`
            : `All ${res.skippedCount} block${
                res.skippedCount === 1 ? '' : 's'
              } from "${template.name}" are already on ${targetDate}.`,
      }));
    } catch (err) {
      set({
        isSyncing: false,
        syncError: err.message || 'Could not apply routine template.',
      });
    }
  },

  // --- Daily Task CRUD (FR-01 – FR-09 + Recurrence + Priority/Energy + Offline Queue) ---
  addTask: ({
    title,
    description = '',
    category = 'Deep Work',
    priority = 'p2',
    energy = 'deep',
    timerMode = 'countdown',
    scheduledStart = null,
    scheduledEnd = null,
    durationMinutes = 30,
    dateKey,
    recurrence = 'none',
    subtasks = [],
  }) => {
    const cleanTitle = sanitizeText(title, 140);
    if (!cleanTitle) return null;

    const resolvedTimerMode = timerMode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const resolvedDateKey =
      dateKey || (scheduledStart ? getLocalDateKey(scheduledStart) : get().selectedDate);

    const normalizedSubtasks = subtasks
      .map((sub) => sanitizeText(typeof sub === 'string' ? sub : sub.title, 160))
      .filter(Boolean)
      .map((subTitle) => ({
        id: generateId('sub'),
        title: subTitle,
        isCompleted: false,
      }));

    const cloud = isCloudMode();
    const tempId = cloud ? generateId('temp') : generateId('task');
    const authUser = useAuthStore.getState().user;
    const rawDuration = Number(durationMinutes);
    const resolvedDuration =
      resolvedTimerMode === 'stopwatch'
        ? Number.isFinite(rawDuration) && rawDuration >= 0
          ? Math.min(1440, Math.round(rawDuration))
          : 0
        : Math.max(1, Math.min(1440, Math.round(Number.isFinite(rawDuration) ? rawDuration : 30)));

    const newTask = {
      id: tempId,
      userId: cloud ? authUser?.id || 'cloud_user' : DEFAULT_USER_ID,
      title: cleanTitle,
      description: sanitizeText(description, 400),
      category: sanitizeText(category, 40) || 'Deep Work',
      priority: ['p1', 'p2', 'p3'].includes(priority) ? priority : 'p2',
      energy: ['deep', 'light'].includes(energy) ? energy : 'deep',
      timerMode: resolvedTimerMode,
      status: 'pending',
      scheduledStart: scheduledStart || null,
      scheduledEnd: scheduledEnd || null,
      durationMinutes: resolvedDuration,
      actualTimeSpentSeconds: 0,
      isInbox: false,
      dateKey: resolvedDateKey,
      recurrence: recurrence || 'none',
      recurrenceSourceId: null,
      templateId: null,
      templateItemId: null,
      subtasks: normalizedSubtasks,
    };

    const previousTasks = get().tasks;
    const nextTasks = [newTask, ...previousTasks];
    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks, syncError: null });

    if (cloud) {
      const createPayload = {
        title: newTask.title,
        description: newTask.description,
        category: newTask.category,
        priority: newTask.priority,
        energy: newTask.energy,
        timerMode: newTask.timerMode,
        status: newTask.status,
        scheduledStart: newTask.scheduledStart,
        scheduledEnd: newTask.scheduledEnd,
        durationMinutes: newTask.durationMinutes,
        actualTimeSpentSeconds: 0,
        isInbox: false,
        dateKey: newTask.dateKey,
        recurrence: newTask.recurrence,
        subtasks: newTask.subtasks,
      };

      const queueOfflineCreate = () => {
        const queue = storageService.enqueueOfflineMutation({
          type: 'create',
          tempId,
          payload: createPayload,
        });
        set({
          isSyncing: false,
          isOnline: false,
          offlineQueueCount: queue.length,
          syncError: null,
        });
      };

      if (!get().isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        queueOfflineCreate();
        return newTask;
      }

      set({ isSyncing: true });
      storageService
        .createCloudTask(createPayload)
        .then((savedTask) => {
          set((state) => {
            const nextSession =
              state.activeSession?.taskId === tempId
                ? { ...state.activeSession, taskId: savedTask.id }
                : state.activeSession;
            if (nextSession !== state.activeSession) {
              storageService.saveActiveSession(nextSession);
            }
            return {
              tasks: state.tasks.map((t) => (t.id === tempId ? savedTask : t)),
              activeSession: nextSession,
              isSyncing: false,
            };
          });
        })
        .catch((err) => {
          if (isOfflineNetworkFailure(err)) {
            queueOfflineCreate();
            return;
          }
          set({
            tasks: previousTasks,
            isSyncing: false,
            syncError: err.message || 'Could not create task on server.',
          });
        });
    }

    return newTask;
  },

  updateTask: (taskId, updates) => {
    const previousTasks = get().tasks;
    let patchedFields = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      const nextTitle =
        updates.title !== undefined ? sanitizeText(updates.title, 140) || task.title : task.title;
      const nextDesc =
        updates.description !== undefined
          ? sanitizeText(updates.description, 400)
          : task.description;
      const nextCategory =
        updates.category !== undefined
          ? sanitizeText(updates.category, 40) || task.category
          : task.category;

      const scheduledStart =
        updates.scheduledStart !== undefined ? updates.scheduledStart : task.scheduledStart;
      const scheduledEnd =
        updates.scheduledEnd !== undefined ? updates.scheduledEnd : task.scheduledEnd;

      const nextDateKey =
        updates.dateKey || (scheduledStart ? getLocalDateKey(scheduledStart) : task.dateKey);

      const nextTimerMode =
        updates.timerMode !== undefined
          ? updates.timerMode === 'stopwatch'
            ? 'stopwatch'
            : 'countdown'
          : task.timerMode === 'stopwatch'
          ? 'stopwatch'
          : 'countdown';

      const minDur = nextTimerMode === 'stopwatch' ? 0 : 1;
      let nextDuration = task.durationMinutes;
      if (updates.durationMinutes !== undefined) {
        const parsedDur = Number(updates.durationMinutes);
        nextDuration = Number.isFinite(parsedDur)
          ? Math.max(minDur, Math.min(1440, Math.round(parsedDur)))
          : task.durationMinutes;
      } else if (nextTimerMode === 'countdown' && (Number(task.durationMinutes) || 0) < 1) {
        nextDuration = 30;
      }

      patchedFields = {
        ...updates,
        title: nextTitle,
        description: nextDesc,
        category: nextCategory,
        timerMode: nextTimerMode,
        scheduledStart,
        scheduledEnd,
        dateKey: nextDateKey,
        durationMinutes: nextDuration,
      };

      return {
        ...task,
        ...patchedFields,
      };
    });

    let finalTasks = nextTasks;
    if (!isCloudMode() && updates.recurrence === 'none') {
      const editedTask = nextTasks.find((t) => t.id === taskId);
      if (editedTask?.recurrenceSourceId) {
        finalTasks = nextTasks.map((t) =>
          t.id === editedTask.recurrenceSourceId ? { ...t, recurrence: 'none' } : t
        );
      }
    }

    saveLocalAllIfGuest(finalTasks, get().inboxTasks);
    set({ tasks: finalTasks });

    if (patchedFields) {
      get()._syncPatch(taskId, patchedFields, previousTasks);
    }
  },

  deleteTask: (taskId) => {
    const { activeSession, tasks: previousTasks } = get();
    const nextTasks = previousTasks.filter((t) => t.id !== taskId);
    saveLocalAllIfGuest(nextTasks, get().inboxTasks);

    if (activeSession?.taskId === taskId) {
      stopAmbientSound();
      storageService.saveActiveSession(null);
      set({ tasks: nextTasks, activeSession: null });
    } else {
      set({ tasks: nextTasks });
    }

    if (isCloudMode()) {
      const queueOfflineDelete = () => {
        const queue = storageService.enqueueOfflineMutation({
          type: 'delete',
          taskId,
        });
        set({
          isSyncing: false,
          isOnline: false,
          offlineQueueCount: queue.length,
          syncError: null,
        });
      };

      if (!get().isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        queueOfflineDelete();
        return;
      }

      if (!isServerTaskId(taskId)) {
        const queue = storageService.enqueueOfflineMutation({ type: 'delete', taskId });
        set({ offlineQueueCount: queue.length });
        return;
      }

      set({ isSyncing: true, syncError: null });
      storageService
        .deleteCloudTask(taskId)
        .then(() => set({ isSyncing: false }))
        .catch((err) => {
          if (isOfflineNetworkFailure(err)) {
            queueOfflineDelete();
            return;
          }
          set({
            tasks: previousTasks,
            isSyncing: false,
            syncError: err.message || 'Failed to delete task from cloud.',
          });
        });
    }
  },

  toggleTaskComplete: (taskId) => {
    const previousTasks = get().tasks;
    let nextStatus = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      const isCurrentlyCompleted = task.status === 'completed';
      nextStatus = isCurrentlyCompleted ? 'pending' : 'completed';
      return {
        ...task,
        status: nextStatus,
      };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    if (nextStatus) {
      get()._syncPatch(taskId, { status: nextStatus }, previousTasks);
    }
  },

  extendTaskTime: (taskId, extraMinutes = 15) => {
    const extraMins = Math.max(1, Math.round(Number(extraMinutes) || 15));
    const previousTasks = get().tasks;
    let patch = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId || task.timerMode === 'stopwatch') return task;
      let nextScheduledEnd = task.scheduledEnd;
      if (task.scheduledEnd) {
        const endMs = new Date(task.scheduledEnd).getTime();
        if (!Number.isNaN(endMs)) {
          nextScheduledEnd = new Date(endMs + extraMins * 60 * 1000).toISOString();
        }
      }
      const nextDuration = (Number(task.durationMinutes) || 30) + extraMins;
      patch = {
        durationMinutes: nextDuration,
        scheduledEnd: nextScheduledEnd,
      };
      return {
        ...task,
        ...patch,
      };
    });

    if (!patch) return;

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    get()._syncPatch(taskId, patch, previousTasks);
  },

  // Sub-task CRUD (FR-02, FR-03, FR-04)
  addSubtask: (taskId, title) => {
    const cleanTitle = sanitizeText(title, 160);
    if (!cleanTitle) return;

    const previousTasks = get().tasks;
    let updatedSubtasks = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      const newSubtask = {
        id: generateId('sub'),
        title: cleanTitle,
        isCompleted: false,
      };
      updatedSubtasks = [...task.subtasks, newSubtask];
      return {
        ...task,
        subtasks: updatedSubtasks,
      };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    if (updatedSubtasks) {
      get()._syncPatch(taskId, { subtasks: updatedSubtasks }, previousTasks);
    }
  },

  updateSubtask: (taskId, subtaskId, newTitle) => {
    const cleanTitle = sanitizeText(newTitle, 160);
    if (!cleanTitle) return;

    const previousTasks = get().tasks;
    let updatedSubtasks = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      updatedSubtasks = task.subtasks.map((sub) =>
        sub.id === subtaskId ? { ...sub, title: cleanTitle } : sub
      );
      return {
        ...task,
        subtasks: updatedSubtasks,
      };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    if (updatedSubtasks) {
      get()._syncPatch(taskId, { subtasks: updatedSubtasks }, previousTasks);
    }
  },

  toggleSubtask: (taskId, subtaskId) => {
    const previousTasks = get().tasks;
    let patch = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      const updatedSubtasks = task.subtasks.map((sub) =>
        sub.id === subtaskId ? { ...sub, isCompleted: !sub.isCompleted } : sub
      );
      const anyChecked = updatedSubtasks.some((s) => s.isCompleted);
      const nextStatus =
        task.status === 'pending' && anyChecked ? 'in_progress' : task.status;

      patch = { status: nextStatus, subtasks: updatedSubtasks };
      return {
        ...task,
        ...patch,
      };
    });

    if (!patch) return;

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    get()._syncPatch(taskId, patch, previousTasks);
  },

  deleteSubtask: (taskId, subtaskId) => {
    const previousTasks = get().tasks;
    let updatedSubtasks = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      updatedSubtasks = task.subtasks.filter((sub) => sub.id !== subtaskId);
      return {
        ...task,
        subtasks: updatedSubtasks,
      };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    if (updatedSubtasks) {
      get()._syncPatch(taskId, { subtasks: updatedSubtasks }, previousTasks);
    }
  },

  reorderSubtasks: (taskId, orderedSubtasks) => {
    const previousTasks = get().tasks;
    const nextTasks = previousTasks.map((task) =>
      task.id === taskId ? { ...task, subtasks: orderedSubtasks } : task
    );

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });
    get()._syncPatch(taskId, { subtasks: orderedSubtasks }, previousTasks);
  },

  moveSubtask: (taskId, subtaskId, direction) => {
    const previousTasks = get().tasks;
    let updatedSubtasks = null;

    const nextTasks = previousTasks.map((task) => {
      if (task.id !== taskId) return task;
      const idx = task.subtasks.findIndex((s) => s.id === subtaskId);
      if (idx === -1) return task;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= task.subtasks.length) return task;

      const copy = [...task.subtasks];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      updatedSubtasks = copy;
      return {
        ...task,
        subtasks: copy,
      };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    set({ tasks: nextTasks });

    if (updatedSubtasks) {
      get()._syncPatch(taskId, { subtasks: updatedSubtasks }, previousTasks);
    }
  },

  // --- Focus Mode, Auto Break Cycles & Drift-Free Timestamp Timer Actions ---
  startFocus: (taskId) => {
    unlockAudio();
    const { tasks: previousTasks, activeSession, preferences } = get();
    const targetTask = previousTasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    if (
      activeSession &&
      activeSession.taskId === taskId &&
      activeSession.status !== 'completed_alert'
    ) {
      const updated = { ...activeSession, isOverlayOpen: true };
      set(persistSessionAndReturn(updated));
      return;
    }

    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);

    const nextTasks = committed.tasks.map((t) =>
      t.id === taskId ? { ...t, status: 'in_progress' } : t
    );
    saveLocalAllIfGuest(nextTasks, get().inboxTasks);

    const isStopwatchTask = targetTask.timerMode === 'stopwatch';
    let newSession;

    if (isStopwatchTask) {
      const baseAccumulatedMs = Math.max(0, Number(targetTask.actualTimeSpentSeconds) || 0) * 1000;
      newSession = {
        taskId,
        timerMode: 'stopwatch',
        status: 'running',
        cyclePreset: 'off',
        phase: 'focus',
        cycleNumber: 1,
        startedAt: now,
        firstStartedAt: now,
        accumulatedMsWhenPaused: baseAccumulatedMs,
        totalDurationMs: 0,
        endTime: null,
        remainingMsWhenPaused: null,
        remainingFocusBudgetMs: 0,
        lastCommittedAt: now,
        isOverlayOpen: true,
      };
    } else {
      const totalBlockFocusMs = Math.max(1, Number(targetTask.durationMinutes) || 30) * 60 * 1000;
      const cyclePreset = preferences.defaultCyclePreset || 'off';
      const { phaseDurationMs, remainingFocusBudgetMs } = computeCycleSplit(
        totalBlockFocusMs,
        cyclePreset
      );

      newSession = {
        taskId,
        timerMode: 'countdown',
        status: 'running',
        cyclePreset,
        phase: 'focus',
        cycleNumber: 1,
        totalDurationMs: phaseDurationMs,
        endTime: now + phaseDurationMs,
        remainingMsWhenPaused: null,
        remainingFocusBudgetMs,
        lastCommittedAt: now,
        isOverlayOpen: true,
      };
    }

    storageService.saveActiveSession(newSession);
    set({ tasks: nextTasks, activeSession: newSession });

    if (committed.changedTask) {
      get()._syncPatch(
        committed.changedTask.id,
        { actualTimeSpentSeconds: committed.changedTask.actualTimeSpentSeconds },
        previousTasks,
        { silent: true }
      );
    }
    get()._syncPatch(taskId, { status: 'in_progress' }, previousTasks, { silent: true });
  },

  setFocusCyclePreset: (presetId) => {
    unlockAudio();
    const safePreset = CYCLE_PRESETS[presetId] ? presetId : 'off';
    const nextPrefs = {
      ...get().preferences,
      defaultCyclePreset: safePreset,
    };
    storageService.savePreferences(nextPrefs);

    const { tasks: previousTasks, activeSession } = get();
    if (
      !activeSession ||
      activeSession.status === 'completed_alert' ||
      activeSession.timerMode === 'stopwatch'
    ) {
      set({ preferences: nextPrefs });
      return;
    }

    const now = Date.now();

    if (activeSession.phase === 'break') {
      // If user turns cycles off during break, immediately jump back to remaining focus
      if (safePreset === 'off' && (activeSession.remainingFocusBudgetMs || 0) > 0) {
        const focusMs = activeSession.remainingFocusBudgetMs;
        const nextSession = {
          ...activeSession,
          cyclePreset: 'off',
          phase: 'focus',
          totalDurationMs: focusMs,
          endTime: activeSession.status === 'running' ? now + focusMs : null,
          remainingMsWhenPaused: activeSession.status === 'paused' ? focusMs : null,
          remainingFocusBudgetMs: 0,
          lastCommittedAt: now,
        };
        storageService.saveActiveSession(nextSession);
        set({ preferences: nextPrefs, activeSession: nextSession });
        return;
      }

      const nextSession = { ...activeSession, cyclePreset: safePreset };
      storageService.saveActiveSession(nextSession);
      set({ preferences: nextPrefs, activeSession: nextSession });
      return;
    }

    // In 'focus' phase: re-split total remaining focus budget cleanly
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);
    const currentRemainingPhaseMs =
      committed.session.status === 'running' && committed.session.endTime
        ? Math.max(0, committed.session.endTime - now)
        : Math.max(0, committed.session.remainingMsWhenPaused || 0);

    const totalRemainingFocusMs =
      currentRemainingPhaseMs + (committed.session.remainingFocusBudgetMs || 0);

    const { phaseDurationMs, remainingFocusBudgetMs } = computeCycleSplit(
      totalRemainingFocusMs,
      safePreset
    );

    const nextSession = {
      ...committed.session,
      cyclePreset: safePreset,
      phase: 'focus',
      totalDurationMs: phaseDurationMs,
      endTime: committed.session.status === 'running' ? now + phaseDurationMs : null,
      remainingMsWhenPaused: committed.session.status === 'paused' ? phaseDurationMs : null,
      remainingFocusBudgetMs,
      lastCommittedAt: now,
    };

    saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
    storageService.saveActiveSession(nextSession);
    set({
      preferences: nextPrefs,
      tasks: committed.tasks,
      activeSession: nextSession,
    });
  },

  skipBreakPhase: () => {
    unlockAudio();
    const { activeSession } = get();
    if (!activeSession || activeSession.phase !== 'break') return;

    const now = Date.now();
    const budget = activeSession.remainingFocusBudgetMs || 0;
    if (budget <= 0) {
      const finished = {
        ...activeSession,
        status: 'completed_alert',
        phase: 'focus',
        endTime: null,
        remainingMsWhenPaused: 0,
      };
      storageService.saveActiveSession(finished);
      set({ activeSession: finished });
      return;
    }

    const { phaseDurationMs, remainingFocusBudgetMs } = computeCycleSplit(
      budget,
      activeSession.cyclePreset
    );

    const nextSession = {
      ...activeSession,
      status: 'running',
      phase: 'focus',
      cycleNumber: (activeSession.cycleNumber || 1) + 1,
      totalDurationMs: phaseDurationMs,
      endTime: now + phaseDurationMs,
      remainingMsWhenPaused: null,
      remainingFocusBudgetMs,
      lastCommittedAt: now,
      isOverlayOpen: true,
    };

    storageService.saveActiveSession(nextSession);
    set({ activeSession: nextSession });
  },

  pauseFocus: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return;

    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);

    let nextSession;
    if (activeSession.timerMode === 'stopwatch') {
      const segmentElapsedMs = activeSession.startedAt
        ? Math.max(0, now - activeSession.startedAt)
        : 0;
      nextSession = {
        ...committed.session,
        status: 'paused',
        startedAt: null,
        accumulatedMsWhenPaused: (committed.session.accumulatedMsWhenPaused || 0) + segmentElapsedMs,
        endTime: null,
        remainingMsWhenPaused: null,
      };
    } else {
      const remainingMs = Math.max(0, activeSession.endTime - now);
      nextSession = {
        ...committed.session,
        status: 'paused',
        endTime: null,
        remainingMsWhenPaused: remainingMs,
      };
    }

    saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
    storageService.saveActiveSession(nextSession);
    set({ tasks: committed.tasks, activeSession: nextSession });

    if (committed.changedTask) {
      get()._syncPatch(
        committed.changedTask.id,
        { actualTimeSpentSeconds: committed.changedTask.actualTimeSpentSeconds },
        previousTasks,
        { silent: true }
      );
    }
  },

  resumeFocus: () => {
    unlockAudio();
    const { activeSession } = get();
    if (!activeSession || activeSession.status !== 'paused') return;

    const now = Date.now();
    if (activeSession.timerMode === 'stopwatch') {
      const nextSession = {
        ...activeSession,
        status: 'running',
        startedAt: now,
        endTime: null,
        remainingMsWhenPaused: null,
        lastCommittedAt: now,
        isOverlayOpen: true,
      };
      set(persistSessionAndReturn(nextSession));
      return;
    }

    const remaining = Math.max(1000, activeSession.remainingMsWhenPaused ?? 0);
    const nextSession = {
      ...activeSession,
      status: 'running',
      endTime: now + remaining,
      remainingMsWhenPaused: null,
      lastCommittedAt: now,
      isOverlayOpen: true,
    };

    set(persistSessionAndReturn(nextSession));
  },

  extendActiveTimer: (extraMinutes = 5) => {
    unlockAudio();
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.timerMode === 'stopwatch') return;

    const extraMins = Math.max(1, Math.round(Number(extraMinutes) || 5));
    const extraMs = extraMins * 60 * 1000;
    const now = Date.now();

    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);
    let patchPayload = null;

    const nextTasks = committed.tasks.map((t) => {
      if (t.id !== activeSession.taskId) return t;
      let nextScheduledEnd = t.scheduledEnd;
      if (t.scheduledEnd) {
        const endMs = new Date(t.scheduledEnd).getTime();
        if (!Number.isNaN(endMs)) {
          nextScheduledEnd = new Date(endMs + extraMs).toISOString();
        }
      }
      patchPayload = {
        status: 'in_progress',
        durationMinutes: (Number(t.durationMinutes) || 0) + extraMins,
        scheduledEnd: nextScheduledEnd,
        actualTimeSpentSeconds: t.actualTimeSpentSeconds,
      };
      return {
        ...t,
        ...patchPayload,
      };
    });

    let nextSession;
    if (activeSession.phase === 'break') {
      // Extending during a break adds extra time to the remaining focus budget
      nextSession = {
        ...committed.session,
        remainingFocusBudgetMs: (committed.session.remainingFocusBudgetMs || 0) + extraMs,
      };
    } else if (activeSession.status === 'running') {
      nextSession = {
        ...committed.session,
        totalDurationMs: committed.session.totalDurationMs + extraMs,
        endTime: Math.max(now, committed.session.endTime) + extraMs,
      };
    } else if (activeSession.status === 'paused') {
      nextSession = {
        ...committed.session,
        totalDurationMs: committed.session.totalDurationMs + extraMs,
        remainingMsWhenPaused: (committed.session.remainingMsWhenPaused || 0) + extraMs,
      };
    } else {
      nextSession = {
        ...committed.session,
        status: 'running',
        phase: 'focus',
        totalDurationMs: committed.session.totalDurationMs + extraMs,
        endTime: now + extraMs,
        remainingMsWhenPaused: null,
        lastCommittedAt: now,
        isOverlayOpen: true,
      };
    }

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    storageService.saveActiveSession(nextSession);
    set({ tasks: nextTasks, activeSession: nextSession });

    if (patchPayload) {
      get()._syncPatch(activeSession.taskId, patchPayload, previousTasks, { silent: true });
    }
  },

  finishFocusTimer: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return null;

    const now = Date.now();
    const committed = commitElapsedOnTasks(
      previousTasks,
      activeSession,
      activeSession.endTime || now
    );

    if (committed.changedTask) {
      get()._syncPatch(
        committed.changedTask.id,
        { actualTimeSpentSeconds: committed.changedTask.actualTimeSpentSeconds },
        previousTasks,
        { silent: true }
      );
    }

    const preset = CYCLE_PRESETS[committed.session.cyclePreset] || CYCLE_PRESETS.off;
    const remainingBudget = committed.session.remainingFocusBudgetMs || 0;

    // 1. Focus round finished -> transition to Break if cycles enabled & budget left
    if (committed.session.phase !== 'break' && preset.breakMinutes > 0 && remainingBudget > 0) {
      const breakMs = preset.breakMinutes * 60 * 1000;
      const anchorEnd = committed.session.endTime || now;
      const nextEndTime = anchorEnd + breakMs;

      const breakSession = {
        ...committed.session,
        status: 'running',
        phase: 'break',
        totalDurationMs: breakMs,
        endTime: nextEndTime > now ? nextEndTime : now + breakMs,
        remainingMsWhenPaused: null,
      };

      saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
      storageService.saveActiveSession(breakSession);
      set({ tasks: committed.tasks, activeSession: breakSession });
      return { outcome: 'phase_break', breakMinutes: preset.breakMinutes };
    }

    // 2. Break round finished -> transition to next Focus round
    if (committed.session.phase === 'break' && remainingBudget > 0) {
      const { phaseDurationMs, remainingFocusBudgetMs } = computeCycleSplit(
        remainingBudget,
        committed.session.cyclePreset
      );
      const anchorEnd = committed.session.endTime || now;
      const nextEndTime = anchorEnd + phaseDurationMs;

      const nextFocusSession = {
        ...committed.session,
        status: 'running',
        phase: 'focus',
        cycleNumber: (committed.session.cycleNumber || 1) + 1,
        totalDurationMs: phaseDurationMs,
        endTime: nextEndTime > now ? nextEndTime : now + phaseDurationMs,
        remainingMsWhenPaused: null,
        remainingFocusBudgetMs,
        lastCommittedAt: now,
      };

      saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
      storageService.saveActiveSession(nextFocusSession);
      set({ tasks: committed.tasks, activeSession: nextFocusSession });
      return { outcome: 'phase_focus', cycleNumber: nextFocusSession.cycleNumber };
    }

    // 3. Entire block complete -> show completion alert
    const nextSession = {
      ...committed.session,
      status: 'completed_alert',
      phase: 'focus',
      endTime: null,
      remainingMsWhenPaused: 0,
      remainingFocusBudgetMs: 0,
      isOverlayOpen: true,
    };

    saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
    storageService.saveActiveSession(nextSession);
    set({ tasks: committed.tasks, activeSession: nextSession });
    return { outcome: 'completed_alert' };
  },

  completeFocusTask: (options) => {
    stopAmbientSound();
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession) return;

    const shouldLogWindow = options?.logActualWindow === true;
    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);
    let completedTaskPatch = null;

    const nextTasks = committed.tasks.map((t) => {
      if (t.id !== activeSession.taskId) return t;
      completedTaskPatch = {
        status: 'completed',
        actualTimeSpentSeconds: t.actualTimeSpentSeconds,
      };

      if (
        shouldLogWindow &&
        activeSession.timerMode === 'stopwatch' &&
        (!t.scheduledStart || !t.scheduledEnd) &&
        activeSession.firstStartedAt
      ) {
        const targetDateKey = t.dateKey || getLocalDateKey(now);
        let startMs = activeSession.firstStartedAt;
        if (getLocalDateKey(startMs) === targetDateKey) {
          const [y, m, d] = targetDateKey.split('-').map(Number);
          const dayEndCapMs = new Date(y, m - 1, d, 23, 59, 0, 0).getTime();
          if (startMs >= dayEndCapMs) {
            startMs = dayEndCapMs - 60000;
          }
          const endMs = Math.min(dayEndCapMs, Math.max(startMs + 60000, now));
          if (endMs > startMs) {
            completedTaskPatch.scheduledStart = new Date(startMs).toISOString();
            completedTaskPatch.scheduledEnd = new Date(endMs).toISOString();
          }
        }
      }

      return { ...t, ...completedTaskPatch };
    });

    saveLocalAllIfGuest(nextTasks, get().inboxTasks);
    storageService.saveActiveSession(null);
    set({ tasks: nextTasks, activeSession: null });

    if (completedTaskPatch) {
      get()._syncPatch(activeSession.taskId, completedTaskPatch, previousTasks);
    }
  },

  stopFocusSession: () => {
    stopAmbientSound();
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession) return;

    const committed = commitElapsedOnTasks(previousTasks, activeSession, Date.now());
    saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
    storageService.saveActiveSession(null);
    set({ tasks: committed.tasks, activeSession: null });

    if (committed.changedTask) {
      get()._syncPatch(
        committed.changedTask.id,
        { actualTimeSpentSeconds: committed.changedTask.actualTimeSpentSeconds },
        previousTasks,
        { silent: true }
      );
    }
  },

  setFocusOverlayOpen: (isOpen) => {
    const { activeSession } = get();
    if (!activeSession) return;
    if (!isOpen) {
      stopAmbientSound();
    }
    set(persistSessionAndReturn({ ...activeSession, isOverlayOpen: isOpen }));
  },

  commitRunningElapsed: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return;
    const committed = commitElapsedOnTasks(previousTasks, activeSession, Date.now());
    if (committed.tasks !== previousTasks) {
      saveLocalAllIfGuest(committed.tasks, get().inboxTasks);
      storageService.saveActiveSession(committed.session);
      set({ tasks: committed.tasks, activeSession: committed.session });

      if (committed.changedTask) {
        get()._syncPatch(
          committed.changedTask.id,
          { actualTimeSpentSeconds: committed.changedTask.actualTimeSpentSeconds },
          previousTasks,
          { silent: true }
        );
      }
    }
  },
}));

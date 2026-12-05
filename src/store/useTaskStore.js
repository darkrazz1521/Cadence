import { create } from 'zustand';
import { DEFAULT_USER_ID } from '../constants/defaults';
import { storageService } from '../services/storageService';
import { unlockAudio } from '../services/audioService';
import { generateId, sanitizeText } from '../utils/taskUtils';
import { getLocalDateKey } from '../utils/timeUtils';
import { useAuthStore } from './useAuthStore';

function isCloudMode() {
  return Boolean(useAuthStore.getState().isAuthenticated);
}

function isServerTaskId(id) {
  return typeof id === 'string' && !id.startsWith('temp_') && !id.startsWith('task_');
}

function saveLocalIfGuest(tasks) {
  if (!isCloudMode()) {
    storageService.saveLocalTasks(tasks);
  }
}

function persistSessionAndReturn(activeSession) {
  storageService.saveActiveSession(activeSession);
  return { activeSession };
}

function commitElapsedOnTasks(tasks, session, now = Date.now()) {
  if (!session || session.status !== 'running' || !session.endTime || !session.lastCommittedAt) {
    return { tasks, session, changedTask: null };
  }

  const effectiveNow = Math.min(now, session.endTime);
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

const initialAuth = useAuthStore.getState().isAuthenticated;
const initialTasks = initialAuth ? [] : storageService.loadLocalTasks();
const initialPrefs = storageService.loadPreferences();
const initialRawSession = storageService.loadActiveSession();

// Reconcile any elapsed time that passed while the browser was closed/reloading (SRS Sec. 5.3)
const reconciled = commitElapsedOnTasks(initialTasks, initialRawSession, Date.now());
if (!initialAuth && reconciled.tasks !== initialTasks) {
  storageService.saveLocalTasks(reconciled.tasks);
}
if (reconciled.session !== initialRawSession) {
  storageService.saveActiveSession(reconciled.session);
}

export const useTaskStore = create((set, get) => ({
  tasks: reconciled.tasks,
  activeSession: reconciled.session,
  selectedDate: getLocalDateKey(new Date()),
  activeView: 'workspace', // 'workspace' | 'timeline' | 'summary'
  statusFilter: 'all', // 'all' | 'active' | 'completed'
  categoryFilter: 'all',
  searchQuery: '',
  preferences: initialPrefs,

  // Cloud Sync UI States
  isLoadingTasks: false,
  isSyncing: false,
  syncError: null,
  prefilledSlot: null,

  setActiveView: (activeView) => set({ activeView }),
  clearSyncError: () => set({ syncError: null }),
  setPrefilledSlot: (prefilledSlot) => set({ prefilledSlot }),
  clearPrefilledSlot: () => set({ prefilledSlot: null }),

  loadTasksForDate: async (dateKeyParam) => {
    const targetDate = dateKeyParam || get().selectedDate;

    if (!isCloudMode()) {
      const localTasks = storageService.loadLocalTasks();
      set({ tasks: localTasks, isLoadingTasks: false, syncError: null });
      return;
    }

    set({ isLoadingTasks: true, syncError: null });
    try {
      const cloudTasks = await storageService.fetchCloudTasks(targetDate);
      const { activeSession, tasks: prevTasks } = get();

      // Keep activeSession's task available if user navigates to another day mid-focus
      const activeFromOtherDay =
        activeSession && !cloudTasks.some((t) => t.id === activeSession.taskId)
          ? prevTasks.find((t) => t.id === activeSession.taskId)
          : null;

      // Reconcile any offline session elapsed time onto newly loaded active task
      let merged = activeFromOtherDay ? [...cloudTasks, activeFromOtherDay] : cloudTasks;
      const postLoadReconciled = commitElapsedOnTasks(merged, get().activeSession, Date.now());
      merged = postLoadReconciled.tasks;
      if (postLoadReconciled.session !== get().activeSession) {
        storageService.saveActiveSession(postLoadReconciled.session);
      }

      set({
        tasks: merged,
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
    } catch (err) {
      set({
        isLoadingTasks: false,
        syncError: err.message || 'Failed to sync tasks from server.',
      });
    }
  },

  resetToGuestTasks: () => {
    const localTasks = storageService.loadLocalTasks();
    set({
      tasks: localTasks,
      isLoadingTasks: false,
      isSyncing: false,
      syncError: null,
    });
  },

  // Filters & Navigation
  setSelectedDate: (dateKey) => {
    set({ selectedDate: dateKey });
    if (isCloudMode()) {
      get().loadTasksForDate(dateKey);
    }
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

  // Internal helper for Cloud PATCH sync with optimistic state & safe error reporting
  _syncPatch: async (taskId, patchPayload, previousTasks, { silent = false } = {}) => {
    if (!isCloudMode() || !isServerTaskId(taskId)) return;
    if (!silent) set({ isSyncing: true, syncError: null });
    try {
      const updated = await storageService.updateCloudTask(taskId, patchPayload);
      set((state) => ({
        tasks: state.tasks.map((t) => (t.id === taskId ? updated : t)),
        isSyncing: false,
      }));
    } catch (err) {
      if (!silent) {
        set({
          tasks: previousTasks,
          isSyncing: false,
          syncError: err.message || 'Failed to save changes to cloud.',
        });
      }
    }
  },

  // Task CRUD (FR-01, FR-05, FR-06, FR-07, FR-09)
  addTask: ({
    title,
    description = '',
    category = 'Deep Work',
    scheduledStart = null,
    scheduledEnd = null,
    durationMinutes = 30,
    dateKey,
    subtasks = [],
  }) => {
    const cleanTitle = sanitizeText(title, 140);
    if (!cleanTitle) return null;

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

    const newTask = {
      id: tempId,
      userId: cloud ? authUser?.id || 'cloud_user' : DEFAULT_USER_ID,
      title: cleanTitle,
      description: sanitizeText(description, 400),
      category: sanitizeText(category, 40) || 'Deep Work',
      status: 'pending',
      scheduledStart: scheduledStart || null,
      scheduledEnd: scheduledEnd || null,
      durationMinutes: Math.max(1, Math.round(Number(durationMinutes) || 30)),
      actualTimeSpentSeconds: 0,
      dateKey: resolvedDateKey,
      subtasks: normalizedSubtasks,
    };

    const previousTasks = get().tasks;
    const nextTasks = [newTask, ...previousTasks];
    saveLocalIfGuest(nextTasks);
    set({ tasks: nextTasks, syncError: null });

    if (cloud) {
      set({ isSyncing: true });
      storageService
        .createCloudTask({
          title: newTask.title,
          description: newTask.description,
          category: newTask.category,
          status: newTask.status,
          scheduledStart: newTask.scheduledStart,
          scheduledEnd: newTask.scheduledEnd,
          durationMinutes: newTask.durationMinutes,
          actualTimeSpentSeconds: 0,
          dateKey: newTask.dateKey,
          subtasks: newTask.subtasks,
        })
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

      const nextDuration =
        updates.durationMinutes !== undefined
          ? Math.max(1, Math.round(Number(updates.durationMinutes) || task.durationMinutes))
          : task.durationMinutes;

      patchedFields = {
        ...updates,
        title: nextTitle,
        description: nextDesc,
        category: nextCategory,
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

    saveLocalIfGuest(nextTasks);
    set({ tasks: nextTasks });

    if (patchedFields) {
      get()._syncPatch(taskId, patchedFields, previousTasks);
    }
  },

  deleteTask: (taskId) => {
    const { activeSession, tasks: previousTasks } = get();
    const nextTasks = previousTasks.filter((t) => t.id !== taskId);
    saveLocalIfGuest(nextTasks);

    if (activeSession?.taskId === taskId) {
      storageService.saveActiveSession(null);
      set({ tasks: nextTasks, activeSession: null });
    } else {
      set({ tasks: nextTasks });
    }

    if (isCloudMode() && isServerTaskId(taskId)) {
      set({ isSyncing: true, syncError: null });
      storageService
        .deleteCloudTask(taskId)
        .then(() => set({ isSyncing: false }))
        .catch((err) => {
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

    saveLocalIfGuest(nextTasks);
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
      if (task.id !== taskId) return task;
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

    saveLocalIfGuest(nextTasks);
    set({ tasks: nextTasks });

    if (patch) {
      get()._syncPatch(taskId, patch, previousTasks);
    }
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

    saveLocalIfGuest(nextTasks);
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

    saveLocalIfGuest(nextTasks);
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

    saveLocalIfGuest(nextTasks);
    set({ tasks: nextTasks });

    if (patch) {
      get()._syncPatch(taskId, patch, previousTasks);
    }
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

    saveLocalIfGuest(nextTasks);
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

    saveLocalIfGuest(nextTasks);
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

    saveLocalIfGuest(nextTasks);
    set({ tasks: nextTasks });

    if (updatedSubtasks) {
      get()._syncPatch(taskId, { subtasks: updatedSubtasks }, previousTasks);
    }
  },

  // Focus Mode & Drift-Free Timestamp Timer Actions (FR-10 – FR-13, Sec. 5.3)
  startFocus: (taskId) => {
    unlockAudio();
    const { tasks: previousTasks, activeSession } = get();
    const targetTask = previousTasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    if (activeSession && activeSession.taskId === taskId && activeSession.status !== 'completed_alert') {
      const updated = { ...activeSession, isOverlayOpen: true };
      set(persistSessionAndReturn(updated));
      return;
    }

    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);

    const nextTasks = committed.tasks.map((t) =>
      t.id === taskId ? { ...t, status: 'in_progress' } : t
    );
    saveLocalIfGuest(nextTasks);

    const durationMs = Math.max(1, Number(targetTask.durationMinutes) || 30) * 60 * 1000;
    const newSession = {
      taskId,
      status: 'running',
      totalDurationMs: durationMs,
      endTime: now + durationMs,
      remainingMsWhenPaused: null,
      lastCommittedAt: now,
      isOverlayOpen: true,
    };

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

  pauseFocus: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return;

    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);
    const remainingMs = Math.max(0, activeSession.endTime - now);

    const nextSession = {
      ...committed.session,
      status: 'paused',
      endTime: null,
      remainingMsWhenPaused: remainingMs,
    };

    saveLocalIfGuest(committed.tasks);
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
    if (!activeSession) return;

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
    if (activeSession.status === 'running') {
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
        totalDurationMs: committed.session.totalDurationMs + extraMs,
        endTime: now + extraMs,
        remainingMsWhenPaused: null,
        lastCommittedAt: now,
        isOverlayOpen: true,
      };
    }

    saveLocalIfGuest(nextTasks);
    storageService.saveActiveSession(nextSession);
    set({ tasks: nextTasks, activeSession: nextSession });

    if (patchPayload) {
      get()._syncPatch(activeSession.taskId, patchPayload, previousTasks, { silent: true });
    }
  },

  finishFocusTimer: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return false;

    const committed = commitElapsedOnTasks(
      previousTasks,
      activeSession,
      activeSession.endTime || Date.now()
    );
    const nextSession = {
      ...committed.session,
      status: 'completed_alert',
      endTime: null,
      remainingMsWhenPaused: 0,
      isOverlayOpen: true,
    };

    saveLocalIfGuest(committed.tasks);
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

    return true;
  },

  completeFocusTask: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession) return;

    const now = Date.now();
    const committed = commitElapsedOnTasks(previousTasks, activeSession, now);
    let completedTaskPatch = null;

    const nextTasks = committed.tasks.map((t) => {
      if (t.id !== activeSession.taskId) return t;
      completedTaskPatch = {
        status: 'completed',
        actualTimeSpentSeconds: t.actualTimeSpentSeconds,
      };
      return { ...t, ...completedTaskPatch };
    });

    saveLocalIfGuest(nextTasks);
    storageService.saveActiveSession(null);
    set({ tasks: nextTasks, activeSession: null });

    if (completedTaskPatch) {
      get()._syncPatch(activeSession.taskId, completedTaskPatch, previousTasks);
    }
  },

  stopFocusSession: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession) return;

    const committed = commitElapsedOnTasks(previousTasks, activeSession, Date.now());
    saveLocalIfGuest(committed.tasks);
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
    set(persistSessionAndReturn({ ...activeSession, isOverlayOpen: isOpen }));
  },

  commitRunningElapsed: () => {
    const { tasks: previousTasks, activeSession } = get();
    if (!activeSession || activeSession.status !== 'running') return;
    const committed = commitElapsedOnTasks(previousTasks, activeSession, Date.now());
    if (committed.tasks !== previousTasks) {
      saveLocalIfGuest(committed.tasks);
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

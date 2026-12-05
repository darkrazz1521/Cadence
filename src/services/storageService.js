import { STORAGE_KEYS, createStarterTasks } from '../constants/defaults';
import { getLocalDateKey } from '../utils/timeUtils';
import { apiRequest } from './apiClient';

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeGetItem(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function normalizeTask(task) {
  const dateKey =
    task.dateKey ||
    (task.scheduledStart ? getLocalDateKey(task.scheduledStart) : getLocalDateKey(new Date()));

  return {
    id: task.id,
    userId: task.userId || 'guest_local',
    title: task.title || 'Untitled Task',
    description: task.description || '',
    category: task.category || 'Deep Work',
    status: task.status || 'pending',
    scheduledStart: task.scheduledStart || null,
    scheduledEnd: task.scheduledEnd || null,
    durationMinutes: Number(task.durationMinutes) || 30,
    actualTimeSpentSeconds: Number(task.actualTimeSpentSeconds) || 0,
    dateKey,
    subtasks: Array.isArray(task.subtasks)
      ? task.subtasks.map((sub) => ({
          id: sub.id,
          title: sub.title || '',
          isCompleted: Boolean(sub.isCompleted),
        }))
      : [],
  };
}

/**
 * Hybrid Storage Service:
 * - Guest Mode: persists immediately to browser localStorage.
 * - Cloud Mode (Phase 3): syncs tasks with the Express/MongoDB REST API using Bearer JWT.
 */
export const storageService = {
  // --- Local Storage (Guest Mode + Session/Prefs Cache) ---
  loadLocalTasks() {
    const initialized = safeGetItem(STORAGE_KEYS.INITIALIZED);
    const rawTasks = safeGetItem(STORAGE_KEYS.TASKS);

    if (!initialized && rawTasks === null) {
      const starter = createStarterTasks(new Date()).map(normalizeTask);
      safeSetItem(STORAGE_KEYS.TASKS, JSON.stringify(starter));
      safeSetItem(STORAGE_KEYS.INITIALIZED, 'true');
      return starter;
    }

    const parsed = safeParse(rawTasks, []);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeTask);
  },

  peekExistingLocalTasks() {
    const rawTasks = safeGetItem(STORAGE_KEYS.TASKS);
    const parsed = safeParse(rawTasks, []);
    return Array.isArray(parsed) ? parsed.map(normalizeTask) : [];
  },

  saveLocalTasks(tasks) {
    safeSetItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    safeSetItem(STORAGE_KEYS.INITIALIZED, 'true');
  },

  loadTasks() {
    return this.loadLocalTasks();
  },

  saveTasks(tasks) {
    this.saveLocalTasks(tasks);
  },

  loadActiveSession() {
    const raw = safeGetItem(STORAGE_KEYS.ACTIVE_SESSION);
    const parsed = safeParse(raw, null);
    if (!parsed || !parsed.taskId) return null;
    return parsed;
  },

  saveActiveSession(session) {
    if (!session) {
      try {
        window.localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      } catch {
        // Ignore storage cleanup errors
      }
      return;
    }
    safeSetItem(STORAGE_KEYS.ACTIVE_SESSION, JSON.stringify(session));
  },

  loadPreferences() {
    const defaults = {
      soundEnabled: true,
      use12Hour: true,
    };
    const parsed = safeParse(safeGetItem(STORAGE_KEYS.PREFERENCES), {});
    return { ...defaults, ...(parsed || {}) };
  },

  savePreferences(prefs) {
    safeSetItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(prefs));
  },

  // --- Cloud REST API Sync (Phase 3) ---
  async fetchCloudTasks(dateKey) {
    const query = dateKey ? `?date=${encodeURIComponent(dateKey)}` : '';
    const data = await apiRequest(`/api/tasks${query}`);
    return (data.tasks || []).map(normalizeTask);
  },

  async createCloudTask(payload) {
    const data = await apiRequest('/api/tasks', {
      method: 'POST',
      body: payload,
    });
    return normalizeTask(data.task);
  },

  async bulkImportCloudTasks(tasks) {
    const data = await apiRequest('/api/tasks/bulk', {
      method: 'POST',
      body: { tasks },
    });
    return (data.tasks || []).map(normalizeTask);
  },

  async updateCloudTask(taskId, updates) {
    const data = await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: updates,
    });
    return normalizeTask(data.task);
  },

  async deleteCloudTask(taskId) {
    await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
    return taskId;
  },
};

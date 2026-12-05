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
  const isInbox = Boolean(task.isInbox);
  const dateKey = isInbox
    ? null
    : task.dateKey ||
      (task.scheduledStart ? getLocalDateKey(task.scheduledStart) : getLocalDateKey(new Date()));

  return {
    id: task.id,
    userId: task.userId || 'guest_local',
    title: task.title || 'Untitled Task',
    description: task.description || '',
    category: task.category || 'Deep Work',
    status: task.status || 'pending',
    scheduledStart: isInbox ? null : task.scheduledStart || null,
    scheduledEnd: isInbox ? null : task.scheduledEnd || null,
    durationMinutes: Number(task.durationMinutes) || 30,
    actualTimeSpentSeconds: Number(task.actualTimeSpentSeconds) || 0,
    isInbox,
    dateKey,
    recurrence: isInbox ? 'none' : task.recurrence || 'none',
    recurrenceSourceId: task.recurrenceSourceId || null,
    templateId: task.templateId || null,
    templateItemId: task.templateItemId || null,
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
 * - Guest Mode: persists tasks, inbox items, and routine templates to localStorage.
 * - Cloud Mode (Phase 3–5): syncs tasks, inbox, recurring items, and templates with Express/MongoDB REST API.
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

  loadLocalTemplates() {
    const raw = safeGetItem(STORAGE_KEYS.TEMPLATES);
    const parsed = safeParse(raw, []);
    return Array.isArray(parsed) ? parsed : [];
  },

  saveLocalTemplates(templates) {
    safeSetItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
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
      ambientSound: 'off',
      ambientVolume: 0.45,
      defaultCyclePreset: 'off',
    };
    const parsed = safeParse(safeGetItem(STORAGE_KEYS.PREFERENCES), {});
    return { ...defaults, ...(parsed || {}) };
  },

  savePreferences(prefs) {
    safeSetItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(prefs));
  },

  loadScratchpad() {
    const parsed = safeParse(safeGetItem(STORAGE_KEYS.SCRATCHPAD), []);
    return Array.isArray(parsed) ? parsed : [];
  },

  saveScratchpad(notes) {
    safeSetItem(STORAGE_KEYS.SCRATCHPAD, JSON.stringify(notes));
  },

  getRolloverDismissedDate() {
    return safeGetItem(STORAGE_KEYS.ROLLOVER_DISMISSED_DATE);
  },

  setRolloverDismissedDate(dateKey) {
    if (!dateKey) {
      try {
        window.localStorage.removeItem(STORAGE_KEYS.ROLLOVER_DISMISSED_DATE);
      } catch {
        // Ignore
      }
      return;
    }
    safeSetItem(STORAGE_KEYS.ROLLOVER_DISMISSED_DATE, dateKey);
  },

  // --- Cloud REST API Sync (Tasks, Brain Dump Inbox & Rollover) ---
  async fetchCloudTasks(dateKey) {
    const query = dateKey ? `?date=${encodeURIComponent(dateKey)}` : '';
    const data = await apiRequest(`/api/tasks${query}`);
    return (data.tasks || []).map(normalizeTask);
  },

  async fetchIncompleteTasksForDate(dateKey) {
    const data = await apiRequest(
      `/api/tasks?date=${encodeURIComponent(dateKey)}&incompleteOnly=true`
    );
    return (data.tasks || []).map(normalizeTask);
  },

  async rolloverCloudTasks(taskIds, action, targetDateKey) {
    const data = await apiRequest('/api/tasks/rollover', {
      method: 'POST',
      body: { taskIds, action, targetDateKey },
    });
    return (data.updatedTasks || []).map(normalizeTask);
  },

  async fetchCloudInbox() {
    const data = await apiRequest('/api/tasks?inbox=true');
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

  // --- Cloud Routine Templates ---
  async fetchCloudTemplates() {
    const data = await apiRequest('/api/templates');
    return data.templates || [];
  },

  async createCloudTemplate(payload) {
    const data = await apiRequest('/api/templates', {
      method: 'POST',
      body: payload,
    });
    return data.template;
  },

  async deleteCloudTemplate(templateId) {
    await apiRequest(`/api/templates/${encodeURIComponent(templateId)}`, {
      method: 'DELETE',
    });
    return templateId;
  },

  async applyCloudTemplate(templateId, dateKey, timezoneOffsetMinutes) {
    const data = await apiRequest(`/api/templates/${encodeURIComponent(templateId)}/apply`, {
      method: 'POST',
      body: { dateKey, timezoneOffsetMinutes },
    });
    return {
      appliedTasks: (data.appliedTasks || []).map(normalizeTask),
      skippedCount: data.skippedCount || 0,
      totalInTemplate: data.totalInTemplate || 0,
    };
  },

  // --- Phase 7: Analytics & Weekly Category Goals ---
  loadLocalGoals() {
    const parsed = safeParse(safeGetItem(STORAGE_KEYS.GOALS), {});
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result = {};
    for (const [key, val] of Object.entries(parsed)) {
      const hours = Number(val);
      if (key && Number.isFinite(hours) && hours > 0) {
        result[key] = Math.round(hours * 10) / 10;
      }
    }
    return result;
  },

  saveLocalGoals(goals) {
    safeSetItem(STORAGE_KEYS.GOALS, JSON.stringify(goals || {}));
  },

  async fetchCloudAnalytics(days = 90, todayKey) {
    const params = new URLSearchParams({ days: String(days) });
    if (todayKey) params.set('today', todayKey);
    return apiRequest(`/api/tasks/analytics?${params.toString()}`);
  },

  async fetchCloudGoals() {
    const data = await apiRequest('/api/goals');
    return data.goals || {};
  },

  async updateCloudGoals(goals) {
    const data = await apiRequest('/api/goals', {
      method: 'PUT',
      body: { goals },
    });
    return data.goals || {};
  },
};

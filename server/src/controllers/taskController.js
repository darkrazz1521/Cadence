import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Task } from '../models/Task.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_STATUSES = new Set(['pending', 'in_progress', 'completed']);

function getLocalDateKeyFallback(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function parseScheduleDates(scheduledStart, scheduledEnd) {
  const start = scheduledStart ? new Date(scheduledStart) : null;
  const end = scheduledEnd ? new Date(scheduledEnd) : null;

  if (start && Number.isNaN(start.getTime())) {
    return { error: 'Invalid scheduledStart timestamp.' };
  }
  if (end && Number.isNaN(end.getTime())) {
    return { error: 'Invalid scheduledEnd timestamp.' };
  }
  if (start && end && end.getTime() <= start.getTime()) {
    return { error: 'scheduledEnd must be later than scheduledStart.' };
  }

  return { start, end, error: null };
}

function sanitizeSubtasks(rawSubtasks) {
  if (!Array.isArray(rawSubtasks)) return [];
  return rawSubtasks
    .map((sub) => {
      if (!sub || typeof sub !== 'object') return null;
      const title = typeof sub.title === 'string' ? sub.title.trim().slice(0, 160) : '';
      if (!title) return null;
      const id =
        typeof sub.id === 'string' && sub.id.trim()
          ? sub.id.trim().slice(0, 64)
          : `sub_${crypto.randomUUID().slice(0, 12)}`;
      return {
        id,
        title,
        isCompleted: Boolean(sub.isCompleted),
      };
    })
    .filter(Boolean);
}

function buildTaskPayload(body, userId) {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  if (!title) {
    return { error: 'Task title is required.' };
  }

  const { start, end, error } = parseScheduleDates(body.scheduledStart, body.scheduledEnd);
  if (error) {
    return { error };
  }

  let dateKey = typeof body.dateKey === 'string' ? body.dateKey.trim() : '';
  if (!dateKey && start) {
    dateKey = getLocalDateKeyFallback(start);
  }
  if (!dateKey) {
    dateKey = getLocalDateKeyFallback(new Date());
  }
  if (!DATE_KEY_REGEX.test(dateKey)) {
    return { error: 'dateKey must use YYYY-MM-DD format.' };
  }

  const status = ALLOWED_STATUSES.has(body.status) ? body.status : 'pending';
  const durationMinutes =
    body.durationMinutes !== undefined
      ? Math.max(1, Math.min(1440, Math.round(Number(body.durationMinutes) || 30)))
      : start && end
      ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000))
      : 30;

  const actualTimeSpentSeconds = Math.max(0, Math.floor(Number(body.actualTimeSpentSeconds) || 0));

  return {
    data: {
      userId,
      title,
      description:
        typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '',
      category:
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 40)
          : 'Deep Work',
      status,
      scheduledStart: start,
      scheduledEnd: end,
      durationMinutes,
      actualTimeSpentSeconds,
      dateKey,
      subtasks: sanitizeSubtasks(body.subtasks),
    },
  };
}

export async function getTasks(req, res, next) {
  try {
    const { date } = req.query;
    const filter = { userId: req.user._id };

    if (date !== undefined) {
      if (typeof date !== 'string' || !DATE_KEY_REGEX.test(date)) {
        return res.status(400).json({ error: 'Query parameter "date" must be YYYY-MM-DD.' });
      }
      filter.dateKey = date;
    }

    const tasks = await Task.find(filter).sort({ scheduledStart: 1, createdAt: -1 });
    return res.status(200).json({ tasks: tasks.map((t) => t.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const { data, error } = buildTaskPayload(req.body || {}, req.user._id);
    if (error) {
      return res.status(400).json({ error });
    }

    const task = await Task.create(data);
    return res.status(201).json({ task: task.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function bulkImportTasks(req, res, next) {
  try {
    const rawList = req.body?.tasks;
    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({ error: 'Provide a non-empty tasks array to import.' });
    }
    if (rawList.length > 100) {
      return res.status(400).json({ error: 'Cannot import more than 100 tasks at once.' });
    }

    const docs = [];
    for (const item of rawList) {
      const { data, error } = buildTaskPayload(item || {}, req.user._id);
      if (error) {
        return res.status(400).json({ error: `Invalid task in import batch: ${error}` });
      }
      docs.push(data);
    }

    const created = await Task.insertMany(docs);
    return res.status(201).json({ tasks: created.map((t) => t.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid task ID format.' });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (task.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Forbidden: you do not own this task.' });
    }

    const updates = req.body || {};

    if (updates.title !== undefined) {
      const cleanTitle = typeof updates.title === 'string' ? updates.title.trim().slice(0, 140) : '';
      if (!cleanTitle) {
        return res.status(400).json({ error: 'Task title cannot be empty.' });
      }
      task.title = cleanTitle;
    }

    if (updates.description !== undefined) {
      task.description =
        typeof updates.description === 'string' ? updates.description.trim().slice(0, 400) : '';
    }

    if (updates.category !== undefined && typeof updates.category === 'string') {
      const cleanCat = updates.category.trim().slice(0, 40);
      if (cleanCat) task.category = cleanCat;
    }

    if (updates.status !== undefined) {
      if (!ALLOWED_STATUSES.has(updates.status)) {
        return res.status(400).json({ error: 'Invalid status value.' });
      }
      task.status = updates.status;
    }

    const nextScheduledStart =
      updates.scheduledStart !== undefined ? updates.scheduledStart : task.scheduledStart;
    const nextScheduledEnd =
      updates.scheduledEnd !== undefined ? updates.scheduledEnd : task.scheduledEnd;

    const { start, end, error } = parseScheduleDates(nextScheduledStart, nextScheduledEnd);
    if (error) {
      return res.status(400).json({ error });
    }
    task.scheduledStart = start;
    task.scheduledEnd = end;

    if (updates.dateKey !== undefined) {
      if (typeof updates.dateKey !== 'string' || !DATE_KEY_REGEX.test(updates.dateKey.trim())) {
        return res.status(400).json({ error: 'dateKey must use YYYY-MM-DD format.' });
      }
      task.dateKey = updates.dateKey.trim();
    } else if (updates.scheduledStart !== undefined && start) {
      task.dateKey = getLocalDateKeyFallback(start);
    }

    if (updates.durationMinutes !== undefined) {
      const mins = Number(updates.durationMinutes);
      if (Number.isNaN(mins) || mins < 1 || mins > 1440) {
        return res.status(400).json({ error: 'durationMinutes must be between 1 and 1440.' });
      }
      task.durationMinutes = Math.round(mins);
    }

    if (updates.actualTimeSpentSeconds !== undefined) {
      const secs = Number(updates.actualTimeSpentSeconds);
      if (Number.isNaN(secs) || secs < 0) {
        return res.status(400).json({ error: 'actualTimeSpentSeconds cannot be negative.' });
      }
      task.actualTimeSpentSeconds = Math.floor(secs);
    }

    if (updates.subtasks !== undefined) {
      task.subtasks = sanitizeSubtasks(updates.subtasks);
    }

    await task.save();
    return res.status(200).json({ task: task.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid task ID format.' });
    }

    const task = await Task.findById(id);
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }
    if (task.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Forbidden: you do not own this task.' });
    }

    await task.deleteOne();
    return res.status(200).json({ message: 'Task deleted.', id });
  } catch (err) {
    return next(err);
  }
}

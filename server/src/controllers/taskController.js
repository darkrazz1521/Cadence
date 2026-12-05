import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Task } from '../models/Task.js';
import {
  buildTaskAnalytics,
  getMondayOfWeekKey,
  shiftDateKeyUtc,
} from '../utils/analytics.js';
import { doesRecurrenceMatchDate, shiftDateByKeyDelta } from '../utils/recurrence.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_STATUSES = new Set(['pending', 'in_progress', 'completed']);
const ALLOWED_RECURRENCES = new Set(['none', 'daily', 'weekdays', 'weekly']);
const ALLOWED_PRIORITIES = new Set(['p1', 'p2', 'p3']);
const ALLOWED_ENERGIES = new Set(['deep', 'light']);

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

function sanitizeSubtasks(rawSubtasks, resetCompletion = false) {
  if (!Array.isArray(rawSubtasks)) return [];
  return rawSubtasks
    .map((sub) => {
      if (!sub || typeof sub !== 'object') return null;
      const title = typeof sub.title === 'string' ? sub.title.trim().slice(0, 160) : '';
      if (!title) return null;
      const id =
        !resetCompletion && typeof sub.id === 'string' && sub.id.trim()
          ? sub.id.trim().slice(0, 64)
          : `sub_${crypto.randomUUID().slice(0, 12)}`;
      return {
        id,
        title,
        isCompleted: resetCompletion ? false : Boolean(sub.isCompleted),
      };
    })
    .filter(Boolean);
}

function buildTaskPayload(body, userId) {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  if (!title) {
    return { error: 'Task title is required.' };
  }

  let priority = 'p2';
  if (body.priority !== undefined && body.priority !== null) {
    if (!ALLOWED_PRIORITIES.has(body.priority)) {
      return { error: 'priority must be p1, p2, or p3.' };
    }
    priority = body.priority;
  }

  let energy = 'deep';
  if (body.energy !== undefined && body.energy !== null) {
    if (!ALLOWED_ENERGIES.has(body.energy)) {
      return { error: 'energy must be deep or light.' };
    }
    energy = body.energy;
  }

  const isInbox = Boolean(body.isInbox);

  if (isInbox) {
    const durationMinutes =
      body.durationMinutes !== undefined
        ? Math.max(1, Math.min(1440, Math.round(Number(body.durationMinutes) || 30)))
        : 30;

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
        priority,
        energy,
        status: 'pending',
        scheduledStart: null,
        scheduledEnd: null,
        durationMinutes,
        actualTimeSpentSeconds: 0,
        isInbox: true,
        dateKey: null,
        recurrence: 'none',
        recurrenceSourceId: null,
        templateId: null,
        templateItemId: null,
        subtasks: sanitizeSubtasks(body.subtasks),
      },
    };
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
  const recurrence = ALLOWED_RECURRENCES.has(body.recurrence) ? body.recurrence : 'none';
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
      priority,
      energy,
      status,
      scheduledStart: start,
      scheduledEnd: end,
      durationMinutes,
      actualTimeSpentSeconds,
      isInbox: false,
      dateKey,
      recurrence,
      recurrenceSourceId:
        typeof body.recurrenceSourceId === 'string' ? body.recurrenceSourceId : null,
      templateId: typeof body.templateId === 'string' ? body.templateId : null,
      templateItemId: typeof body.templateItemId === 'string' ? body.templateItemId : null,
      subtasks: sanitizeSubtasks(body.subtasks),
    },
  };
}

/**
 * Idempotently materializes matching recurring master tasks onto targetDateKey.
 */
async function materializeRecurringTasksForDate(userId, targetDateKey) {
  const masterTasks = await Task.find({
    userId,
    isInbox: { $ne: true },
    recurrenceSourceId: null,
    recurrence: { $in: ['daily', 'weekdays', 'weekly'] },
    dateKey: { $lt: targetDateKey },
  });

  if (masterTasks.length === 0) return;

  const existingOnDate = await Task.find({
    userId,
    dateKey: targetDateKey,
    isInbox: { $ne: true },
  }).select('_id recurrenceSourceId');

  const existingSourceIds = new Set(
    existingOnDate
      .map((t) => t.recurrenceSourceId || t._id.toString())
      .filter(Boolean)
  );

  const toCreate = [];
  for (const master of masterTasks) {
    const masterId = master._id.toString();
    if (existingSourceIds.has(masterId)) continue;
    if (!doesRecurrenceMatchDate(master.dateKey, master.recurrence, targetDateKey)) {
      continue;
    }

    toCreate.push({
      userId,
      title: master.title,
      description: master.description,
      category: master.category,
      priority: master.priority || 'p2',
      energy: master.energy || 'deep',
      status: 'pending',
      scheduledStart: shiftDateByKeyDelta(master.scheduledStart, master.dateKey, targetDateKey),
      scheduledEnd: shiftDateByKeyDelta(master.scheduledEnd, master.dateKey, targetDateKey),
      durationMinutes: master.durationMinutes,
      actualTimeSpentSeconds: 0,
      isInbox: false,
      dateKey: targetDateKey,
      recurrence: master.recurrence,
      recurrenceSourceId: masterId,
      templateId: null,
      templateItemId: null,
      subtasks: sanitizeSubtasks(master.subtasks, true),
    });
    existingSourceIds.add(masterId);
  }

  if (toCreate.length > 0) {
    await Task.insertMany(toCreate);
  }
}

export async function getTasks(req, res, next) {
  try {
    const { date, startDate, endDate, inbox, incompleteOnly, includeAll } = req.query;

    if (includeAll === 'true') {
      const allTasks = await Task.find({ userId: req.user._id }).sort({
        dateKey: -1,
        scheduledStart: 1,
        createdAt: -1,
      });
      return res.status(200).json({ tasks: allTasks.map((t) => t.toJSON()) });
    }

    if (inbox === 'true') {
      const inboxTasks = await Task.find({
        userId: req.user._id,
        isInbox: true,
      }).sort({ createdAt: -1 });
      return res.status(200).json({ tasks: inboxTasks.map((t) => t.toJSON()) });
    }

    const filter = { userId: req.user._id, isInbox: { $ne: true } };

    if (startDate !== undefined || endDate !== undefined) {
      if (
        typeof startDate !== 'string' ||
        typeof endDate !== 'string' ||
        !DATE_KEY_REGEX.test(startDate) ||
        !DATE_KEY_REGEX.test(endDate) ||
        endDate < startDate
      ) {
        return res.status(400).json({
          error: 'startDate and endDate must be valid YYYY-MM-DD keys with endDate >= startDate.',
        });
      }

      // Materialize recurring blocks for each date in range (capped at 31 days safety limit)
      let cursor = startDate;
      let steps = 0;
      while (cursor <= endDate && steps < 31) {
        await materializeRecurringTasksForDate(req.user._id, cursor);
        cursor = shiftDateKeyUtc(cursor, 1);
        steps += 1;
      }

      filter.dateKey = { $gte: startDate, $lte: endDate };
    } else if (date !== undefined) {
      if (typeof date !== 'string' || !DATE_KEY_REGEX.test(date)) {
        return res.status(400).json({ error: 'Query parameter "date" must be YYYY-MM-DD.' });
      }
      if (incompleteOnly !== 'true') {
        await materializeRecurringTasksForDate(req.user._id, date);
      }
      filter.dateKey = date;
    }

    if (incompleteOnly === 'true') {
      filter.status = { $ne: 'completed' };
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

    const legacyIdMap = new Map();
    const prepared = [];

    for (const item of rawList) {
      const { data, error } = buildTaskPayload(item || {}, req.user._id);
      if (error) {
        return res.status(400).json({ error: `Invalid task in import batch: ${error}` });
      }
      const newObjectId = new mongoose.Types.ObjectId();
      if (typeof item?.id === 'string' && item.id.trim()) {
        legacyIdMap.set(item.id.trim(), newObjectId.toString());
      }
      prepared.push({ ...data, _id: newObjectId });
    }

    const docs = prepared.map((doc) => ({
      ...doc,
      recurrenceSourceId:
        doc.recurrenceSourceId && legacyIdMap.has(doc.recurrenceSourceId)
          ? legacyIdMap.get(doc.recurrenceSourceId)
          : doc.recurrenceSourceId,
    }));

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

    if (updates.priority !== undefined) {
      if (!ALLOWED_PRIORITIES.has(updates.priority)) {
        return res.status(400).json({ error: 'priority must be p1, p2, or p3.' });
      }
      task.priority = updates.priority;
    }

    if (updates.energy !== undefined) {
      if (!ALLOWED_ENERGIES.has(updates.energy)) {
        return res.status(400).json({ error: 'energy must be deep or light.' });
      }
      task.energy = updates.energy;
    }

    if (updates.status !== undefined) {
      if (!ALLOWED_STATUSES.has(updates.status)) {
        return res.status(400).json({ error: 'Invalid status value.' });
      }
      task.status = updates.status;
    }

    if (updates.isInbox !== undefined) {
      task.isInbox = Boolean(updates.isInbox);
    }

    if (task.isInbox) {
      task.dateKey = null;
      task.scheduledStart = null;
      task.scheduledEnd = null;
      task.recurrence = 'none';
      task.recurrenceSourceId = null;
    } else {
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
        if (
          updates.dateKey === null ||
          typeof updates.dateKey !== 'string' ||
          !DATE_KEY_REGEX.test(updates.dateKey.trim())
        ) {
          return res.status(400).json({ error: 'dateKey must use YYYY-MM-DD format.' });
        }
        task.dateKey = updates.dateKey.trim();
      } else if (updates.scheduledStart !== undefined && start) {
        task.dateKey = getLocalDateKeyFallback(start);
      } else if (!task.dateKey) {
        task.dateKey = getLocalDateKeyFallback(new Date());
      }
    }

    if (updates.recurrence !== undefined) {
      if (!ALLOWED_RECURRENCES.has(updates.recurrence)) {
        return res.status(400).json({ error: 'Invalid recurrence value.' });
      }
      task.recurrence = task.isInbox ? 'none' : updates.recurrence;

      // If turning recurrence off on a materialized occurrence, stop future repeats on master too
      if (updates.recurrence === 'none' && task.recurrenceSourceId) {
        if (mongoose.isValidObjectId(task.recurrenceSourceId)) {
          await Task.updateOne(
            { _id: task.recurrenceSourceId, userId: req.user._id },
            { recurrence: 'none' }
          );
        }
      }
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

export async function rolloverTasks(req, res, next) {
  try {
    const { taskIds, targetDateKey, action } = req.body || {};

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      return res.status(400).json({ error: 'Provide a non-empty taskIds array.' });
    }
    if (taskIds.length > 100) {
      return res.status(400).json({ error: 'Cannot roll over more than 100 tasks at once.' });
    }
    if (action !== 'move_to_date' && action !== 'send_to_inbox') {
      return res
        .status(400)
        .json({ error: 'action must be "move_to_date" or "send_to_inbox".' });
    }

    const uniqueIds = [...new Set(taskIds.map((id) => String(id)))];
    for (const id of uniqueIds) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ error: 'Invalid task ID format in taskIds.' });
      }
    }

    let resolvedTargetDate = null;
    if (action === 'move_to_date') {
      resolvedTargetDate =
        typeof targetDateKey === 'string' && targetDateKey.trim()
          ? targetDateKey.trim()
          : getLocalDateKeyFallback(new Date());
      if (!DATE_KEY_REGEX.test(resolvedTargetDate)) {
        return res.status(400).json({ error: 'targetDateKey must use YYYY-MM-DD format.' });
      }
    }

    const foundTasks = await Task.find({ _id: { $in: uniqueIds } });
    if (foundTasks.length === 0) {
      return res.status(404).json({ error: 'No matching tasks found.' });
    }

    const unauthorized = foundTasks.some(
      (t) => t.userId.toString() !== req.user._id.toString()
    );
    if (unauthorized) {
      return res.status(403).json({ error: 'Forbidden: you do not own all selected tasks.' });
    }

    const updatedTasks = [];
    for (const task of foundTasks) {
      if (action === 'move_to_date') {
        task.isInbox = false;
        task.dateKey = resolvedTargetDate;
        task.scheduledStart = null;
        task.scheduledEnd = null;
      } else {
        task.isInbox = true;
        task.dateKey = null;
        task.scheduledStart = null;
        task.scheduledEnd = null;
        task.recurrence = 'none';
        task.recurrenceSourceId = null;
      }
      await task.save();
      updatedTasks.push(task.toJSON());
    }

    return res.status(200).json({ updatedTasks });
  } catch (err) {
    return next(err);
  }
}

export async function getTaskAnalytics(req, res, next) {
  try {
    const rawDays = req.query.days;
    let days = 90;
    if (rawDays !== undefined) {
      const parsedDays = Number(rawDays);
      if (!Number.isInteger(parsedDays) || parsedDays < 7 || parsedDays > 365) {
        return res
          .status(400)
          .json({ error: 'days query parameter must be an integer between 7 and 365.' });
      }
      days = parsedDays;
    }

    const rawToday = typeof req.query.today === 'string' ? req.query.today.trim() : '';
    const todayKey = rawToday || getLocalDateKeyFallback(new Date());
    if (!DATE_KEY_REGEX.test(todayKey)) {
      return res.status(400).json({ error: 'today query parameter must use YYYY-MM-DD format.' });
    }

    const startDateKey = shiftDateKeyUtc(todayKey, -(days - 1));
    const weekStartKey = getMondayOfWeekKey(todayKey);
    const queryStartKey = startDateKey <= weekStartKey ? startDateKey : weekStartKey;

    const tasks = await Task.find({
      userId: req.user._id,
      isInbox: { $ne: true },
      dateKey: { $gte: queryStartKey, $lte: todayKey },
    }).lean();

    const analytics = buildTaskAnalytics(tasks, { days, todayKey });
    return res.status(200).json(analytics);
  } catch (err) {
    return next(err);
  }
}

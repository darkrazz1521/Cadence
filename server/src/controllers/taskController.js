import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Task } from '../models/Task.js';
import {
  buildTaskAnalytics,
  getMondayOfWeekKey,
  shiftDateKeyUtc,
} from '../utils/analytics.js';
import { doesRecurrenceMatchDate, shiftDateByKeyDelta } from '../utils/recurrence.js';
import {
  getInclusiveDateSpanDays,
  isSafeCategoryKey,
  isValidDateKey,
  parseBoundedFiniteNumber,
} from '../utils/validation.js';

const MAX_SUBTASKS_PER_TASK = 50;
const MAX_ACTUAL_SECONDS = 31622400; // 366 days
const MAX_TASK_RANGE_DAYS = 90;
const ALLOWED_STATUSES = new Set(['pending', 'in_progress', 'completed']);
const ALLOWED_TIMER_MODES = new Set(['countdown', 'stopwatch']);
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
    .slice(0, MAX_SUBTASKS_PER_TASK)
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

function resolveOptionalDuration(rawDuration, fallback = 30, timerMode = 'countdown') {
  const minMins = timerMode === 'stopwatch' ? 0 : 1;
  if (rawDuration === undefined || rawDuration === null) {
    return { value: Math.max(minMins, fallback), error: null };
  }
  return parseBoundedFiniteNumber(rawDuration, {
    min: minMins,
    max: 1440,
    integer: true,
    fieldName: 'durationMinutes',
  });
}

function resolveCategory(rawCategory, fallback = 'Deep Work') {
  if (typeof rawCategory !== 'string' || !rawCategory.trim()) return fallback;
  return isSafeCategoryKey(rawCategory) ? rawCategory.trim().slice(0, 40) : fallback;
}

function sanitizeOptionalRefId(rawVal) {
  if (typeof rawVal !== 'string') return null;
  const trimmed = rawVal.trim().slice(0, 64);
  return trimmed || null;
}

function buildTaskPayload(body, userId) {
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
  if (!title) {
    return { error: 'Task title is required.' };
  }

  if (Array.isArray(body.subtasks) && body.subtasks.length > MAX_SUBTASKS_PER_TASK) {
    return { error: `A task cannot exceed ${MAX_SUBTASKS_PER_TASK} sub-tasks.` };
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

  let timerMode = 'countdown';
  if (body.timerMode !== undefined && body.timerMode !== null) {
    if (!ALLOWED_TIMER_MODES.has(body.timerMode)) {
      return { error: 'timerMode must be countdown or stopwatch.' };
    }
    timerMode = body.timerMode;
  }

  const isInbox = Boolean(body.isInbox);

  if (isInbox) {
    const parsedDur = resolveOptionalDuration(
      body.durationMinutes,
      timerMode === 'stopwatch' ? 0 : 30,
      timerMode
    );
    if (parsedDur.error) {
      return { error: parsedDur.error };
    }

    return {
      data: {
        userId,
        title,
        description:
          typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '',
        category: resolveCategory(body.category, 'Deep Work'),
        priority,
        energy,
        timerMode,
        status: 'pending',
        scheduledStart: null,
        scheduledEnd: null,
        durationMinutes: parsedDur.value,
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
  if (!isValidDateKey(dateKey)) {
    return { error: 'dateKey must use YYYY-MM-DD format.' };
  }

  const status = ALLOWED_STATUSES.has(body.status) ? body.status : 'pending';
  const recurrence = ALLOWED_RECURRENCES.has(body.recurrence) ? body.recurrence : 'none';

  const defaultDur =
    timerMode === 'stopwatch'
      ? 0
      : start && end
      ? Math.max(1, Math.min(1440, Math.round((end.getTime() - start.getTime()) / 60000)))
      : 30;
  const parsedDur = resolveOptionalDuration(body.durationMinutes, defaultDur, timerMode);
  if (parsedDur.error) {
    return { error: parsedDur.error };
  }

  let actualTimeSpentSeconds = 0;
  if (body.actualTimeSpentSeconds !== undefined && body.actualTimeSpentSeconds !== null) {
    const parsedSecs = parseBoundedFiniteNumber(body.actualTimeSpentSeconds, {
      min: 0,
      max: MAX_ACTUAL_SECONDS,
      integer: true,
      fieldName: 'actualTimeSpentSeconds',
    });
    if (parsedSecs.error) {
      return { error: parsedSecs.error };
    }
    actualTimeSpentSeconds = Math.floor(Number(body.actualTimeSpentSeconds));
  }

  return {
    data: {
      userId,
      title,
      description:
        typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '',
      category: resolveCategory(body.category, 'Deep Work'),
      priority,
      energy,
      timerMode,
      status,
      scheduledStart: start,
      scheduledEnd: end,
      durationMinutes: parsedDur.value,
      actualTimeSpentSeconds,
      isInbox: false,
      dateKey,
      recurrence,
      recurrenceSourceId: sanitizeOptionalRefId(body.recurrenceSourceId),
      templateId: sanitizeOptionalRefId(body.templateId),
      templateItemId: sanitizeOptionalRefId(body.templateItemId),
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
      const allTasks = await Task.find({ userId: req.user._id })
        .sort({
          dateKey: -1,
          scheduledStart: 1,
          createdAt: -1,
        })
        .limit(2000);
      return res.status(200).json({ tasks: allTasks.map((t) => t.toJSON()) });
    }

    if (inbox === 'true') {
      const inboxTasks = await Task.find({
        userId: req.user._id,
        isInbox: true,
      })
        .sort({ createdAt: -1 })
        .limit(1000);
      return res.status(200).json({ tasks: inboxTasks.map((t) => t.toJSON()) });
    }

    const filter = { userId: req.user._id, isInbox: { $ne: true } };

    if (startDate !== undefined || endDate !== undefined) {
      if (
        typeof startDate !== 'string' ||
        typeof endDate !== 'string' ||
        !isValidDateKey(startDate) ||
        !isValidDateKey(endDate) ||
        endDate < startDate
      ) {
        return res.status(400).json({
          error: 'startDate and endDate must be valid YYYY-MM-DD keys with endDate >= startDate.',
        });
      }
      if (getInclusiveDateSpanDays(startDate, endDate) > MAX_TASK_RANGE_DAYS) {
        return res.status(400).json({
          error: `Date range cannot exceed ${MAX_TASK_RANGE_DAYS} days.`,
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
      if (typeof date !== 'string' || !isValidDateKey(date)) {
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

    const tasks = await Task.find(filter).sort({ scheduledStart: 1, createdAt: -1 }).limit(2000);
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

    const task = await Task.findOne({ _id: id, userId: req.user._id });
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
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
      if (!isSafeCategoryKey(updates.category)) {
        return res.status(400).json({ error: 'Invalid category name.' });
      }
      task.category = updates.category.trim().slice(0, 40);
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

    if (updates.timerMode !== undefined) {
      if (!ALLOWED_TIMER_MODES.has(updates.timerMode)) {
        return res.status(400).json({ error: 'timerMode must be countdown or stopwatch.' });
      }
      task.timerMode = updates.timerMode;
      if (updates.timerMode === 'countdown' && updates.durationMinutes === undefined && (task.durationMinutes || 0) < 1) {
        task.durationMinutes = 30;
      }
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
          !isValidDateKey(updates.dateKey.trim())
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
      const effectiveTimerMode = task.timerMode === 'stopwatch' ? 'stopwatch' : 'countdown';
      const parsedDur = parseBoundedFiniteNumber(updates.durationMinutes, {
        min: effectiveTimerMode === 'stopwatch' ? 0 : 1,
        max: 1440,
        integer: true,
        fieldName: 'durationMinutes',
      });
      if (parsedDur.error) {
        return res.status(400).json({ error: parsedDur.error });
      }
      task.durationMinutes = parsedDur.value;
    }

    if (updates.actualTimeSpentSeconds !== undefined) {
      const parsedSecs = parseBoundedFiniteNumber(updates.actualTimeSpentSeconds, {
        min: 0,
        max: MAX_ACTUAL_SECONDS,
        integer: false,
        fieldName: 'actualTimeSpentSeconds',
      });
      if (parsedSecs.error) {
        return res.status(400).json({ error: parsedSecs.error });
      }
      task.actualTimeSpentSeconds = Math.floor(parsedSecs.value);
    }

    if (updates.subtasks !== undefined) {
      if (Array.isArray(updates.subtasks) && updates.subtasks.length > MAX_SUBTASKS_PER_TASK) {
        return res.status(400).json({ error: `A task cannot exceed ${MAX_SUBTASKS_PER_TASK} sub-tasks.` });
      }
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

    const task = await Task.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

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
      if (!isValidDateKey(resolvedTargetDate)) {
        return res.status(400).json({ error: 'targetDateKey must use YYYY-MM-DD format.' });
      }
    }

    const foundTasks = await Task.find({
      _id: { $in: uniqueIds },
      userId: req.user._id,
    });
    if (foundTasks.length !== uniqueIds.length) {
      return res.status(404).json({ error: 'One or more tasks were not found.' });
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
    if (!isValidDateKey(todayKey)) {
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
